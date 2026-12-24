import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

function normalize(value: unknown): string {
  return typeof value === "string" ? value.trim().toLocaleLowerCase("en-IN") : "";
}

function filterDistrictRecords(payload: unknown, state: string, district: string): { data: unknown; matched: number | null } {
  const filter = (records: unknown[]): unknown[] => records.filter((record) => {
    if (!record || typeof record !== "object") return false;
    const row = record as Record<string, unknown>;
    const rowDistrict = normalize(row.District ?? row.district ?? row.DISTRICT);
    const rowState = normalize(row.State ?? row.state ?? row.STATE);
    return rowDistrict === district && (!rowState || rowState === state);
  });

  if (Array.isArray(payload)) {
    const matches = filter(payload);
    return { data: matches, matched: matches.length };
  }
  if (payload && typeof payload === "object") {
    const object = payload as Record<string, unknown>;
    if (Array.isArray(object.data)) {
      const matches = filter(object.data);
      return { data: { ...object, data: matches }, matched: matches.length };
    }
    if (Array.isArray(object.records)) {
      const matches = filter(object.records);
      return { data: { ...object, records: matches }, matched: matches.length };
    }
  }
  // Do not discard a provider response whose schema differs from the known list format.
  return { data: payload, matched: null };
}

export async function GET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get("state")?.trim() ?? "";
  const district = request.nextUrl.searchParams.get("district")?.trim() ?? "";
  if (!state || !district) {
    return NextResponse.json({
      connected: false,
      status: "location_required",
      message: "Provide the farmer's state and district to request a location-specific weather result.",
      source: "https://api.imd.gov.in/public/api_reference.html",
    }, { status: 400 });
  }

  const endpoint = process.env.IMD_API_BASE_URL;
  if (!endpoint) {
    return NextResponse.json({
      connected: false,
      status: "access_pending",
      message: "Register with the official IMD API portal, confirm access to the district rainfall forecast API, then configure its exact endpoint and any required authentication.",
      source: "https://api.imd.gov.in/public/",
      requestedLocation: { state, district },
    }, { status: 503 });
  }

  try {
    const headers = new Headers({ Accept: "application/json" });
    const authName = process.env.IMD_AUTH_HEADER_NAME;
    const authValue = process.env.IMD_AUTH_HEADER_VALUE;
    if (authName && authValue) headers.set(authName, authValue);

    const response = await fetch(endpoint, { headers, cache: "no-store", signal: AbortSignal.timeout(20000) });
    const text = await response.text();
    if (!response.ok) {
      return NextResponse.json({
        connected: false,
        status: "upstream_error",
        upstreamStatus: response.status,
        message: text.slice(0, 500),
        source: endpoint,
        requestedLocation: { state, district },
      }, { status: 502 });
    }

    let raw: unknown;
    try { raw = JSON.parse(text); }
    catch { return NextResponse.json({ connected: false, status: "unexpected_format", message: "IMD returned a non-JSON response; it has not been treated as weather data.", source: endpoint }, { status: 502 }); }

    const filtered = filterDistrictRecords(raw, normalize(state), normalize(district));
    if (filtered.matched === null) {
      return NextResponse.json({
        connected: false,
        status: "unrecognized_schema",
        message: "IMD returned JSON, but its structure did not match the documented district/state record format. The response was not shown as a location-specific forecast.",
        source: endpoint,
        requestedLocation: { state, district },
      }, { status: 502 });
    }
    const fetchedAt = new Date().toISOString();
    let stored = false;
    let storageNote = "Supabase is not configured; this response is being returned live and has not been stored.";

    const db = getSupabaseAdmin();
    if (db) {
      const { error } = await db.from("weather_snapshots").insert({
        provider: "IMD",
        endpoint,
        location_name: `${district}, ${state}`,
        district,
        state,
        payload: filtered.data,
        source_url: "https://api.imd.gov.in/public/api_reference.html",
        fetched_at: fetchedAt,
      });
      stored = !error;
      storageNote = error ? `Live response returned; database snapshot was not stored: ${error.message}` : "Live response snapshot stored in Supabase.";
    }

    return NextResponse.json({
      connected: true,
      status: filtered.matched === 0 ? "no_matching_district" : "connected",
      fetchedAt,
      source: endpoint,
      requestedLocation: { state, district },
      matchedRecords: filtered.matched,
      stored,
      storageNote,
      data: filtered.data,
    });
  } catch (error) {
    return NextResponse.json({
      connected: false,
      status: "network_error",
      message: error instanceof Error ? error.message : "Unknown IMD connection error.",
      source: endpoint,
      requestedLocation: { state, district },
    }, { status: 502 });
  }
}
