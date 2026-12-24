import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const configured = Boolean(process.env.OPENAI_API_KEY);
  return NextResponse.json({
    ok: true,
    app: "KisanSaathi",
    checkedAt: new Date().toISOString(),
    mode: "general_ai_guidance",
    ai: configured ? "configured" : "setup_required",
    model: configured ? (process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini") : null,
    governmentApisRequired: false,
    liveWeatherAvailable: false,
    liveMandiPricesAvailable: false,
  });
}
