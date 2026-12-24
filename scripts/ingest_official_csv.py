#!/usr/bin/env python3
"""Import an already-downloaded official CSV without changing source headers.

Does not download from arbitrary URLs. Pass a local file and the canonical
source page URL. Ingests as 'extracted' (not 'verified') pending validation.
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
from typing import Any

def digest(row: dict[str, Any]) -> str:
    raw=json.dumps(row,sort_keys=True,ensure_ascii=False,separators=(",",":"),default=str)
    return hashlib.sha256(raw.encode()).hexdigest()

def main() -> int:
    p=argparse.ArgumentParser()
    p.add_argument("csv_path",type=Path)
    p.add_argument("--slug",required=True)
    p.add_argument("--title",required=True)
    p.add_argument("--provider",required=True)
    p.add_argument("--source-url",required=True)
    p.add_argument("--published-on")
    p.add_argument("--updated-on")
    p.add_argument("--commit",action="store_true",help="Insert into Supabase; without this flag only inspect")
    a=p.parse_args()
    if not a.csv_path.exists(): raise SystemExit(f"CSV file not found: {a.csv_path}")
    with a.csv_path.open("r",encoding="utf-8-sig",newline="") as f:
        reader=csv.DictReader(f)
        columns=reader.fieldnames or []
        rows=[]
        for row in reader:
            # Empty CSV cells become null in the stored JSON while original
            # column names are preserved exactly.
            rows.append({k:(v if v not in (None,"") else None) for k,v in row.items()})
    hashes=[digest(r) for r in rows]
    missing=sum(v is None for r in rows for v in r.values())
    report={"slug":a.slug,"title":a.title,"provider":a.provider,"source_url":a.source_url,"published_on":a.published_on,"source_updated_on":a.updated_on,"extracted_at":datetime.now(timezone.utc).isoformat(),"records":len(rows),"columns":columns,"missing_cells":missing,"exact_duplicate_rows":len(hashes)-len(set(hashes)),"format":"CSV","status":"extracted_not_verified"}
    print(json.dumps(report,indent=2))
    if not a.commit:
        print("DRY RUN: no database writes. Verify completeness and schema before using --commit.")
        return 0
    db=os.getenv("DATABASE_URL")
    if not db: raise SystemExit("DATABASE_URL is missing")
    import psycopg
    from psycopg.types.json import Jsonb
    with psycopg.connect(db) as conn:
        with conn.cursor() as cur:
            cur.execute("""insert into public.data_sources
              (slug,title,provider,source_url,published_on,source_updated_on,extracted_at,status,data_format,records_extracted,columns_retrieved,missing_information,metadata)
              values (%s,%s,%s,%s,%s,%s,now(),'extracted','CSV',%s,%s,%s,%s)
              on conflict (slug) do update set title=excluded.title, provider=excluded.provider, source_url=excluded.source_url,
              published_on=excluded.published_on, source_updated_on=excluded.source_updated_on, extracted_at=now(), status='extracted',
              data_format='CSV', records_extracted=excluded.records_extracted, columns_retrieved=excluded.columns_retrieved,
              missing_information=excluded.missing_information, metadata=excluded.metadata, updated_at=now()""",
              (a.slug,a.title,a.provider,a.source_url,a.published_on,a.updated_on,len(rows),columns,
               f"{missing} blank cells preserved as null; validation required before verified status.",Jsonb(report)))
            cur.executemany("insert into public.source_records(dataset_slug,record_hash,record_json) values (%s,%s,%s) on conflict (dataset_slug,record_hash) do nothing",[(a.slug,h,Jsonb(r)) for h,r in zip(hashes,rows)])
    print("Imported as extracted. Do not promote to verified until the source and data quality checks pass.")
    return 0
if __name__=="__main__": raise SystemExit(main())
