#!/usr/bin/env python3
"""Create canonical query fields while preserving every original source field.

Mapping file example (JSON):
  {"state": "State Name", "district": "District Name", "crop": "Crop", "season": "Season"}

The keys are canonical app fields; values are exact raw JSON keys from the
source dataset. This script leaves dataset status at 'extracted'.
"""
from __future__ import annotations
try:
    from dotenv import load_dotenv
    load_dotenv()
    load_dotenv(".env.local")
except ImportError:
    pass
import argparse, json, os
from pathlib import Path
import psycopg
from psycopg.types.json import Jsonb

ALLOWED = {"state", "district", "crop", "season", "year", "date", "market", "commodity", "variety", "minimum_price", "maximum_price", "modal_price", "rainfall_mm", "temperature_c", "humidity_percent", "warning", "scheme_name"}

def main() -> int:
    parser=argparse.ArgumentParser()
    parser.add_argument("--slug",required=True)
    parser.add_argument("--mapping",type=Path,required=True,help="JSON mapping from canonical field to exact source column")
    parser.add_argument("--batch-size",type=int,default=500)
    args=parser.parse_args()
    db=os.getenv("DATABASE_URL")
    if not db: raise SystemExit("DATABASE_URL is missing")
    mapping=json.loads(args.mapping.read_text(encoding="utf-8"))
    if not isinstance(mapping,dict) or not mapping: raise SystemExit("Mapping must be a non-empty JSON object")
    invalid=set(mapping)-ALLOWED
    if invalid: raise SystemExit(f"Unsupported canonical keys: {sorted(invalid)}")
    if not all(isinstance(v,str) and v.strip() for v in mapping.values()): raise SystemExit("Every source column must be a non-empty string")
    query_mapping={}
    for canonical in ("state","district","crop","season"):
        if canonical in mapping: query_mapping[f"{canonical}_field"]=canonical
    updated=0
    with psycopg.connect(db) as conn:
        last_id=0
        while True:
            with conn.cursor() as cur:
                cur.execute("select id, record_json from public.source_records where dataset_slug=%s and id>%s order by id limit %s",(args.slug,last_id,args.batch_size))
                rows=cur.fetchall()
            if not rows: break
            updates=[]
            for record_id, raw in rows:
                normalized={canonical: raw.get(source_key) for canonical,source_key in mapping.items() if source_key in raw}
                updates.append((Jsonb(normalized),record_id))
                last_id=record_id
            with conn.cursor() as cur:
                cur.executemany("update public.source_records set normalized_json=%s where id=%s",updates)
            conn.commit()
            updated+=len(updates)
        with conn.cursor() as cur:
            cur.execute("""update public.data_sources
              set metadata=metadata || %s, status='extracted', updated_at=now()
              where slug=%s""",(Jsonb({"source_to_canonical_mapping":mapping,"query_mapping":query_mapping}),args.slug))
        conn.commit()
    print(json.dumps({"slug":args.slug,"rows_normalized":updated,"query_mapping":query_mapping,"status":"extracted_not_verified"},indent=2))
    print("Review the mapping and sample rows, confirm source dates/completeness, then manually mark the dataset verified.")
    return 0
if __name__=="__main__": raise SystemExit(main())
