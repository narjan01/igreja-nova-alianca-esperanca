"""Sincroniza as pregações do canal do YouTube para a tabela `sermons`.

Fonte: RSS público do canal (sem chave de API). O resumo da pregação é a
descrição do vídeo, como publicado pela igreja. Roda no mesmo agendamento
da sync da inChurch (a cada 2h): publicou no canal, entra no site sozinho.
"""
import datetime
import json
import os
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET

sys.stdout.reconfigure(encoding="utf-8")

env_file = os.path.join(os.path.dirname(__file__), "..", ".env")
if os.path.exists(env_file):
    with open(env_file, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())

# Canal "NVA Esperança JP PB" (@NVAEsperançaJPPB)
CHANNEL_ID = os.getenv("YOUTUBE_CHANNEL_ID", "UCoOI7zf9JOKDPkWZBmrRLiA")
SUPABASE_URL = os.getenv("SUPABASE_URL", os.getenv("VITE_SUPABASE_URL", "")).rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

_missing = [name for name, value in [
    ("SUPABASE_URL (ou VITE_SUPABASE_URL)", SUPABASE_URL),
    ("SUPABASE_SERVICE_ROLE_KEY", SUPABASE_KEY),
] if not value]
if _missing:
    print("Erro: defina no .env: " + ", ".join(_missing))
    sys.exit(1)

NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "yt": "http://www.youtube.com/xml/schemas/2015",
    "media": "http://search.yahoo.com/mrss/",
}


def _fetch_feed_root():
    """Baixa e parseia o RSS, com retry em falhas transitórias do YouTube.

    Em 25/12/2026 o feed respondeu HTTP 503 e, sem tratamento, derrubou o
    workflow inteiro (inclusive o passo do financeiro). Erros 429/5xx,
    de rede/timeout e XML truncado são tentados de novo com espera
    crescente; erro permanente (ex.: 404) sobe na hora para o aviso em
    main() ficar visível no log.
    """
    url = f"https://www.youtube.com/feeds/videos.xml?channel_id={CHANNEL_ID}"
    last_error = None
    for attempt in range(1, 4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                return ET.fromstring(resp.read())
        except urllib.error.HTTPError as e:
            if e.code != 429 and e.code < 500:
                raise
            last_error = e
        except (urllib.error.URLError, TimeoutError, ConnectionError,
                ET.ParseError) as e:
            last_error = e
        if attempt < 3:
            wait = 5 * (3 ** (attempt - 1))  # 5s, depois 15s
            print(f"Feed do YouTube indisponível ({last_error}); "
                  f"tentativa {attempt}/3, aguardando {wait}s para repetir...")
            time.sleep(wait)
    raise last_error


def fetch_sermons():
    root = _fetch_feed_root()

    sermons = []
    for entry in root.findall("atom:entry", NS):
        video_id = entry.findtext("yt:videoId", default="", namespaces=NS).strip()
        if not video_id:
            continue
        group = entry.find("media:group", NS)
        description = ""
        thumbnail = f"https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg"
        if group is not None:
            description = group.findtext("media:description", default="", namespaces=NS) or ""
            thumb = group.find("media:thumbnail", NS)
            if thumb is not None and thumb.get("url"):
                thumbnail = f"https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg"
        sermons.append({
            "video_id": video_id,
            "title": (entry.findtext("atom:title", default="", namespaces=NS) or "").strip(),
            "description": description.strip(),
            "published_at": entry.findtext("atom:published", default="", namespaces=NS),
            "thumbnail_url": thumbnail,
            "channel_id": CHANNEL_ID,
            "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        })
    return sermons


def supabase_request(method, path, payload=None):
    req = urllib.request.Request(
        f"{SUPABASE_URL}/rest/v1/{path}",
        method=method,
        data=json.dumps(payload).encode("utf-8") if payload is not None else None,
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.status


def main():
    try:
        sermons = fetch_sermons()
    except Exception as e:
        # Pregações são conteúdo complementar: falha do feed do YouTube não
        # pode derrubar o workflow nem pular os passos seguintes. O aviso
        # fica visível no log (annotation no GitHub Actions) e a próxima
        # rodada, em 2h, tenta de novo.
        print(f"::warning::Não foi possível buscar o feed do YouTube ({e}). "
              "Pregações não sincronizadas nesta rodada; os demais passos "
              "do workflow seguem normalmente.")
        return
    if not sermons:
        print("Nenhum vídeo no RSS do canal; nada a sincronizar.")
        return
    supabase_request("POST", "sermons?on_conflict=video_id", sermons)
    # Remove do site o que saiu do feed (excluído/privado no canal),
    # preservando apenas os vídeos atuais do canal.
    ids = ",".join(s["video_id"] for s in sermons)
    supabase_request(
        "DELETE",
        f"sermons?channel_id=eq.{CHANNEL_ID}&video_id=not.in.({ids})",
    )
    print(f"Pregações sincronizadas: {len(sermons)} "
          f"(mais recente: {sermons[0]['title']})")


if __name__ == "__main__":
    main()
