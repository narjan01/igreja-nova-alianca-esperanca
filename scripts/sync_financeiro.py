"""Sincroniza o Financeiro da inChurch para o Supabase (somente leitura na inChurch).

Recursos: contas, categorias, centros de custo, fornecedores e lançamentos.
Lançamentos locais (source='local', criados no painel) nunca são apagados.
Segredos só via ambiente (GitHub Secrets / .env local).
"""
import base64
import datetime
import json
import os
import sys
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")

env_file = os.path.join(os.path.dirname(__file__), "..", ".env")
if os.path.exists(env_file):
    with open(env_file, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())

KEY = os.getenv("INCHURCH_API_KEY", "")
SECRET = os.getenv("INCHURCH_API_SECRET", "")
SUPABASE_URL = os.getenv("SUPABASE_URL", os.getenv("VITE_SUPABASE_URL", "")).rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
missing = [n for n, v in [("INCHURCH_API_KEY", KEY), ("INCHURCH_API_SECRET", SECRET),
                          ("SUPABASE_URL", SUPABASE_URL), ("SUPABASE_SERVICE_ROLE_KEY", SUPABASE_KEY)] if not v]
if missing:
    print("Erro: defina no ambiente: " + ", ".join(missing))
    sys.exit(1)

API = "https://api.inchurch.com.br/public/v1"
inchurch_headers = {
    "Authorization": "Basic " + base64.b64encode(f"{KEY}:{SECRET}".encode()).decode(),
    "Content-Type": "application/json",
}
supabase_headers = {
    "apikey": SUPABASE_KEY,
    "Authorization": f"Bearer {SUPABASE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "resolution=merge-duplicates",
}


def fetch_all(resource):
    results, url = [], f"{API}/{resource}/?limit=1000"
    while url:
        req = urllib.request.Request(url, headers=inchurch_headers)
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.loads(resp.read().decode())
        if isinstance(data, dict) and "results" in data:
            print(f"{resource}: count={data.get('count')} results={len(data['results'])}")
            results.extend(data["results"])
            url = data.get("next")
        elif isinstance(data, list):
            results.extend(data)
            url = None
        else:
            print(f"{resource}: formato inesperado {type(data).__name__} chaves={list(data)[:8] if isinstance(data, dict) else '-'}")
            break
    return results


def supabase_request(method, path, payload=None):
    req = urllib.request.Request(
        f"{SUPABASE_URL}/rest/v1/{path}",
        data=json.dumps(payload).encode() if payload is not None else None,
        headers=supabase_headers, method=method,
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        body = resp.read().decode()
        return json.loads(body) if body else None


def upsert(table, rows, conflict):
    for i in range(0, len(rows), 200):
        supabase_request("POST", f"{table}?on_conflict={conflict}", rows[i:i + 200])


def nested(obj, *keys):
    cur = obj
    for k in keys:
        if not isinstance(cur, dict):
            return None
        cur = cur.get(k)
    return cur


def num(v):
    try:
        return float(v) if v is not None else None
    except (TypeError, ValueError):
        return None


def main():
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    errors = []

    try:
        accounts = fetch_all("financial_accounts")
        upsert("fin_accounts", [{
            "id": a["id"], "name": a.get("name") or "Conta",
            "account_type": a.get("account_type"), "is_active": a.get("is_active", True),
            "initial_balance": num(a.get("initial_balance")) or 0,
            "current_balance": num(a.get("current_balance")),
            "raw_data": a, "updated_at": now,
        } for a in accounts], "id")
        print(f"Contas: {len(accounts)}")
    except Exception as e:  # noqa: BLE001
        errors.append(f"contas: {e}")

    try:
        categories = fetch_all("financial_categories")
        upsert("fin_categories", [{
            "id": c["id"], "name": c.get("name") or "Categoria",
            "description": c.get("description"), "transaction_type": c.get("transaction_type"),
            "section": c.get("financial_statement_section"), "raw_data": c, "updated_at": now,
        } for c in categories], "id")
        print(f"Categorias: {len(categories)}")
    except Exception as e:  # noqa: BLE001
        errors.append(f"categorias: {e}")

    try:
        centers = fetch_all("financial_cost_centers")
        upsert("fin_cost_centers", [{
            "id": c["id"], "name": c.get("name") or "Centro de custo",
            "description": c.get("description"), "raw_data": c, "updated_at": now,
        } for c in centers], "id")
        print(f"Centros de custo: {len(centers)}")
    except Exception as e:  # noqa: BLE001
        errors.append(f"centros de custo: {e}")

    try:
        suppliers = fetch_all("financial_suppliers")
        upsert("fin_suppliers", [{
            "id": s["id"], "name": s.get("name") or "Fornecedor",
            "email": s.get("email"), "phone": s.get("phone"),
            "is_supplier": s.get("is_supplier"), "is_payer": s.get("is_payer"),
            "updated_at": now,
        } for s in suppliers], "id")
        print(f"Fornecedores: {len(suppliers)}")
    except Exception as e:  # noqa: BLE001
        errors.append(f"fornecedores: {e}")

    try:
        entries = fetch_all("financial_entries")
        rows = []
        for e in entries:
            rows.append({
                "inchurch_id": e["id"], "source": "inchurch",
                "description": e.get("description") or "",
                "transaction_type": e.get("transaction_type") or "credit",
                "amount": num(e.get("base_amount")) or 0,
                "paid_amount": num(e.get("paid_amount")),
                "due_date": e.get("due_date"), "accrual_date": e.get("accrual_date"),
                "payment_date": e.get("payment_date"), "is_paid": bool(e.get("is_paid")),
                "payment_method": e.get("payment_method"),
                "account_id": nested(e, "financial_account", "id"),
                "account_name": nested(e, "financial_account", "name"),
                "category_id": nested(e, "category", "id"),
                "category_name": nested(e, "category", "name"),
                "cost_center_name": nested(e, "cost_center", "name"),
                "supplier_name": nested(e, "supplier", "name"),
                "status": e.get("status"), "raw_data": e, "updated_at": now,
            })
        upsert("fin_entries", rows, "inchurch_id")
        # Remove da cópia local o que sumiu na inChurch (nunca toca source='local')
        ids = ",".join(str(r["inchurch_id"]) for r in rows) or "0"
        supabase_request("DELETE", f"fin_entries?source=eq.inchurch&inchurch_id=not.in.({ids})")
        print(f"Lançamentos: {len(rows)}")
    except Exception as e:  # noqa: BLE001
        errors.append(f"lançamentos: {e}")

    try:
        supabase_request("POST", "sync_status?on_conflict=resource", [{
            "resource": "financeiro", "total_records": 0,
            "status": "error" if errors else "success",
            "message": "; ".join(errors)[:500] if errors else "Financeiro sincronizado",
            "last_sync": now,
        }])
    except Exception:  # noqa: BLE001
        pass

    if errors:
        print("Erros: " + "; ".join(errors))
        sys.exit(1)
    print("Financeiro sincronizado com sucesso.")


if __name__ == "__main__":
    main()
