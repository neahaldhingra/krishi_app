"use client";

import { useEffect, useState } from "react";

type Tab = "overview" | "crops" | "schemes" | "weather" | "mandi" | "soil";
type DatasetStatus = {
  openAiConfigured: boolean;
  mode?: string;
  openAiModel?: string | null;
};

const sections: { id: Tab; icon: string; title: string; subtitle: string }[] = [
  { id: "overview", icon: "⌂", title: "Overview", subtitle: "Your farm at a glance" },
  { id: "crops", icon: "♧", title: "Crop guidance", subtitle: "AI-assisted crop information" },
  { id: "schemes", icon: "▣", title: "Government schemes", subtitle: "General scheme explanations" },
  { id: "weather", icon: "☼", title: "Weather planning", subtitle: "Seasonal preparedness guidance" },
  { id: "mandi", icon: "₹", title: "Mandi guidance", subtitle: "Understand market prices" },
  { id: "soil", icon: "♢", title: "Soil health", subtitle: "Your Soil Health Card" },
];



export default function Home() {
  const [tab, setTab] = useState<Tab>("overview");
  const [status, setStatus] = useState<DatasetStatus | null>(null);
  const [profile, setProfile] = useState({ state: "", district: "", land: "", soil: "", irrigation: "", season: "", crop: "" });
  const [message, setMessage] = useState("");
  const [chat, setChat] = useState<{ role: "assistant" | "user"; content: string }[]>([
    { role: "assistant", content: "Namaste! I’m KisanSaathi. Ask me about crops, soil, irrigation, farming practices, schemes, weather preparedness, or markets. I use general agricultural knowledge and the farm details you provide; I do not have live weather forecasts or current mandi prices." },
  ]);
  const [busy, setBusy] = useState(false);
  const [soil, setSoil] = useState<Record<string, string>>({ state: "", district: "", village: "", report_date: "", sample_reference: "", n: "", p: "", k: "", s: "", zn: "", fe: "", cu: "", mn: "", b: "", ph: "", ec: "", oc: "" });
  const [soilMessage, setSoilMessage] = useState("");

  useEffect(() => {
    fetch("/api/datasets/status", { cache: "no-store" }).then((r) => r.json()).then(setStatus).catch(() => setStatus(null));
  }, []);

  async function sendMessage() {
    const clean = message.trim();
    if (!clean || busy) return;
    setChat((items) => [...items, { role: "user", content: clean }]);
    setMessage("");
    setBusy(true);
    try {
      const response = await fetch("/api/advisory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean, profile, soilReport: soil }),
      });
      const payload = await response.json();
      setChat((items) => [...items, { role: "assistant", content: payload.answer ?? payload.message ?? payload.error ?? "The advisory service could not complete this request." }]);
    } catch {
      setChat((items) => [...items, { role: "assistant", content: "The advisory service is unavailable. Please check the backend configuration." }]);
    } finally { setBusy(false); }
  }

  function saveSoil() {
    // Soil values stay in this browser session and are sent only with the user's chat question.
    setSoilMessage("Your soil values are ready to use in this browser session. They have not been saved to a database.");
  }

  function updateProfile(key: keyof typeof profile, value: string) {
    setProfile((current) => ({ ...current, [key]: value }));
  }

  const activeSection = sections.find((s) => s.id === tab)!;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark">KS</div><div><strong>KisanSaathi</strong><span>FARMER ADVISORY</span></div></div>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="nav-list">
          {sections.map((item) => <button key={item.id} className={`nav-item ${tab === item.id ? "active" : ""}`} onClick={() => setTab(item.id)}><span className="nav-icon">{item.icon}</span><span><b>{item.title}</b><small>{item.subtitle}</small></span></button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="data-status"><span className="status-dot" /><div><b>AI advisory mode</b><small>No government API required</small></div></div>
          <p>General farming guidance personalized with the farm details you enter.</p>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar"><div className="breadcrumb">Workspace <span>/</span> {activeSection.title}</div><div className="topbar-right"><span className="top-pill"><i /> {status?.openAiConfigured ? "AI assistant connected" : "Built-in guidance ready"}</span><div className="avatar">F</div></div></header>

        <div className="content-wrap">
          <div className="welcome-row"><div><div className="eyebrow">FARM INTELLIGENCE · INDIA</div><h1>{tab === "overview" ? "Good farming starts with better information." : activeSection.title}</h1><p>{tab === "overview" ? "Get practical farming guidance based on your crop, soil, season and farm conditions." : activeSection.subtitle}</p></div><div className="season-chip"><span>✦</span><div><b>Advisory mode</b><small>General AI knowledge</small></div></div></div>

          {tab === "overview" && <>
            <div className="hero-card"><div className="hero-copy"><div className="hero-tag">PERSONALIZED FARM ADVISORY</div><h2>One connected view<br/>for your farm.</h2><p>Start with your location and farm details. KisanSaathi will combine only connected, verified information and clearly flag anything unavailable.</p><button className="primary-button" onClick={() => document.getElementById("farmer-profile")?.scrollIntoView({ behavior: "smooth" })}>Add farm details <span>→</span></button></div><div className="hero-art"><div className="sun"/><div className="hill hill-one"/><div className="hill hill-two"/><div className="field field-one"/><div className="field field-two"/><div className="plant plant-one">♧</div><div className="plant plant-two">♧</div><div className="plant plant-three">♧</div><div className="farm-figure">◉</div></div></div>

            <div className="metric-grid"><div className="metric-card"><span className="metric-icon green">✦</span><div><strong>{status?.openAiConfigured ? "Ready" : "Setup"}</strong><small>AI assistant connection</small></div></div><div className="metric-card"><span className="metric-icon blue">✓</span><div><strong>Not needed</strong><small>Government API access</small></div></div><div className="metric-card"><span className="metric-icon amber">↗</span><div><strong>Guidance only</strong><small>No live weather or prices</small></div></div></div>

            <div className="section-heading" id="farmer-profile"><div><h2>Your farm profile</h2><p>These details help personalize the AI guidance. No phone number or identity document is requested.</p></div><span className="quiet-tag">STEP 01 · FARM DETAILS</span></div>
            <div className="profile-card"><div className="profile-grid">
              <label>State<input value={profile.state} onChange={(e) => updateProfile("state", e.target.value)} placeholder="e.g. Punjab" /></label>
              <label>District<input value={profile.district} onChange={(e) => updateProfile("district", e.target.value)} placeholder="e.g. Ludhiana" /></label>
              <label>Land size<input value={profile.land} onChange={(e) => updateProfile("land", e.target.value)} placeholder="e.g. 2.5 acres" /></label>
              <label>Soil type<input value={profile.soil} onChange={(e) => updateProfile("soil", e.target.value)} placeholder="e.g. loamy / unsure" /></label>
              <label>Irrigation<select value={profile.irrigation} onChange={(e) => updateProfile("irrigation", e.target.value)}><option value="">Select availability</option><option>Rainfed</option><option>Canal</option><option>Borewell / tubewell</option><option>Mixed sources</option><option>Other</option></select></label>
              <label>Growing season<select value={profile.season} onChange={(e) => updateProfile("season", e.target.value)}><option value="">Select season</option><option>Kharif</option><option>Rabi</option><option>Zaid</option><option>Not sure</option></select></label>
              <label className="wide-field">Crop category or crop being considered<input value={profile.crop} onChange={(e) => updateProfile("crop", e.target.value)} placeholder="e.g. cereals, pulses, or a specific crop" /></label>
            </div><div className="profile-foot"><span>Profile stays in this browser session unless a connected database is configured.</span><button className="secondary-button" onClick={() => setTab("soil")}>Add soil test →</button></div></div>

            <div className="section-heading"><div><h2>Advisory modules</h2><p>Ask the AI assistant for general guidance in each area.</p></div><span className="quiet-tag">STEP 02 · INSIGHTS</span></div>
            <div className="module-grid">
              <ModuleCard icon="♧" tone="green" title="Crop guidance" text="General crop selection, sowing, irrigation and cultivation information." status="AI-assisted guidance" onClick={() => setTab("crops")} />
              <ModuleCard icon="▣" tone="gold" title="Government schemes" text="Understand common farmer schemes and the kinds of eligibility conditions they use." status="Verify current rules separately" onClick={() => setTab("schemes")} />
              <ModuleCard icon="☼" tone="blue" title="Weather planning" text="Seasonal preparedness, irrigation planning and weather-risk questions." status="No live forecast" onClick={() => setTab("weather")} />
              <ModuleCard icon="₹" tone="purple" title="Mandi guidance" text="Understand market rates, quality factors and how to compare quotes." status="No live prices" onClick={() => setTab("mandi")} />
            </div>
          </>}

          {tab === "crops" && <div className="panel-card"><div className="panel-intro"><span className="large-icon green">♧</span><div><h2>Crop guidance</h2><p>Get general guidance based on your crop, location, season, soil type and irrigation availability.</p></div></div><div className="notice notice-amber"><b>AI guidance, not a guaranteed crop recommendation</b><p>KisanSaathi can explain crop seasons, common cultivation practices, irrigation considerations and factors to compare before choosing a crop. Results are based on general AI knowledge, not a live district dataset. Local climate, seed variety and farm conditions can change what is suitable.</p></div><button className="secondary-button" onClick={() => setMessage("Based on my farm profile, explain which crops I could consider for my season, soil type and irrigation conditions. State your assumptions and what I should verify locally.")}>Prepare a crop question →</button></div>}

          {tab === "schemes" && <div className="panel-card"><div className="panel-intro"><span className="large-icon gold">▣</span><div><h2>Government schemes</h2><p>Understand the purpose and common requirements of agricultural schemes.</p></div></div><div className="notice notice-amber"><b>General explanations only</b><p>The assistant can explain schemes such as PM-KISAN and crop insurance in general terms. It cannot check your live application, confirm eligibility, or guarantee current benefits, dates or document requirements. Verify the latest rules with the relevant official portal or local agriculture office before applying.</p></div><button className="secondary-button" onClick={() => setMessage("Explain the main farmer support schemes that may be relevant to my state and farm profile. Clearly mark anything that needs current official verification.")}>Ask about farmer schemes →</button></div>}

          {tab === "weather" && <div className="panel-card"><div className="panel-intro"><span className="large-icon blue">☼</span><div><h2>Weather planning</h2><p>Use seasonal knowledge to think through irrigation, field work and weather-related risks.</p></div></div><div className="notice notice-amber"><b>No live weather forecast is connected</b><p>KisanSaathi cannot see current conditions, rainfall alerts or the next five days of weather. It can explain seasonal patterns and general preparedness, but check a current local forecast before irrigation, spraying, harvesting or other weather-dependent work.</p></div><button className="secondary-button" onClick={() => setMessage("Give me general weather-preparedness and irrigation-planning guidance for my crop and current growing season. Please do not invent a live forecast.")}>Ask about weather planning →</button></div>}

          {tab === "mandi" && <div className="panel-card"><div className="panel-intro"><span className="large-icon purple">₹</span><div><h2>Mandi guidance</h2><p>Understand the factors that affect crop prices and learn how to compare market quotations.</p></div></div><div className="notice notice-amber"><b>No live mandi prices are connected</b><p>The assistant will not invent today's minimum, modal or maximum price. It can explain how quality, arrivals, demand, transport and market selection affect prices. Enter a current quote from a market source in your question to get help comparing it.</p></div><button className="secondary-button" onClick={() => setMessage("Explain how I should compare mandi price quotations for my crop, including quality, transport, market fees and net amount received. Do not invent today's prices.")}>Ask about mandi prices →</button></div>}

          {tab === "soil" && <div className="panel-card"><div className="panel-intro"><span className="large-icon green">♢</span><div><h2>Soil Health Card details</h2><p>Enter soil-test values you already have. Leave fields blank if you do not know them.</p></div></div><div className="soil-grid">{[["state","State"],["district","District"],["village","Village"],["report_date","Report date"],["sample_reference","Sample / report reference"],["ph","pH"],["ec","Electrical conductivity (EC)"],["oc","Organic carbon (OC)"],["n","Nitrogen (N)"],["p","Phosphorus (P)"],["k","Potassium (K)"],["s","Sulphur (S)"],["zn","Zinc (Zn)"],["fe","Iron (Fe)"],["cu","Copper (Cu)"],["mn","Manganese (Mn)"],["b","Boron (B)"]] .map(([key, label]) => <label key={key}>{label}<input value={soil[key] ?? ""} onChange={(e) => setSoil((v) => ({ ...v, [key]: e.target.value }))} placeholder={key === "report_date" ? "YYYY-MM-DD" : "Enter report value"} /></label>)}</div><div className="profile-foot"><span>These are farmer-provided values, not records pulled from the government portal. They stay in this browser session and are sent with your chatbot question; they are not saved to a server.</span><button className="primary-button" onClick={saveSoil}>Use these values in the chatbot</button></div>{soilMessage && <div className="inline-message">{soilMessage}</div>}</div>}

          <div className="bottom-grid">
            <section className="chat-card"><div className="chat-head"><div><div className="eyebrow">YOUR FARMING ASSISTANT</div><h2>Ask KisanSaathi</h2></div><span className="online-indicator"><i/> General AI guidance</span></div><div className="chat-messages">{chat.map((item, i) => <div key={i} className={`chat-message ${item.role}`}><div className="message-avatar">{item.role === "assistant" ? "KS" : "F"}</div><div className="message-bubble">{item.content}</div></div>)}{busy && <div className="typing">Thinking…</div>}</div><div className="chat-compose"><input value={message} onChange={(e) => setMessage(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void sendMessage(); }} placeholder="Ask about crops, soil, irrigation, schemes or markets…"/><button onClick={() => void sendMessage()} disabled={busy || !message.trim()}>↑</button></div><div className="chat-foot">Answers use general AI knowledge and the farm details you provide. No live government data, weather forecasts or mandi prices are queried. Your farm and soil details are sent to the configured AI provider with your question.</div></section>
            <section className="sources-card"><div className="section-heading compact"><div><h2>About this assistant</h2><p>What KisanSaathi can and cannot do</p></div><span className="quiet-tag">{status?.openAiConfigured ? "AI CONNECTED" : "BUILT-IN READY"}</span></div><div className="source-item"><div className="source-symbol">✦</div><div className="source-meta"><b>{status?.openAiConfigured ? "AI agricultural assistant" : "Built-in farming guidance"}</b><small>{status?.openAiConfigured ? "Generative AI personalized using your farm profile and soil values." : "Works without an API key; covers common farming topics with prepared guidance."}</small></div></div><div className="source-item"><div className="source-symbol">☼</div><div className="source-meta"><b>Weather guidance</b><small>Seasonal advice only; no live forecast.</small></div></div><div className="source-item"><div className="source-symbol">₹</div><div className="source-meta"><b>Market guidance</b><small>Price explanations only; no live mandi rates.</small></div></div><button className="text-button" onClick={() => fetch("/api/datasets/status", { cache: "no-store" }).then((r) => r.json()).then(setStatus)}>Refresh assistant status ↻</button></section>
          </div>
          <footer className="footer-note">KisanSaathi · General AI guidance only · Verify time-sensitive farming decisions with current local information and qualified agricultural experts.</footer>
        </div>
      </section>
    </main>
  );
}

function ModuleCard({ icon, tone, title, text, status, onClick }: { icon: string; tone: string; title: string; text: string; status: string; onClick: () => void }) {
  return <button className="module-card" onClick={onClick}><div className={`module-icon ${tone}`}>{icon}</div><div className="module-text"><b>{title}</b><p>{text}</p></div><div className="module-status"><span/> {status}</div><span className="module-arrow">↗</span></button>;
}
