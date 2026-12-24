import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const configured = Boolean(process.env.OPENAI_API_KEY);
  return NextResponse.json({
    ok: true,
    app: "KisanSaathi",
    checkedAt: new Date().toISOString(),
    mode: configured ? "generative_ai" : "built_in_guidance",
    ai: configured ? "configured" : "built_in_guidance_ready",
    model: configured ? (process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini") : null,
    governmentApisRequired: false,
    liveWeatherAvailable: false,
    liveMandiPricesAvailable: false,
  });
}
