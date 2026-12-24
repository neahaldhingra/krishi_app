import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { sourceManifest } from "@/lib/source-manifest";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const source = sourceManifest.find((item) => item.slug === slug);
  if (!source) return NextResponse.json({ error: "Unknown dataset." }, { status: 404 });

  const db = getSupabaseAdmin();
  if (!db) {
    return NextResponse.json({
      dataset: source,
      records: [],
      connected: false,
      message: "Database is not configured. No sample records are substituted.",
    }, { status: 503 });
  }

  const limit = Math.min(Number(request.nextUrl.searchParams.get("limit") ?? "50") || 50, 200);
  const { data, error } = await db
    .from("source_records")
    .select("record_json,record_hash,extracted_at")
    .eq("dataset_slug", slug)
    .order("extracted_at", { ascending: false })
    .limit(limit);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ dataset: source, records: data ?? [], connected: true });
}
