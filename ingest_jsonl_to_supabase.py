#!/usr/bin/env python3
"""Load a previously extracted Data.gov.in JSONL export into Supabase.

This lets users extract data before setting up Supabase, then import the local
export later without making another request to the government API.
"""
from __future__ import annotations

try:
    from dotenv import load_dotenv
    load_dotenv()
    load_dotenv(".env.local")
except ImportError:
    pass

import argparse
import hashlib
import json
import os
from pathlib import Path
from typing import Any


def digest(record: dict[str, Any]) -> str:
    raw = json.dumps(record, ensure_ascii=False, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run_dir", type=Path, help="Folder containing manifest.json and records.jsonl")
    parser.add_argument("--batch-size", type=int, default=500)
    parser.add_argument("--commit", action="store_true", help="Write to Supabase; default is dry-run")
    args = parser.parse_args()

    if args.batch_size < 1 or args.batch_size > 5000:
        raise SystemExit("--batch-size must be between 1 and 5000")
    manifest_path = args.run_dir / "manifest.json"
    records_path = args.run_dir / "records.jsonl"
    if not manifest_path.is_file() or not records_path.is_file():
        raise SystemExit("run_dir must contain both manifest.json and records.jsonl")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    required = ["slug", "title", "provider", "source_url", "extracted_at"]
    missing = [field for field in required if not manifest.get(field)]
    if missing:
        raise SystemExit(f"manifest.json is missing required fields: {missing}")

    records: list[dict[str, Any]] = []
    hashes: set[str] = set()
    duplicate_lines = 0
    with records_path.open("r", encoding="utf-8") as stream:
        for line_number, line in enumerate(stream, start=1):
            if not line.strip():
                continue
            try:
                record = json.loads(line)
            except json.JSONDecodeError as exc:
                raise SystemExit(f"Invalid JSON on line {line_number}: {exc}") from exc
            if not isinstance(record, dict):
                raise SystemExit(f"Line {line_number} is not a JSON object")
            row_hash = digest(record)
            if row_hash in hashes:
                duplicate_lines += 1
                continue
            hashes.add(row_hash)
            records.append(record)

    report = {
        "slug": manifest["slug"],
        "source_url": manifest["source_url"],
        "file": str(records_path),
        "unique_records_in_file": len(records),
        "duplicate_lines_skipped": duplicate_lines,
        "columns": manifest.get("columns_retrieved", []),
        "extracted_at": manifest["extracted_at"],
        "mode": "commit" if args.commit else "dry_run",
    }
    if not args.commit:
        print(json.dumps(report, ensure_ascii=False, indent=2))
        print("DRY RUN: no database writes. Add --commit after Supabase migration is applied.")
        return 0

    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise SystemExit("DATABASE_URL is missing. Configure Supabase before using --commit.")
    try:
        import psycopg
        from psycopg.types.json import Jsonb
    except ImportError as exc:
        raise SystemExit("Install requirements-ingestion.txt before using --commit") from exc

    metadata = {
        "resource_id": manifest.get("resource_id"),
        "api_url": manifest.get("api_url"),
        "extraction_run_id": manifest.get("run_id"),
        "source_rows_retrieved": manifest.get("source_rows_retrieved"),
        "unique_records_exported": manifest.get("unique_records_exported"),
        "duplicate_records_skipped": manifest.get("duplicate_records_skipped"),
        "columns_retrieved": manifest.get("columns_retrieved", []),
        "missing_or_blank_cells": manifest.get("missing_or_blank_cells"),
        "source_to_canonical_mapping": {},
    }

    inserted = 0
    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """insert into public.data_sources
                  (slug,title,provider,source_url,published_on,source_updated_on,extracted_at,status,data_format,
                   records_extracted,columns_retrieved,missing_information,metadata)
                  values (%s,%s,%s,%s,%s,%s,%s,'extracted','JSONL',%s,%s,%s,%s)
                  on conflict (slug) do update set title=excluded.title, provider=excluded.provider,
                  source_url=excluded.source_url, published_on=excluded.published_on,
                  source_updated_on=excluded.source_updated_on, extracted_at=excluded.extracted_at,
                  status='extracted', data_format='JSONL', records_extracted=excluded.records_extracted,
                  columns_retrieved=excluded.columns_retrieved, missing_information=excluded.missing_information,
                  metadata=public.data_sources.metadata || excluded.metadata, updated_at=now()""",
                (manifest["slug"], manifest["title"], manifest["provider"], manifest["source_url"],
                 manifest.get("published_on"), manifest.get("source_updated_on"), manifest["extracted_at"],
                 len(records), manifest.get("columns_retrieved", []),
                 "Imported from a local, previously extracted raw export; validate before verified status.", Jsonb(metadata))
            )
        conn.commit()

        for start in range(0, len(records), args.batch_size):
            batch = records[start:start + args.batch_size]
            with conn.cursor() as cur:
                cur.executemany(
                    """insert into public.source_records
                      (dataset_slug,record_hash,source_record_key,record_json,extracted_at)
                      values (%s,%s,%s,%s,%s)
                      on conflict (dataset_slug,record_hash) do nothing""",
                    [(manifest["slug"], digest(row), str(row.get("_id") or row.get("id") or "") or None,
                      Jsonb(row), manifest["extracted_at"]) for row in batch]
                )
                inserted += max(cur.rowcount, 0)
            conn.commit()

        with conn.cursor() as cur:
            cur.execute(
                """update public.data_sources set records_extracted=(select count(*) from public.source_records where dataset_slug=%s),
                  status='extracted', updated_at=now() where slug=%s""",
                (manifest["slug"], manifest["slug"])
            )
        conn.commit()

    report["database_records_inserted_this_run"] = inserted
    report["database_status"] = "extracted_not_verified"
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print("Imported records remain unverified until the source, fields, units, dates and coverage are reviewed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
