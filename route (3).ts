import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getSupabaseAdmin();
  let database = "not_configured";
  if (db) {
    const { error } = await db.from("data_sources").select("slug", { head: true, count: "exact" });
    database = error ? "connection_error" : "connected";
  }
  return NextResponse.json({
    ok: true,
    app: "KisanSaathi",
    checkedAt: new Date().toISOString(),
    database,
  });
}
