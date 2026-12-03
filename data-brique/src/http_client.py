"""Authentification serveur des outils Streamlit de la Data."""
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv


def data_headers(base_url):
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    secret = os.environ.get("DATA_API_SECRET", "")
    if not re.fullmatch(r"[a-f0-9]{64}", secret):
        raise ValueError("Configurer DATA_API_SECRET pour le service Data.")
    url = urlsplit(base_url)
    if (url.username or url.password or url.query or url.fragment
            or (url.scheme != "https" and not (url.scheme == "http" and
                url.hostname in ("localhost", "127.0.0.1", "::1", "data")))):
        raise ValueError("URL Data invalide : HTTPS requis hors réseau local.")
    return {"Authorization": "Bearer " + secret}
