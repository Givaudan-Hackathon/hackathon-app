# Médias HD du compositeur

L'interface React, les requêtes API et la distinction IA locale / cache public
restent inchangées. Seuls les médias et la lecture visuelle des choix évoluent.

## Sources et formats

Le prototype Product `prototype-refonte-4k` livre deux prises Veo de 10 secondes
à 24 i/s, `assemblage-4k.mp4` et `remplissage-4k.mp4`, ainsi que les 240
images détourées du pot, les masques du coulis et le calque de texture ferme.
Les originaux restent hors du dépôt ; seules les ressources web optimisées
sont livrées. Les ressources sont des visuels de démonstration générés avec Gemini.

| Média                            | Ordinateur          | Mobile (<900 px) | Arrêt                          |
| -------------------------------- | ------------------- | ---------------- | ------------------------------ |
| Accueil (120 images, défilement) | WebP 1600 × 900 Q82 | 1280 × 720 Q80   | 2560 × 1440 Q90 sur ordinateur |
| Pot (240 images, 24 i/s source)  | WebP 800 × 980 Q82  | 640 × 784 Q80    | 1003 × 1229 d'origine          |

Tous les fichiers gardent leur cadre commun ; le corps du pot HD se trouve dans
la boîte x=217–787, y=524–1206. La taille CSS du corps ne dépend pas de la
résolution. Les arrêts utilisent les vraies images de la même prise : aucun
changement de pot au raccord. Le mouvement réduit charge uniquement l'arrêt.

Pour régénérer les médias, avec Python et les dépendances d'atelier
`av` et `Pillow` (sans dépendance runtime supplémentaire) :

```bash
python scripts/preparer-medias-hd.py /chemin/prototype-refonte-4k .scratch/medias-hd
```

Vérifier le contenu généré avant de remplacer les ressources de
`web/public/assets/composer/`. Le script refuse un dossier de sortie existant.

## Repères du pot

| Repère (zéro-indexé) | État                                                                       |
| -------------------- | -------------------------------------------------------------------------- |
| 0 → 61               | Versement du yaourt                                                        |
| 61                   | Envie exotique, sans ajout de coco                                         |
| 98                   | Mangue seule                                                               |
| 136                  | Mangue et passion                                                          |
| 176                  | Coulis, masque colorable si nuance acidulée ou florale                     |
| 210                  | Sucre sélectionné, mélange visuel à 45 % pour peu sucré                    |
| 239                  | Goutte dorée pendant le chargement, uniquement pour le scénario compatible |

La vidéo est une seule prise. Ne jamais afficher la mangue si seule la passion
est choisie. Les ingrédients sans animation compatible restent autour du pot ;
une composition mixte ne duplique pas les ingrédients déjà animés. Le coulis
et le sucre de la prise ne sont utilisés que si les états précédents correspondent
aux choix. La goutte finale contenant les cristaux, elle est ignorée pour les
demandes sans sucre, peu sucrées ou sans précision ; l'interface de chargement
reste disponible. Pour une composition compatible, le chargement reste visible
au plus 1,45 seconde de transition pendant laquelle la requête API part déjà ;
aucune attente ajoutée en mouvement réduit. Le calque ferme ne modifie que la surface.

## Performance et recette

Les mesures du banc Chromium isolé ont confirmé la qualité de la source ; le
900p est le compromis qualité/performance validé pour l'accueil ordinateur. Le lecteur limite le
voisinage décodé, met en cache les octets compressés et priorise la destination
du défilement. Sur le pot, la mise en mémoire tampon de la première prise et la
lecture contiguë évitent les sauts d'image. La recette navigateur couvre bureau,
mobile, réseau contraint, changement de résolution, aller-retour, transparence,
raccord HD, choix mixtes, couleurs de coulis et textures.

La recette doit être répétée dans la simulation de production, avec les en-têtes
CSP, sans contacter l'IA ni modifier le cache réel. Les performances réelles
dépendent également de l'appareil et du réseau.
