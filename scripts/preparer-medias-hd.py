"""Optimise les médias livrés par Product sans toucher aux originaux.

Usage : python scripts/preparer-medias-hd.py <prototype-refonte-4k> <nouveau-dossier>
Dépendances d'atelier uniquement : pip install av Pillow.
Le dossier de sortie doit être absent ; vérifier les médias avant intégration.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from shutil import copyfile

import av
from PIL import Image

MARKS = (0, 61, 98, 136, 176, 210, 239)


def save(image, path, size, quality):
    image.resize(size, Image.Resampling.LANCZOS).save(
        path, "WEBP", quality=quality, method=4,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("prototype", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    source = args.prototype / "img"
    out = args.output
    video = source / "accueil" / "assemblage-4k.mp4"
    frames = sorted((source / "parcours" / "frames").glob("p*.webp"))
    masks = sorted((source / "parcours" / "coulis").glob("c*.webp"))
    if not video.is_file() or len(frames) != 240 or len(masks) != 40:
        parser.error("Sources 4K incomplètes ou incompatibles.")
    if out.exists():
        parser.error("Utiliser un nouveau dossier, afin de ne rien écraser.")

    home, pot = out / "home", out / "yogurt"
    for folder in (home / "mobile", pot / "mobile" / "coulis",
                   pot / "coulis", pot / "hd"):
        folder.mkdir(parents=True, exist_ok=True)

    # Partir de la vidéo, pas d'un WebP déjà compressé.
    with av.open(str(video)) as container, ThreadPoolExecutor(max_workers=4) as pool:
        pending = []
        count = 0

        def home_frame(image, index):
            name = f"f{index + 1:03}.webp"
            save(image, home / name, (1920, 1080), 82)
            save(image, home / "mobile" / name, (1280, 720), 80)

        for index, frame in enumerate(container.decode(video=0)):
            if index % 2 == 0:
                pending.append(pool.submit(home_frame, frame.to_image(), index // 2))
                count += 1
                if len(pending) >= 8:
                    pending.pop(0).result()
            if index in (0, 239):
                name = "debut-hd.webp" if index == 0 else "fin-hd.webp"
                save(frame.to_image(), home / name, (2560, 1440), 90)
        for task in pending:
            task.result()
        if count != 120:
            raise ValueError("Séquence d'accueil incompatible : 120 images attendues.")

    def pot_frame(path, is_mask=False):
        suffix = "coulis" if is_mask else ""
        with Image.open(path) as image:
            if image.size != (1003, 1229):
                raise ValueError(f"Cadre du pot incompatible : {path.name}")
            save(image, pot / suffix / path.name, (800, 980), 82)
            save(image, pot / "mobile" / suffix / path.name, (640, 784), 80)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(pot_frame, frames))
        list(pool.map(lambda path: pot_frame(path, True), masks))

    for frame in MARKS:
        name = f"p{frame + 1:03}.webp"
        copyfile(source / "parcours" / "frames" / name, pot / "hd" / name)
    copyfile(source / "parcours" / "coulis" / "c177.webp", pot / "hd" / "c177.webp")
    copyfile(source / "parcours" / "pot-ferme-surface.webp", pot / "hd" / "pot-ferme-surface.webp")
    print("Médias optimisés dans", out)


if __name__ == "__main__":
    main()
