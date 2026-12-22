import urllib.request
import urllib.error
import base64
import json
import sys
import os

sys.stdout.reconfigure(encoding='utf-8')

# Tentar carregar do .env caso exista
env_file = os.path.join(os.path.dirname(__file__), "..", ".env")
if os.path.exists(env_file):
    with open(env_file, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())

INCHURCH_KEY = os.getenv("INCHURCH_API_KEY", "")
INCHURCH_SECRET = os.getenv("INCHURCH_API_SECRET", "")
SUPABASE_URL = os.getenv("SUPABASE_URL", os.getenv("VITE_SUPABASE_URL", "")).rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

# Segredos vivem somente no .env local / variáveis de ambiente.
# Nunca volte a escrever chave real neste arquivo: o repositório é público
# e qualquer valor aqui deve ser considerado vazado e rotacionado.
_missing = [name for name, value in [
    ("INCHURCH_API_KEY", INCHURCH_KEY),
    ("INCHURCH_API_SECRET", INCHURCH_SECRET),
    ("SUPABASE_URL (ou VITE_SUPABASE_URL)", SUPABASE_URL),
    ("SUPABASE_SERVICE_ROLE_KEY", SUPABASE_KEY),
] if not value]
if _missing:
    print("Erro: defina no .env: " + ", ".join(_missing))
    print("A service role key é necessária porque a RLS não permite mais escrita anônima.")
    sys.exit(1)

inchurch_headers = {
    "Authorization": f"Basic {base64.b64encode(f'{INCHURCH_KEY}:{INCHURCH_SECRET}'.encode('utf-8')).decode('utf-8')}",
    "Content-Type": "application/json",
    "X-API-Version": "v1"
}

supabase_headers = {
    "apikey": SUPABASE_KEY,
    "Authorization": f"Bearer {SUPABASE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "resolution=merge-duplicates"
}

import datetime

ERRORS = []

def _now_iso():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()

def _supabase_request(method, path, payload=None):
    req = urllib.request.Request(
        f"{SUPABASE_URL}/rest/v1/{path}",
        headers=supabase_headers,
        data=json.dumps(payload).encode('utf-8') if payload is not None else None,
        method=method,
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        return resp.status

def delete_stale(table, current_ids):
    """Remove do Supabase o que foi excluído na inChurch.

    Só apaga quando a lista atual veio não vazia, para uma resposta
    quebrada da API nunca zerar a tabela.
    """
    ids = [i for i in current_ids if i is not None]
    if not ids:
        print(f"⚠️ {table}: lista vazia vinda da inChurch; nada será removido.")
        return
    id_list = ",".join(str(i) for i in ids)
    try:
        # raw_data=not.is.null protege registros locais (ex.: célula nova
        # ainda não cadastrada na inChurch) de serem apagados pela sync.
        status = _supabase_request(
            "DELETE", f"{table}?id=not.in.({id_list})&raw_data=not.is.null"
        )
        print(f"🧹 {table}: registros excluídos na inChurch removidos (HTTP {status}).")
    except urllib.error.HTTPError as e:
        ERRORS.append(f"{table} delete: HTTP {e.code}")
        print(f"❌ Erro ao remover excluídos de {table}: HTTP {e.code} - {e.read().decode('utf-8')}")

def record_sync_status(resource, total, ok=True, message=""):
    try:
        _supabase_request("POST", "sync_status", [{
            "resource": resource,
            "last_sync": _now_iso(),
            "total_records": total,
            "status": "success" if ok else "error",
            "message": message[:500],
        }])
    except Exception as e:  # status é acessório; não derruba a sincronização
        print(f"⚠️ Não foi possível gravar sync_status de {resource}: {e}")

def sync_events():
    print("\n--- Sincronizando Eventos & Cultos da inChurch ---")
    url = "https://api.inchurch.com.br/public/v1/event/?limit=100"
    all_events = []
    
    while url:
        req = urllib.request.Request(url, headers=inchurch_headers)
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        results = data.get("results", []) if isinstance(data, dict) else data
        all_events.extend(results)
        url = data.get("next") if isinstance(data, dict) else None
        
    print(f"Total de eventos obtidos na inChurch: {len(all_events)}")
    
    events_to_upsert = []
    for ev in all_events:
        start_dt = ev.get("start_datetime")
        if start_dt and len(str(start_dt).strip()) == 0:
            start_dt = None
            
        end_dt = ev.get("end_datetime")
        if end_dt and len(str(end_dt).strip()) == 0:
            end_dt = None

        events_to_upsert.append({
            "id": ev.get("id"),
            "title": ev.get("name") or ev.get("title") or "Culto / Evento",
            "image": ev.get("image") or ev.get("banner_image") or ev.get("app_image"),
            "thumbnail": ev.get("thumbnail") or ev.get("image_webp"),
            "description": ev.get("description") or "",
            "start_datetime": start_dt,
            "end_datetime": end_dt,
            "location": ev.get("location") or {},
            "category": "Cultos & Programação",
            "public_url": ev.get("public_url") or ev.get("event_url"),
            "show_on_site": ev.get("show_on_site", True),
            "highlighted": ev.get("highlighted", False),
            "raw_data": ev
        })
        
    url_supa = f"{SUPABASE_URL}/rest/v1/events"
    req_supa = urllib.request.Request(url_supa, headers=supabase_headers, data=json.dumps(events_to_upsert).encode('utf-8'), method="POST")
    try:
        with urllib.request.urlopen(req_supa, timeout=30) as resp:
            print(f"✅ Sucesso! {len(events_to_upsert)} eventos/cultos sincronizados no Supabase! HTTP {resp.status}")
            delete_stale("events", [e["id"] for e in events_to_upsert])
            record_sync_status("events", len(events_to_upsert))
    except urllib.error.HTTPError as e:
        ERRORS.append(f"events: HTTP {e.code}")
        print(f"❌ Erro ao enviar eventos: HTTP {e.code} - {e.read().decode('utf-8')}")
        record_sync_status("events", 0, ok=False, message=f"HTTP {e.code}")

def sync_cells():
    print("\n--- Sincronizando Células da inChurch ---")
    url = "https://api.inchurch.com.br/public/v1/cell/?limit=100"
    all_cells = []
    
    while url:
        req = urllib.request.Request(url, headers=inchurch_headers)
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        results = data.get("results", []) if isinstance(data, dict) else data
        all_cells.extend(results)
        url = data.get("next") if isinstance(data, dict) else None
        
    print(f"Total de células obtidas na inChurch: {len(all_cells)}")
    
    cells_to_upsert = []
    for c in all_cells:
        loc = c.get("location") or {}
        cells_to_upsert.append({
            "id": c.get("id"),
            "name": c.get("name"),
            "image": c.get("image"),
            "category": c.get("category"),
            "leaders": c.get("leaders") or [],
            "supervisors": c.get("supervisors") or [],
            "auxiliaries": c.get("auxiliaries") or [],
            "weekdays": c.get("weekdays") or [],
            "frequency": c.get("frequency") or 0,
            "location": loc,
            "address": c.get("address"),
            "latitude": loc.get("latitude"),
            "longitude": loc.get("longitude"),
            "raw_data": c,
            "synced_at": _now_iso()
        })
        
    url_supa = f"{SUPABASE_URL}/rest/v1/cells"
    req_supa = urllib.request.Request(url_supa, headers=supabase_headers, data=json.dumps(cells_to_upsert).encode('utf-8'), method="POST")
    try:
        with urllib.request.urlopen(req_supa, timeout=30) as resp:
            print(f"✅ Sucesso! {len(cells_to_upsert)} células sincronizadas no Supabase! HTTP {resp.status}")
            delete_stale("cells", [c["id"] for c in cells_to_upsert])
            record_sync_status("cells", len(cells_to_upsert))
    except urllib.error.HTTPError as e:
        ERRORS.append(f"cells: HTTP {e.code}")
        print(f"❌ Erro ao enviar células: HTTP {e.code} - {e.read().decode('utf-8')}")
        record_sync_status("cells", 0, ok=False, message=f"HTTP {e.code}")

def sync_members():
    print("\n--- Sincronizando Membros da inChurch ---")
    url = "https://api.inchurch.com.br/public/v1/people/?limit=100&offset=0"
    all_members = []
    
    while url:
        req = urllib.request.Request(url, headers=inchurch_headers)
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        results = data.get("results", []) if isinstance(data, dict) else data
        all_members.extend(results)
        print(f"Lote obtido: {len(results)} membros (Total acumulado: {len(all_members)})")
        url = data.get("next") if isinstance(data, dict) else None
        
    print(f"\nTotal final de membros obtidos da inChurch: {len(all_members)}")
    
    batch_size = 50
    for i in range(0, len(all_members), batch_size):
        batch = all_members[i:i+batch_size]
        members_to_upsert = []
        for m in batch:
            birthday = m.get("birthday")
            if birthday and len(str(birthday).strip()) == 0:
                birthday = None
                
            baptism_date = m.get("baptism_date")
            if baptism_date and len(str(baptism_date).strip()) == 0:
                baptism_date = None
                
            marriage_date = m.get("marriage_date")
            if marriage_date and len(str(marriage_date).strip()) == 0:
                marriage_date = None

            members_to_upsert.append({
                'id': m.get('id'),
                'full_name': m.get('full_name') or 'Sem Nome',
                'photo': m.get('photo'),
                'status': m.get('status'),
                'church_profile': m.get('church_profile'),
                'is_pastor': m.get('is_pastor', False),
                'is_leader': m.get('is_leader', False),
                'gender': m.get('gender'),
                'birthday': birthday,
                'cpf': m.get('cpf'),
                'rg': m.get('rg'),
                'baptized': m.get('baptized', False),
                'baptism_date': baptism_date,
                'marital_status': m.get('marital_status'),
                'marriage_date': marriage_date,
                'email': m.get('email'),
                'phone': m.get('phone'),
                'mobile_phone': m.get('mobile_phone'),
                'has_whatsapp': m.get('has_whatsapp', False),
                'membership_number': str(m.get('membership_number') or ''),
                'occupation': m.get('occupation'),
                'membership_type': m.get('membership_type'),
                'location': m.get('location') or {},
                'roles': m.get('roles') or [],
                'is_active': m.get('is_active', True),
                'raw_data': m,
                'synced_at': _now_iso()
            })
            
        url_supa = f"{SUPABASE_URL}/rest/v1/members"
        req_supa = urllib.request.Request(url_supa, headers=supabase_headers, data=json.dumps(members_to_upsert).encode('utf-8'), method="POST")
        try:
            with urllib.request.urlopen(req_supa, timeout=30) as resp:
                print(f"✅ Lote {i//batch_size + 1} ({len(members_to_upsert)} membros) gravado no Supabase.")
        except urllib.error.HTTPError as e:
            ERRORS.append(f"members lote {i//batch_size + 1}: HTTP {e.code}")
            print(f"❌ Erro ao enviar lote {i//batch_size + 1}: HTTP {e.code} - {e.read().decode('utf-8')}")

    if not any(e.startswith("members") for e in ERRORS):
        delete_stale("members", [m.get('id') for m in all_members])
        record_sync_status("members", len(all_members))
    else:
        record_sync_status("members", len(all_members), ok=False, message="; ".join(ERRORS))

if __name__ == "__main__":
    print("Iniciando sincronização completa inChurch -> Supabase...")
    sync_events()
    sync_cells()
    sync_members()
    if ERRORS:
        print("\n❌ Sincronização terminou com erros: " + "; ".join(ERRORS))
        sys.exit(1)
    print("\n🎉 Sincronização finalizada com sucesso!")
