import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  // Validate the submitted payload, but do not store personal farm/soil records
  // until farmer authentication and per-user row-level access are implemented.
  let payload: Record<string, unknown>;
  try { payload = await request.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }

  const numericFields = ["n", "p", "k", "s", "zn", "fe", "cu", "mn", "b", "ph", "ec", "oc"];
  for (const field of numericFields) {
    const value = payload[field];
    if (value !== null && value !== undefined && value !== "" && !Number.isFinite(Number(value))) {
      return NextResponse.json({ error: `Invalid numeric value for ${field}.` }, { status: 400 });
    }
  }

  return NextResponse.json({
    saved: false,
    message: "Your soil values are available in this browser session, but cloud saving is disabled until secure farmer sign-in and per-farmer database access are configured.",
    source: "https://soilhealth.dac.gov.in/home",
  }, { status: 409 });
}
