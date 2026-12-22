"""Lista os eventos mais recentes do Supabase (somente leitura).

Uso: defina SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env local.
Nenhuma chave ou URL de projeto fica escrita neste arquivo.
"""
import json
import os
import sys
import urllib.request
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")

env_file = os.path.join(os.path.dirname(__file__), "..", ".env")
if os.path.exists(env_file):
    with open(env_file, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())

SUPABASE_URL = os.getenv("SUPABASE_URL", os.getenv("VITE_SUPABASE_URL", "")).rstrip("/")
ANON_KEY = os.getenv("VITE_SUPABASE_ANON_KEY", "")

if not SUPABASE_URL or not ANON_KEY:
    print("Erro: defina SUPABASE_URL (ou VITE_SUPABASE_URL) e VITE_SUPABASE_ANON_KEY no .env.")
    sys.exit(1)

req = urllib.request.Request(
    f"{SUPABASE_URL}/rest/v1/events"
    "?select=id,title,start_datetime,end_datetime,show_on_site&order=id.desc&limit=20",
    headers={"apikey": ANON_KEY, "Authorization": f"Bearer {ANON_KEY}"},
)
evs = json.loads(urllib.request.urlopen(req).read().decode("utf-8"))

print(f"Data/hora atual: {datetime.now().isoformat()}\n")
for e in evs:
    print(
        f"ID {e['id']} | {str(e['title'])[:35]:35} | "
        f"start: {e['start_datetime']} | end: {e['end_datetime']} | "
        f"show_on_site: {e.get('show_on_site')}"
    )
