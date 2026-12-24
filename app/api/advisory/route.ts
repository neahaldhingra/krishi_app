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

function profileValue(profile: Profile, key: string): string {
  return typeof profile[key] === "string" ? String(profile[key]).trim() : "";
}

function offlineGuidance(message: string, profile: Profile, soil: Profile): string {
  const q = message.toLocaleLowerCase("en-IN");
  const crop = profileValue(profile, "crop") || "your crop";
  const state = profileValue(profile, "state");
  const district = profileValue(profile, "district");
  const season = profileValue(profile, "season");
  const soilType = profileValue(profile, "soil");
  const irrigation = profileValue(profile, "irrigation");
  const location = [district, state].filter(Boolean).join(", ");
  const context = [
    location ? `Location: ${location}.` : "",
    season ? `Season selected: ${season}.` : "",
    soilType ? `Soil type entered: ${soilType}.` : "",
    irrigation ? `Irrigation: ${irrigation}.` : "",
    profileValue(profile, "land") ? `Land size: ${profileValue(profile, "land")}.` : "",
  ].filter(Boolean).join(" ");

  if (/weather|rain|forecast|monsoon|temperature|heat|cold|frost|wind/.test(q)) {
    return `Weather planning for ${crop}${location ? ` in ${location}` : ""}\n\n${context}\n\nI do not have live weather data, so I cannot tell you whether it will rain or give a five-day forecast. Before irrigation, spraying, sowing or harvesting:\n1. Check a current local forecast and any district weather warning on the day of the activity.\n2. Avoid spraying when rain is expected soon or wind is strong; follow the product label and local agricultural advice.\n3. Keep field drains clear where waterlogging is a risk.\n4. Base irrigation on crop stage, soil moisture and your local agricultural guidance rather than this general message.\n\nTell me the crop and its growth stage to get more focused general planning guidance. `;
  }

  if (/mandi|market price|selling price|sell my|rate today|price today|minimum support price|msp/.test(q)) {
    return `Understanding mandi prices for ${crop}\n\nI cannot retrieve today's live mandi rate. To compare two market offers, write down the quoted price and unit (for example, per quintal), quality/grade, weighing or market deductions, transport cost and any commission. Compare the net amount you would receive, not only the headline rate.\n\nShare the current quotes you have, including the market name and unit, and I can help you compare the arithmetic. Confirm current rates with the market/APMC before travelling or selling.`;
  }

  if (/scheme|pm-kisan|pm kisan|fasal bima|insurance|subsidy|yojana|eligib|benefit|government/.test(q)) {
    return `Farmer scheme information\n\nI can explain the general purpose of common farmer-support schemes, such as income support or crop insurance, but I cannot check a live application or confirm your eligibility. Rules, benefit amounts, deadlines and required documents can change and may vary by state, crop and season.\n\nBefore applying, confirm the latest notice with the official scheme portal or your local agriculture office. Do not share Aadhaar numbers, bank details, passwords or OTPs in this chatbot.\n\nTell me the scheme name and your question (for example, documents, application steps or general eligibility conditions) and I can explain what to check.`;
  }

  if (/soil|ph|nitrogen|phosphorus|potassium|fertili[sz]|nutrient|organic carbon|salinity|ec\b/.test(q) || Object.values(soil).some((v) => String(v).trim())) {
    const values = Object.entries(soil).filter(([, value]) => String(value).trim()).map(([key, value]) => `${key.toUpperCase()}: ${value}`);
    return `Soil guidance for ${crop}\n\n${values.length ? `Soil values you entered: ${values.join("; ")}.\n\n` : "No soil-test measurements were supplied with this question.\n\n"}Soil-test values must be interpreted with their units, the lab's rating categories, crop, soil type and local recommendations. pH helps describe acidity or alkalinity; electrical conductivity (EC) relates to soluble salts; organic carbon is an indicator of soil organic matter; N, P and K are major plant nutrients. Do not apply fertilizer or amendments from a number alone.\n\nUse the recommendations printed on your Soil Health Card or ask a local soil-testing/agriculture officer to interpret the report for your crop. You can ask me to explain one parameter at a time.`;
  }

  if (/crop|sow|sowing|plant|seed|variety|harvest|yield|kharif|rabi|zaid/.test(q)) {
    return `Crop guidance for ${crop}${location ? ` in ${location}` : ""}\n\n${context}\n\nA sensible crop choice depends on the local sowing window, reliable water availability, soil drainage and pH, seed variety, crop duration, pest pressure, labour and a realistic market option. I do not have a verified live district crop database, so I will not claim that a particular crop is guaranteed to perform well in your field.\n\nBefore deciding:\n1. Check the current local sowing calendar and recommendations from your agriculture department or KVK.\n2. Compare the crop's water needs with your irrigation source.\n3. Review your soil-test report and the variety's recommended zone.\n4. Consider rotation, input costs and access to a buyer.\n\nTell me the exact crop and whether you are planning to sow, already growing it, or preparing to harvest.`;
  }

  if (/irrigat|water|drain|waterlog|drought/.test(q)) {
    return `Irrigation guidance for ${crop}\n\n${context}\n\nCheck soil moisture in the active root zone, the crop's growth stage, recent rainfall and the soil's drainage before irrigating. Avoid following a fixed schedule without considering these conditions. Rainfed fields need a different plan from canal- or tubewell-irrigated fields. Keep drainage channels clear where standing water is a risk.\n\nTell me the crop, growth stage, soil type and irrigation source for more focused general guidance. Confirm the schedule with local agricultural advice.`;
  }

  return `Namaste! I can help with general farming questions about crops, soil-test values, irrigation, seasonal weather preparedness, farmer schemes and mandi-price comparisons.\n\nYour farm profile: ${[crop, location, season, soilType, irrigation].filter(Boolean).join(" · ") || "not filled in yet"}.\n\nTry asking: “How should I plan irrigation for my crop?”, “Explain the pH value on my soil test”, “What should I compare before selling at a mandi?”, or “Explain PM-KISAN in general terms.”\n\nThis built-in mode does not fetch live weather, current mandi prices or current scheme records. It provides basic prepared guidance rather than a fully generative AI response.`;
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
  const farmerProfile = cleanProfile(body.profile);
  const soilReport = cleanSoilReport(body.soilReport);

  // Built-in guidance lets the app answer common farming topics without paid AI,
  // government APIs, database credentials, or external data connections.
  if (!apiKey) {
    return NextResponse.json({
      ready: true,
      mode: "built_in_guidance",
      answer: offlineGuidance(message, farmerProfile, soilReport),
      notice: "Built-in guidance mode: no live government, weather, or market data was queried. For broad or unusual questions, connect a generative AI provider.",
    });
  }

  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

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
