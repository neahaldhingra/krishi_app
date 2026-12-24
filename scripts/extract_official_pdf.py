#!/usr/bin/env python3
"""Extract every text page and detected table row from an official PDF.

The extractor deliberately keeps table cells in their original order and does
not guess column names, units, or commodity values. It writes a JSONL folder
that can be dry-run/imported with ingest_jsonl_to_supabase.py.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pdfplumber


def clean_cell(value: Any) -> str | None:
    if value is None:
        return None
    text = re.sub(r"\s+", " ", str(value)).strip()
    return text or None


def write_jsonl(path: Path, records: list[dict[str, Any]]) -> None:
    with path.open("w", encoding="utf-8", newline="\n") as stream:
        for record in records:
            stream.write(json.dumps(record, ensure_ascii=False, separators=(",", ":")) + "\n")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf_path", type=Path)
    parser.add_argument("--slug", required=True)
    parser.add_argument("--title", required=True)
    parser.add_argument("--provider", required=True)
    parser.add_argument("--source-url", required=True)
    parser.add_argument("--published-on")
    parser.add_argument("--updated-on")
    parser.add_argument("--output-root", type=Path, default=Path("data/raw"))
    args = parser.parse_args()

    if not args.pdf_path.is_file():
        raise SystemExit(f"PDF file not found: {args.pdf_path}")

    extracted_at = datetime.now(timezone.utc).isoformat()
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    output_dir = args.output_root / args.slug / run_id
    output_dir.mkdir(parents=True, exist_ok=False)

    table_records: list[dict[str, Any]] = []
    page_records: list[dict[str, Any]] = []
    total_tables = 0
    total_table_rows = 0
    pages_without_text = []
    table_column_counts: dict[str, int] = {}
    page_count = 0

    with pdfplumber.open(args.pdf_path) as pdf:
        page_count = len(pdf.pages)
        for page_number, page in enumerate(pdf.pages, start=1):
            page_text = page.extract_text(layout=False) or ""
            if not page_text.strip():
                pages_without_text.append(page_number)

            page_records.append({
                "page_number": page_number,
                "text": page_text,
                "page_width": page.width,
                "page_height": page.height,
            })

            tables = page.extract_tables() or []
            for table_index, table in enumerate(tables, start=1):
                if not table:
                    continue
                total_tables += 1
                nonempty_rows = 0
                for row_index, row in enumerate(table, start=1):
                    cells = [clean_cell(cell) for cell in (row or [])]
                    # Preserve even blank/repeated header rows; page/table/row
                    # positions make their provenance explicit.
                    table_records.append({
                        "pdf_page": page_number,
                        "table_index_on_page": table_index,
                        "row_index_in_table": row_index,
                        "column_count": len(cells),
                        "cells": cells,
                    })
                    nonempty_rows += 1
                    total_table_rows += 1
                    column_key = str(len(cells))
                    table_column_counts[column_key] = table_column_counts.get(column_key, 0) + 1

    write_jsonl(output_dir / "records.jsonl", table_records)
    write_jsonl(output_dir / "page_text.jsonl", page_records)

    file_hash = hashlib.sha256(args.pdf_path.read_bytes()).hexdigest()
    manifest = {
        "run_id": run_id,
        "slug": args.slug,
        "title": args.title,
        "provider": args.provider,
        "source_url": args.source_url,
        "published_on": args.published_on,
        "source_updated_on": args.updated_on,
        "extracted_at": extracted_at,
        "input_file_name": args.pdf_path.name,
        "input_file_sha256": file_hash,
        "format": "PDF_TABLE_ROWS_JSONL",
        "page_count": page_count,
        "pages_without_extractable_text": pages_without_text,
        "tables_detected": total_tables,
        "table_rows_extracted": total_table_rows,
        "unique_records_exported": len(table_records),
        "columns_retrieved": [
            "pdf_page",
            "table_index_on_page",
            "row_index_in_table",
            "column_count",
            "cells",
        ],
        "table_row_width_distribution": table_column_counts,
        "page_text_file": "page_text.jsonl",
        "notes": (
            "Raw table cells preserved in source order. No header inference, "
            "unit conversion, duplicate removal, or normalization performed. "
            "Repeated headers and repeated values are preserved with page/table "
            "coordinates. Review page_text.jsonl and PDF visually before verification."
        ),
    }
    (output_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    print(json.dumps({
        "output_dir": str(output_dir),
        "pages": page_count,
        "pages_without_extractable_text": len(pages_without_text),
        "tables_detected": total_tables,
        "table_rows_extracted": total_table_rows,
        "table_row_width_distribution": table_column_counts,
        "pdf_sha256": file_hash,
        "database_status": "not_imported",
        "verification_status": "extracted_not_verified",
    }, ensure_ascii=False, indent=2))
    print(
        "\nNext: inspect records.jsonl and page_text.jsonl. "
        "Run ingest_jsonl_to_supabase.py on this folder without --commit first. "
        "Only use --commit after confirming the PDF is the official file and "
        "the extracted tables/units are suitable."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
