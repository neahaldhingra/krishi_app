import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type Profile = Record<string, unknown>;
type QueryMapping = {
  state_field?: string;
  district_field?: string;
  crop_field?: string;
  season_field?: string;
};

function valueOf(profile: Profile, key: string): string {
  const value = profile[key];
  return typeof value === "string" ? value.trim() : "";
}

function readMapping(metadata: unknown): QueryMapping | null {
  if (!metadata || typeof metadata !== "object") return null;
  const mapping = (metadata as Record<string, unknown>).query_mapping;
  if (!mapping || typeof mapping !== "object") return null;
  const m = mapping as Record<string, unknown>;
  const result: QueryMapping = {};
  for (const field of ["state_field", "district_field", "crop_field", "season_field"] as const) {
    if (typeof m[field] === "string" && m[field].trim()) result[field] = m[field].trim();
  }
  return Object.keys(result).length ? result : null;
}

export async function POST(request: NextRequest) {
  let body: { message?: string; profile?: Profile; soilReport?: Profile };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) return NextResponse.json({ error: "Please enter a question." }, { status: 400 });

  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!apiKey || !model) {
    return NextResponse.json({ ready: false, message: "The AI provider is not configured yet. Add OPENAI_API_KEY and OPENAI_MODEL to the server environment." }, { status: 503 });
  }

  const db = getSupabaseAdmin();
  if (!db) {
    return NextResponse.json({ ready: false, message: "The database is not connected. KisanSaathi will not invent crop, scheme, weather or price information." }, { status: 503 });
  }

  const { data: sources, error: sourceError } = await db
    .from("data_sources")
    .select("slug,title,source_url,status,extracted_at,published_on,source_updated_on,metadata")
    .eq("status", "verified");
  if (sourceError) return NextResponse.json({ error: sourceError.message }, { status: 500 });
  if (!sources?.length) {
    return NextResponse.json({ ready: false, message: "No datasets have completed extraction and verification. The chatbot is waiting for real source data." }, { status: 409 });
  }

  const profile = body.profile ?? {};
  const matchedSources: Array<{ slug: string; title: string; source_url: string; extracted_at: string | null; published_on: string | null; source_updated_on: string | null }> = [];
  const matchedRecords: Array<{ dataset_slug: string; record_json: unknown; extracted_at: string }> = [];

  for (const source of sources) {
    const mapping = readMapping(source.metadata);
    if (!mapping) continue;
    let query = db
      .from("source_records")
      .select("dataset_slug,record_json,normalized_json,extracted_at")
      .eq("dataset_slug", source.slug);
    let scoped = false;
    let regionScoped = false;

    const filters: Array<[keyof QueryMapping, string]> = [
      ["state_field", valueOf(profile, "state")],
      ["district_field", valueOf(profile, "district")],
      ["crop_field", valueOf(profile, "crop")],
      ["season_field", valueOf(profile, "season")],
    ];
    for (const [mappingKey, filterValue] of filters) {
      const sourceField = mapping[mappingKey];
      if (sourceField && filterValue) {
        query = query.filter(`normalized_json->>${sourceField}`, "ilike", `%${filterValue}%`);
        scoped = true;
        if (mappingKey === "state_field" || mappingKey === "district_field") regionScoped = true;
      }
    }
    // Never ask the model to reason over an unfiltered arbitrary sample.
    if (!scoped || !regionScoped) continue;

    const { data, error } = await query.order("extracted_at", { ascending: false }).limit(30);
    if (error) return NextResponse.json({ error: `Could not retrieve ${source.slug}: ${error.message}` }, { status: 500 });
    if (data?.length) {
      matchedSources.push({ slug: source.slug, title: source.title, source_url: source.source_url, extracted_at: source.extracted_at, published_on: source.published_on, source_updated_on: source.source_updated_on });
      matchedRecords.push(...data);
    }
  }

  if (!matchedRecords.length) {
    return NextResponse.json({
      ready: false,
      message: "Verified datasets exist, but no matching records were found for the supplied farm details. Add a state or district and check the crop/season values, or complete the source field mappings.",
    }, { status: 409 });
  }

  const context = {
    sources: matchedSources,
    records: matchedRecords,
    farmerProfile: profile,
    farmerProvidedSoilReport: body.soilReport ?? {},
    userQuestion: message,
  };

  const client = new OpenAI({ apiKey });
  try {
    const response = await client.responses.create({
      model,
      instructions: [
        "You are KisanSaathi, a cautious agricultural information assistant for farmers in India.",
        "Use only the supplied location-filtered, verified government records and the farmer-provided soil values for factual claims. normalized_json contains canonical fields derived from the original source record_json.",
        "Never invent measurements, prices, eligibility, forecast values, record counts or dates.",
        "If the supplied records do not answer the question, clearly say that verified information is unavailable.",
        "Separate historical observations from forecasts. Never describe historical weather as a forecast.",
        "For schemes, distinguish beneficiary statistics from eligibility rules and link to the official source URL.",
        "Do not infer individual soil measurements from district-level information.",
        "State whether information is historical, current observation, or forecast, and include source names and source URLs.",
      ].join(" "),
      input: JSON.stringify(context),
    });
    return NextResponse.json({ ready: true, answer: response.output_text, sources: matchedSources });
  } catch (error) {
    return NextResponse.json({ ready: false, message: error instanceof Error ? error.message : "AI request failed." }, { status: 502 });
  }
}
