import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

export const dynamic = "force-dynamic";

type Profile = Record<string, unknown>;

function cleanProfile(value: unknown): Profile {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const allowed = ["state", "district", "land", "soil", "irrigation", "season", "crop"];
  return Object.fromEntries(
    allowed
      .filter((key) => typeof source[key] === "string")
      .map((key) => [key, String(source[key]).trim().slice(0, 160)])
  );
}

function cleanSoilReport(value: unknown): Profile {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const allowed = ["n", "p", "k", "s", "zn", "fe", "cu", "mn", "b", "ph", "ec", "oc"];
  return Object.fromEntries(
    allowed
      .filter((key) => typeof source[key] === "string" || typeof source[key] === "number")
      .map((key) => [key, String(source[key]).trim().slice(0, 100)])
  );
}

export async function POST(request: NextRequest) {
  let body: { message?: string; profile?: Profile; soilReport?: Profile };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.trim().slice(0, 4000) : "";
  if (!message) {
    return NextResponse.json({ error: "Please enter a question." }, { status: 400 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      ready: false,
      code: "ai_setup_required",
      message: "The AI assistant is not connected yet. Add an OpenAI API key as OPENAI_API_KEY in your Vercel project’s Environment Variables, then redeploy.",
    }, { status: 503 });
  }

  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  const farmerProfile = cleanProfile(body.profile);
  const soilReport = cleanSoilReport(body.soilReport);

  const client = new OpenAI({ apiKey });
  try {
    const response = await client.responses.create({
      model,
      instructions: [
        "You are KisanSaathi, a helpful agricultural information assistant for farmers in India.",
        "Answer using general agricultural knowledge and the farmer details supplied in the user context. You do not have access to live government databases, live weather feeds, current mandi prices, or current scheme portals.",
        "Never pretend that you queried IMD, Data.gov.in, a government website, a market, or a live dataset. Never invent live forecasts, current prices, current scheme rules, subsidy amounts, eligibility decisions, or official statistics.",
        "For weather questions, provide general seasonal preparedness and explain that you cannot see the current local forecast. Encourage the user to check a current local forecast before making weather-dependent decisions.",
        "For mandi questions, explain price factors and how to compare quotes. Do not invent today's prices. Ask the user to provide a quote if they want help comparing it.",
        "For government schemes, give only a general overview and say that eligibility, deadlines, documents, and benefits can change and must be confirmed with the official portal or local agriculture office.",
        "For crop and soil guidance, use the farmer's profile and soil values when supplied. Explain assumptions, do not infer missing soil-test measurements, and recommend local agricultural extension advice for high-impact decisions.",
        "Do not prescribe pesticide or fertilizer quantities without the product label, crop, formulation, and local agronomic context. Encourage following the product label and qualified local guidance.",
        "Be clear, practical, and beginner-friendly. Use short steps when useful. If information may have changed recently, explicitly say it needs current verification.",
      ].join(" "),
      input: JSON.stringify({
        farmerProfile,
        farmerProvidedSoilValues: soilReport,
        userQuestion: message,
      }),
    });

    return NextResponse.json({
      ready: true,
      mode: "general_ai_guidance",
      model,
      answer: response.output_text,
      notice: "Generated from general AI knowledge and the farmer details provided. No live government, weather, or market data was queried.",
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "AI request failed.";
    return NextResponse.json({
      ready: false,
      message: detail,
    }, { status: 502 });
  }
}
