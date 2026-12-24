import { NextResponse } from "next/server";
import { sourceManifest } from "@/lib/source-manifest";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getSupabaseAdmin();
  let dbConnected = false;
  const ingested: Record<string, string> = {};

  if (db) {
    const { data, error } = await db.from("data_sources").select("slug,status,extracted_at");
    if (!error) {
      dbConnected = true;
      for (const row of data ?? []) ingested[row.slug] = row.status;
    }
  }

  const datasets = sourceManifest.map((source) => ({
    ...source,
    databaseStatus: ingested[source.slug] ?? "not_ingested",
  }));

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    database: dbConnected ? "connected" : "not_configured_or_unavailable",
    dataGovApiKeyConfigured: Boolean(process.env.DATA_GOV_API_KEY),
    imdEndpointConfigured: true,
    imdEndpointSource: process.env.IMD_API_BASE_URL ? "environment_override" : "official_documented_default",
    imdEndpoint: process.env.IMD_API_BASE_URL?.trim() || "https://api.imd.gov.in/api/v1/state_district_rainfall_forecast",
    imdAuthConfigured: Boolean(process.env.IMD_AUTH_HEADER_NAME && process.env.IMD_AUTH_HEADER_VALUE),
    openAiConfigured: Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL),
    datasets,
  });
}
