#!/usr/bin/env python3
"""Ingest a local CSV as a provenance-labelled staged dataset.

This script defaults to dry-run. The provided archive's origin is unknown,
so it must remain staged unless its publisher/source is verified.
"""
from __future__ import annotations
try:
    from dotenv import load_dotenv
    load_dotenv()
    load_dotenv(".env.local")
except ImportError:
    pass
import argparse, csv, hashlib, json, os
from datetime import datetime, timezone
from pathlib import Path

def digest(row: dict[str,str]) -> str:
    return hashlib.sha256(json.dumps(row,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()

def main() -> int:
    p=argparse.ArgumentParser()
    p.add_argument("csv_path", type=Path)
    p.add_argument("--slug", default="uploaded-historical-crops-zip")
    p.add_argument("--source-url", default="User-uploaded archive.zip")
    p.add_argument("--commit", action="store_true", help="Insert records into Supabase; requires DATABASE_URL")
    a=p.parse_args()
    with a.csv_path.open("r",encoding="utf-8-sig",newline="") as f:
        reader=csv.DictReader(f); cols=reader.fieldnames or []; rows=list(reader)
    hashes=[digest(r) for r in rows]
    duplicates=len(hashes)-len(set(hashes))
    missing=sum(1 for r in rows for v in r.values() if v is None or str(v).strip()=="")
    report={"file":a.csv_path.name,"records":len(rows),"columns":cols,"duplicate_rows":duplicates,"missing_cells":missing,"unique_record_hashes":len(set(hashes)),"data_format":"CSV","status":"provenance_unverified","source_url":a.source_url,"extracted_at":datetime.now(timezone.utc).isoformat(),"note":"Staged user-provided data; publisher/source is not established."}
    print(json.dumps(report,indent=2))
    if not a.commit: print("DRY RUN: no database writes. Supply --commit only after approving provenance handling."); return 0
    db=os.getenv("DATABASE_URL")
    if not db: raise SystemExit("DATABASE_URL is missing")
    import psycopg
    from psycopg.types.json import Jsonb
    with psycopg.connect(db) as conn:
        with conn.cursor() as cur:
            cur.execute("""insert into public.data_sources(slug,title,provider,source_url,status,extracted_at,data_format,records_extracted,columns_retrieved,missing_information,metadata)
              values (%s,%s,%s,%s,'provenance_unverified',now(),'CSV',%s,%s,%s,%s)
              on conflict (slug) do update set updated_at=now()""",
              (a.slug,a.csv_path.name,"User-provided archive; publisher/source unknown",a.source_url,len(rows),cols,"Source provenance not supplied; records intentionally not promoted to verified production data.",Jsonb(report)))
            cur.executemany("insert into public.source_records(dataset_slug,record_hash,record_json) values (%s,%s,%s) on conflict (dataset_slug,record_hash) do nothing",[(a.slug,h,Jsonb(r)) for h,r in zip(hashes,rows)])
    print("Inserted as provenance_unverified; not suitable as official or live forecast data.")
    return 0
if __name__=="__main__": raise SystemExit(main())
