#!/usr/bin/env python3
"""Check KisanSaathi integration prerequisites without exposing secrets."""
from __future__ import annotations

try:
    from dotenv import load_dotenv
    load_dotenv()
    load_dotenv(".env.local")
except ImportError:
    pass

import argparse
import json
import os
import sys
from typing import Any

import requests


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-gov-resource-id", help="Optional exact official resource UUID; performs one-record access test")
    parser.add_argument("--test-imd", action="store_true", help="Test IMD_API_TEST_URL or IMD_API_BASE_URL if configured")
    args = parser.parse_args()

    checks: dict[str, dict[str, Any]] = {
        "data_gov_api_key": {"configured": bool(os.getenv("DATA_GOV_API_KEY")), "status": "ready" if os.getenv("DATA_GOV_API_KEY") else "needs_user_action"},
        "supabase_url": {"configured": bool(os.getenv("NEXT_PUBLIC_SUPABASE_URL")), "status": "ready" if os.getenv("NEXT_PUBLIC_SUPABASE_URL") else "needs_user_action"},
        "supabase_service_role": {"configured": bool(os.getenv("SUPABASE_SERVICE_ROLE_KEY")), "status": "ready" if os.getenv("SUPABASE_SERVICE_ROLE_KEY") else "needs_user_action"},
        "database_url": {"configured": bool(os.getenv("DATABASE_URL")), "status": "ready" if os.getenv("DATABASE_URL") else "needs_user_action"},
        "openai": {"configured": bool(os.getenv("OPENAI_API_KEY") and os.getenv("OPENAI_MODEL")), "status": "ready" if os.getenv("OPENAI_API_KEY") and os.getenv("OPENAI_MODEL") else "optional_not_configured"},
        "soil_health_card": {"status": "manual_report_input_supported; public bulk API not verified", "requires_confirmation": True},
    }

    if args.data_gov_resource_id:
        key = os.getenv("DATA_GOV_API_KEY")
        if not key:
            checks["data_gov_resource_test"] = {"status": "blocked", "reason": "DATA_GOV_API_KEY is not configured"}
        else:
            try:
                response = requests.get(
                    f"https://api.data.gov.in/resource/{args.data_gov_resource_id}",
                    params={"api-key": key, "format": "json", "offset": 0, "limit": 1},
                    headers={"Accept": "application/json", "User-Agent": "KisanSaathi-Preflight/1.0"},
                    timeout=(15, 45),
                )
                if response.ok:
                    payload = response.json()
                    has_records = isinstance(payload, dict) and isinstance(payload.get("records"), list)
                    checks["data_gov_resource_test"] = {
                        "http_status": response.status_code,
                        "status": "accessible" if has_records else "unexpected_response",
                        "one_record_returned": bool(has_records and payload["records"]),
                        "reported_total": payload.get("total") if isinstance(payload, dict) else None,
                    }
                else:
                    checks["data_gov_resource_test"] = {"http_status": response.status_code, "status": "denied_or_unavailable", "message": response.text[:350]}
            except Exception as exc:
                checks["data_gov_resource_test"] = {"status": "network_or_response_error", "message": str(exc)}

    if args.test_imd:
        endpoint = os.getenv("IMD_API_TEST_URL") or os.getenv("IMD_API_BASE_URL")
        if not endpoint:
            checks["imd_test"] = {"status": "blocked", "reason": "Set IMD_API_TEST_URL or IMD_API_BASE_URL to an exact endpoint from IMD's reference/portal"}
        else:
            headers = {"Accept": "application/json"}
            header_name, header_value = os.getenv("IMD_AUTH_HEADER_NAME"), os.getenv("IMD_AUTH_HEADER_VALUE")
            if header_name and header_value:
                headers[header_name] = header_value
            try:
                response = requests.get(endpoint, headers=headers, timeout=(15, 45))
                content_type = response.headers.get("Content-Type", "")
                checks["imd_test"] = {
                    "http_status": response.status_code,
                    "status": "accessible" if response.ok else "denied_or_unavailable",
                    "content_type": content_type,
                    "response_preview": response.text[:250],
                }
            except Exception as exc:
                checks["imd_test"] = {"status": "network_or_response_error", "message": str(exc)}

    db_url = os.getenv("DATABASE_URL")
    if db_url:
        try:
            import psycopg
            with psycopg.connect(db_url, connect_timeout=10) as conn, conn.cursor() as cur:
                cur.execute("select to_regclass('public.data_sources'), to_regclass('public.source_records')")
                result = cur.fetchone()
            checks["database_test"] = {"status": "connected" if result and all(result) else "connected_schema_missing", "required_tables_present": bool(result and all(result))}
        except Exception as exc:
            checks["database_test"] = {"status": "connection_error", "message": str(exc)}
    else:
        checks["database_test"] = {"status": "needs_user_action", "reason": "DATABASE_URL is not configured"}

    print(json.dumps({"project": "KisanSaathi", "checks": checks}, indent=2, ensure_ascii=False))
    hard_blockers = ["data_gov_api_key", "database_url"]
    return 0 if all(checks[key].get("configured") for key in hard_blockers) else 2


if __name__ == "__main__":
    raise SystemExit(main())
