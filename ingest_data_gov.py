#!/usr/bin/env python3
"""Download a complete Data.gov.in resource to disk, optionally ingesting it to Supabase.

The script deliberately separates extraction from database integration:
- Default: save every raw API page and a deduplicated JSONL file locally.
- Optional --commit-db: also write unique records and source metadata to Supabase.

Requires a real API key and exact resource UUID confirmed on the official resource page.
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
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

BASE = "https://api.data.gov.in/resource/{}"


def stable_hash(record: dict[str, Any]) -> str:
    raw = json.dumps(record, ensure_ascii=False, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def as_int(value: Any) -> int | None:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--resource-id", required=True, help="Exact resource UUID from the official Data.gov.in resource/API page")
    parser.add_argument("--slug", required=True, help="Stable dataset slug, e.g. crop-production")
    parser.add_argument("--source-url", required=True, help="Canonical official resource URL")
    parser.add_argument("--title", required=True)
    parser.add_argument("--provider", required=True)
    parser.add_argument("--published-on", default=None, help="Source publication date YYYY-MM-DD, if listed")
    parser.add_argument("--updated-on", default=None, help="Source update date YYYY-MM-DD, if listed")
    parser.add_argument("--limit", type=int, default=10000, help="Rows per API page; official portal examples allow up to 10000")
    parser.add_argument("--sleep", type=float, default=0.2, help="Delay between pages in seconds")
    parser.add_argument("--output-dir", type=Path, default=Path("data/raw"), help="Directory for raw pages and JSONL output")
    parser.add_argument("--commit-db", action="store_true", help="Also ingest to Supabase; requires DATABASE_URL and applied migration")
    args = parser.parse_args()

    api_key = os.getenv("DATA_GOV_API_KEY")
    if not api_key:
        print("ERROR: DATA_GOV_API_KEY is missing. Generate a key through your registered Data.gov.in account.", file=sys.stderr)
        return 2
    if args.limit < 1 or args.limit > 10000:
        print("ERROR: --limit must be between 1 and 10000.", file=sys.stderr)
        return 2
    if args.sleep < 0:
        print("ERROR: --sleep cannot be negative.", file=sys.stderr)
        return 2

    db_url = os.getenv("DATABASE_URL")
    if args.commit_db and not db_url:
        print("ERROR: --commit-db requires DATABASE_URL. Local extraction can run without Supabase.", file=sys.stderr)
        return 2

    psycopg = None
    Jsonb = None
    if args.commit_db:
        try:
            import psycopg as _psycopg
            from psycopg.types.json import Jsonb as _Jsonb
            psycopg, Jsonb = _psycopg, _Jsonb
        except ImportError:
            print("ERROR: Install requirements-ingestion.txt to use --commit-db.", file=sys.stderr)
            return 2

    run_time = datetime.now(timezone.utc)
    run_id = run_time.strftime("%Y%m%dT%H%M%SZ")
    run_dir = args.output_dir / args.slug / run_id
    run_dir.mkdir(parents=True, exist_ok=False)
    pages_dir = run_dir / "pages"
    pages_dir.mkdir()
    jsonl_path = run_dir / "records.jsonl"
    report_path = run_dir / "manifest.json"

    session = requests.Session()
    session.headers.update({"User-Agent": "KisanSaathi-DataIngestion/1.1", "Accept": "application/json"})

    offset = 0
    total: int | None = None
    source_rows = 0
    unique_rows = 0
    duplicate_rows = 0
    inserted_db = 0
    columns: set[str] = set()
    missing_cells = 0
    seen_hashes: set[str] = set()
    page_number = 0
    extracted_at = run_time.isoformat()
    db_conn = None

    try:
        if args.commit_db:
            db_conn = psycopg.connect(db_url)
            with db_conn.cursor() as cur:
                cur.execute(
                    """insert into public.data_sources
                      (slug,title,provider,source_url,status,published_on,source_updated_on,extracted_at,data_format,metadata)
                      values (%s,%s,%s,%s,'access_pending',%s,%s,%s,'JSON',%s)
                      on conflict (slug) do update set title=excluded.title, provider=excluded.provider,
                      source_url=excluded.source_url, published_on=excluded.published_on,
                      source_updated_on=excluded.source_updated_on, updated_at=now()""",
                    (args.slug, args.title, args.provider, args.source_url, args.published_on,
                     args.updated_on, run_time, Jsonb({"resource_id": args.resource_id, "ingestion": "Data.gov.in paginated API"}))
                )
            db_conn.commit()

        with jsonl_path.open("w", encoding="utf-8") as output:
            while True:
                response = session.get(
                    BASE.format(args.resource_id),
                    params={"api-key": api_key, "format": "json", "offset": offset, "limit": args.limit},
                    timeout=(15, 90),
                )
                if response.status_code in (401, 403):
                    raise RuntimeError(f"Provider denied access (HTTP {response.status_code}). Check the API key and resource permissions.")
                if response.status_code == 404:
                    raise RuntimeError("Resource endpoint returned 404. Confirm the exact resource UUID and whether an API is provisioned for this resource.")
                if response.status_code == 429:
                    raise RuntimeError("Provider rate-limited the request (HTTP 429). Retry later with a longer --sleep value.")
                response.raise_for_status()
                try:
                    payload = response.json()
                except ValueError as exc:
                    raise RuntimeError("Provider response was not JSON; no records from this page were accepted.") from exc
                if not isinstance(payload, dict) or not isinstance(payload.get("records"), list):
                    message = payload.get("message") if isinstance(payload, dict) else None
                    raise RuntimeError(f"Response has no records array. Provider message: {message or 'not supplied'}")

                page_records = payload["records"]
                raw_total = payload.get("total")
                if raw_total is None:
                    raw_total = payload.get("count_total")
                if total is None:
                    total = as_int(raw_total)

                page_file = pages_dir / f"page_{page_number:06d}.json"
                page_file.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

                if not page_records:
                    break

                page_unique: list[tuple[str, dict[str, Any]]] = []
                for row in page_records:
                    if not isinstance(row, dict):
                        raise RuntimeError("A record was not a JSON object. Raw page is preserved; stopping rather than dropping it.")
                    source_rows += 1
                    columns.update(str(key) for key in row.keys())
                    missing_cells += sum(value is None or (isinstance(value, str) and not value.strip()) for value in row.values())
                    digest = stable_hash(row)
                    if digest in seen_hashes:
                        duplicate_rows += 1
                        continue
                    seen_hashes.add(digest)
                    unique_rows += 1
                    page_unique.append((digest, row))
                    output.write(json.dumps(row, ensure_ascii=False, separators=(",", ":"), default=str) + "\n")

                if db_conn is not None and page_unique:
                    with db_conn.cursor() as cur:
                        cur.executemany(
                            """insert into public.source_records
                              (dataset_slug,record_hash,source_record_key,record_json,extracted_at)
                              values (%s,%s,%s,%s,%s)
                              on conflict (dataset_slug,record_hash) do nothing""",
                            [(args.slug, digest, str(row.get("_id") or row.get("id") or "") or None, Jsonb(row), run_time)
                             for digest, row in page_unique]
                        )
                        inserted_db += max(cur.rowcount, 0)
                        cur.execute(
                            """update public.data_sources set status='extracted', extracted_at=%s,
                              records_extracted=(select count(*) from public.source_records where dataset_slug=%s),
                              columns_retrieved=%s, data_format='JSON',
                              missing_information=%s, metadata=metadata || %s, updated_at=now()
                              where slug=%s""",
                            (run_time, args.slug, sorted(columns),
                             f"{missing_cells} blank/null cells seen; inspect before verification.",
                             Jsonb({"api_total_reported": total, "source_rows_seen": source_rows,
                                    "unique_rows_in_export": unique_rows, "duplicate_rows_skipped": duplicate_rows,
                                    "extraction_run_id": run_id}), args.slug)
                        )
                    db_conn.commit()

                print(f"Page {page_number + 1}: got {len(page_records)}; unique export {unique_rows}; duplicates skipped {duplicate_rows}; total reported {total}")
                offset += len(page_records)
                page_number += 1

                if total is not None and offset >= total:
                    break
                if len(page_records) < args.limit:
                    break
                if args.sleep:
                    time.sleep(args.sleep)

        if db_conn is not None:
            with db_conn.cursor() as cur:
                cur.execute(
                    """update public.data_sources set status='extracted', extracted_at=%s,
                      records_extracted=(select count(*) from public.source_records where dataset_slug=%s),
                      columns_retrieved=%s, data_format='JSON', updated_at=now()
                      where slug=%s""",
                    (run_time, args.slug, sorted(columns), args.slug)
                )
            db_conn.commit()

        report = {
            "slug": args.slug,
            "title": args.title,
            "provider": args.provider,
            "source_url": args.source_url,
            "api_url": BASE.format(args.resource_id),
            "resource_id": args.resource_id,
            "published_on": args.published_on,
            "source_updated_on": args.updated_on,
            "extracted_at": extracted_at,
            "run_id": run_id,
            "records_reported_total": total,
            "source_rows_retrieved": source_rows,
            "unique_records_exported": unique_rows,
            "duplicate_records_skipped": duplicate_rows,
            "database_records_inserted_this_run": inserted_db if args.commit_db else None,
            "columns_retrieved": sorted(columns),
            "missing_or_blank_cells": missing_cells,
            "format": "JSON pages + deduplicated JSONL",
            "raw_pages_directory": str(pages_dir),
            "deduplicated_records_file": str(jsonl_path),
            "database_commit_requested": bool(args.commit_db),
            "status": "extracted_not_yet_verified",
            "note": "Validate source completeness, record dates, columns, units and coverage before marking verified.",
        }
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps(report, ensure_ascii=False, indent=2))
        print(f"\nSaved complete raw pages and deduplicated records under: {run_dir}")
        return 0

    except Exception as exc:
        error_report = {
            "slug": args.slug,
            "source_url": args.source_url,
            "extracted_at": extracted_at,
            "source_rows_retrieved_before_error": source_rows,
            "error": str(exc),
            "raw_pages_directory": str(pages_dir),
            "status": "error_partial_extraction",
        }
        report_path.write_text(json.dumps(error_report, ensure_ascii=False, indent=2), encoding="utf-8")
        if db_conn is not None:
            try:
                with db_conn.cursor() as cur:
                    cur.execute("update public.data_sources set status='error', missing_information=%s, updated_at=now() where slug=%s", (str(exc), args.slug))
                db_conn.commit()
            except Exception:
                pass
        print(f"ERROR: {exc}", file=sys.stderr)
        print(f"Partial raw pages, if any, are preserved under: {run_dir}", file=sys.stderr)
        return 1
    finally:
        if db_conn is not None:
            db_conn.close()
        session.close()


if __name__ == "__main__":
    raise SystemExit(main())
