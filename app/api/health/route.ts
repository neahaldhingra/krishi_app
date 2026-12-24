import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

function getProjectHost(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.hostname;
  } catch {
    return "invalid_url";
  }
}

function getKeyKind(value: string | undefined): string {
  if (!value) return "missing";
  if (value.startsWith("sb_secret_")) return "new_secret_key";
  if (value.startsWith("eyJ")) return "legacy_jwt_key";
  return "unrecognized_format";
}

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const hasUrl = Boolean(supabaseUrl);
  const hasSecret = Boolean(secret);

  let database = "not_configured";
  let databaseError: {
    code?: string | null;
    message: string;
    details?: string | null;
    hint?: string | null;
  } | null = null;

  if (hasUrl && hasSecret) {
    try {
      const db = getSupabaseAdmin();
      if (!db) {
        database = "not_configured";
      } else {
        // A simple SELECT verifies the URL, API key, Data API and table grants.
        const { error } = await db.from("data_sources").select("slug").limit(1);
        if (error) {
          database = "connection_error";
          databaseError = {
            code: error.code ?? null,
            message: error.message,
            details: error.details ?? null,
            hint: error.hint ?? null,
          };
        } else {
          database = "connected";
        }
      }
    } catch (error) {
      database = "connection_error";
      databaseError = {
        message: error instanceof Error ? error.message : "Unexpected connection failure.",
      };
    }
  }

  return NextResponse.json({
    ok: true,
    app: "KisanSaathi",
    checkedAt: new Date().toISOString(),
    database,
    diagnostics: {
      supabaseUrlConfigured: hasUrl,
      supabaseProjectHost: getProjectHost(supabaseUrl),
      serverSecretConfigured: hasSecret,
      serverSecretType: getKeyKind(secret),
      check: "SELECT slug FROM public.data_sources LIMIT 1",
      error: databaseError,
    },
  });
}
