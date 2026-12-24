"use client";

import { useEffect, useMemo, useState } from "react";

type Tab = "overview" | "crops" | "schemes" | "weather" | "mandi" | "soil";
type Source = { slug: string; title: string; provider: string; status: string; databaseStatus: string; note: string; sourceUrl: string; updatedOn?: string | null };

type DatasetStatus = {
  database: string;
  dataGovApiKeyConfigured: boolean;
  imdEndpointConfigured: boolean;
  openAiConfigured: boolean;
  datasets: Source[];
};

const sections: { id: Tab; icon: string; title: string; subtitle: string }[] = [
  { id: "overview", icon: "⌂", title: "Overview", subtitle: "Your farm at a glance" },
  { id: "crops", icon: "♧", title: "Crop guidance", subtitle: "Historical performance & fit" },
  { id: "schemes", icon: "▣", title: "Government schemes", subtitle: "Benefits & eligibility" },
  { id: "weather", icon: "☼", title: "Weather", subtitle: "IMD forecasts & alerts" },
  { id: "mandi", icon: "₹", title: "Mandi prices", subtitle: "Daily market information" },
  { id: "soil", icon: "♢", title: "Soil health", subtitle: "Your Soil Health Card" },
];



export default function Home() {
  const [tab, setTab] = useState<Tab>("overview");
  const [status, setStatus] = useState<DatasetStatus | null>(null);
  const [profile, setProfile] = useState({ state: "", district: "", land: "", soil: "", irrigation: "", season: "", crop: "" });
  const [message, setMessage] = useState("");
  const [chat, setChat] = useState<{ role: "assistant" | "user"; content: string }[]>([
    { role: "assistant", content: "Namaste! I’m KisanSaathi. I’ll use verified government records and your Soil Health Card details. Some data connections are still pending, so I’ll clearly tell you when information is not yet available." },
  ]);
  const [busy, setBusy] = useState(false);
  const [weather, setWeather] = useState<{ connected?: boolean; status?: string; message?: string; data?: unknown } | null>(null);
  const [weatherBusy, setWeatherBusy] = useState(false);
  const [soil, setSoil] = useState<Record<string, string>>({ state: "", district: "", village: "", report_date: "", sample_reference: "", n: "", p: "", k: "", s: "", zn: "", fe: "", cu: "", mn: "", b: "", ph: "", ec: "", oc: "" });
  const [soilMessage, setSoilMessage] = useState("");

  useEffect(() => {
    fetch("/api/datasets/status", { cache: "no-store" }).then((r) => r.json()).then(setStatus).catch(() => setStatus(null));
  }, []);

  const counts = useMemo(() => {
    const all = status?.datasets ?? [];
    return {
      sources: all.length,
      verified: all.filter((s) => s.databaseStatus === "verified").length,
      staged: all.filter((s) => s.slug === "uploaded-historical-crops-zip").length,
    };
  }, [status]);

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

  async function loadWeather() {
    setWeatherBusy(true);
    try {
      if (!profile.state.trim() || !profile.district.trim()) {
        setWeather({ connected: false, status: "location_required", message: "Enter your state and district in Your farm profile before requesting a district weather forecast." });
        return;
      }
      const params = new URLSearchParams({ state: profile.state.trim(), district: profile.district.trim() });
      const response = await fetch(`/api/weather?${params.toString()}`, { cache: "no-store" });
      setWeather(await response.json());
    } catch {
      setWeather({ connected: false, message: "Could not contact the weather backend." });
    } finally { setWeatherBusy(false); }
  }

  function saveSoil() {
    // Keep report values in this browser session only until farmer authentication
    // and per-farmer database permissions are configured.
    setSoilMessage("Your soil values are ready to use in the chatbot during this browser session. They have not been uploaded or saved to a server.");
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
          <div className="data-status"><span className="status-dot" /><div><b>Data integrity mode</b><small>No synthetic datasets</small></div></div>
          <p>Built around official sources and farmer-provided soil reports.</p>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar"><div className="breadcrumb">Workspace <span>/</span> {activeSection.title}</div><div className="topbar-right"><span className="top-pill"><i /> Source connections in progress</span><div className="avatar">F</div></div></header>

        <div className="content-wrap">
          <div className="welcome-row"><div><div className="eyebrow">FARM INTELLIGENCE · INDIA</div><h1>{tab === "overview" ? "Good farming starts with better information." : activeSection.title}</h1><p>{tab === "overview" ? "Bring soil health, crop history, schemes, weather and market information into one place." : activeSection.subtitle}</p></div><div className="season-chip"><span>◷</span><div><b>Data checked</b><small>{status ? new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Loading source status"}</small></div></div></div>

          {tab === "overview" && <>
            <div className="hero-card"><div className="hero-copy"><div className="hero-tag">PERSONALIZED FARM ADVISORY</div><h2>One connected view<br/>for your farm.</h2><p>Start with your location and farm details. KisanSaathi will combine only connected, verified information and clearly flag anything unavailable.</p><button className="primary-button" onClick={() => document.getElementById("farmer-profile")?.scrollIntoView({ behavior: "smooth" })}>Add farm details <span>→</span></button></div><div className="hero-art"><div className="sun"/><div className="hill hill-one"/><div className="hill hill-two"/><div className="field field-one"/><div className="field field-two"/><div className="plant plant-one">♧</div><div className="plant plant-two">♧</div><div className="plant plant-three">♧</div><div className="farm-figure">◉</div></div></div>

            <div className="metric-grid"><div className="metric-card"><span className="metric-icon green">▦</span><div><strong>{counts.sources}</strong><small>Sources identified</small></div></div><div className="metric-card"><span className="metric-icon blue">✓</span><div><strong>{counts.verified}</strong><small>Datasets verified in database</small></div></div><div className="metric-card"><span className="metric-icon amber">⇧</span><div><strong>{counts.staged}</strong><small>User files staged for review</small></div></div></div>

            <div className="section-heading" id="farmer-profile"><div><h2>Your farm profile</h2><p>These details help filter the official information. No phone number or personal ID is requested.</p></div><span className="quiet-tag">STEP 01 · FARM DETAILS</span></div>
            <div className="profile-card"><div className="profile-grid">
              <label>State<input value={profile.state} onChange={(e) => updateProfile("state", e.target.value)} placeholder="e.g. Punjab" /></label>
              <label>District<input value={profile.district} onChange={(e) => updateProfile("district", e.target.value)} placeholder="e.g. Ludhiana" /></label>
              <label>Land size<input value={profile.land} onChange={(e) => updateProfile("land", e.target.value)} placeholder="e.g. 2.5 acres" /></label>
              <label>Soil type<input value={profile.soil} onChange={(e) => updateProfile("soil", e.target.value)} placeholder="e.g. loamy / unsure" /></label>
              <label>Irrigation<select value={profile.irrigation} onChange={(e) => updateProfile("irrigation", e.target.value)}><option value="">Select availability</option><option>Rainfed</option><option>Canal</option><option>Borewell / tubewell</option><option>Mixed sources</option><option>Other</option></select></label>
              <label>Growing season<select value={profile.season} onChange={(e) => updateProfile("season", e.target.value)}><option value="">Select season</option><option>Kharif</option><option>Rabi</option><option>Zaid</option><option>Not sure</option></select></label>
              <label className="wide-field">Crop category or crop being considered<input value={profile.crop} onChange={(e) => updateProfile("crop", e.target.value)} placeholder="e.g. cereals, pulses, or a specific crop" /></label>
            </div><div className="profile-foot"><span>Profile stays in this browser session unless a connected database is configured.</span><button className="secondary-button" onClick={() => setTab("soil")}>Add soil test →</button></div></div>

            <div className="section-heading"><div><h2>Advisory modules</h2><p>Each module shows its actual connection status.</p></div><span className="quiet-tag">STEP 02 · INSIGHTS</span></div>
            <div className="module-grid">
              <ModuleCard icon="♧" tone="green" title="Crop guidance" text="District crop history, growing season and soil-test information." status="Waiting for verified crop records" onClick={() => setTab("crops")} />
              <ModuleCard icon="▣" tone="gold" title="Government schemes" text="Scheme information, eligibility notes and official application links." status="Guidelines need final source ingestion" onClick={() => setTab("schemes")} />
              <ModuleCard icon="☼" tone="blue" title="Weather & alerts" text="IMD observations, short-range forecasts and agromet advisories." status="IMD account / API access pending" onClick={() => setTab("weather")} />
              <ModuleCard icon="₹" tone="purple" title="Mandi prices" text="Daily minimum, maximum and modal prices by market and commodity." status="Official API not provisioned yet" onClick={() => setTab("mandi")} />
            </div>
          </>}

          {tab === "crops" && <div className="panel-card"><div className="panel-intro"><span className="large-icon green">♧</span><div><h2>Crop guidance</h2><p>Crop selection requires more than historic yield. It needs local crop performance, soil-test measurements, crop calendars and climate conditions.</p></div></div><div className="notice notice-amber"><b>Not ready for crop ranking</b><p>The official district-wise crop-production resource has been identified, but the full file has not yet been extracted. The uploaded ZIP is staged separately because its publisher and origin are unknown. No crop scores are being invented.</p></div><div className="source-line"><b>Primary source</b><a href="https://data.gov.in/resource/district-wise-season-wise-crop-production-statistics-1997" target="_blank" rel="noreferrer">District-wise, season-wise crop production statistics ↗</a></div><div className="source-line"><b>Crop weather reference</b><a href="https://mausam.imd.gov.in/" target="_blank" rel="noreferrer">India Meteorological Department ↗</a></div><button className="secondary-button" onClick={() => setTab("soil")}>Enter your soil test →</button></div>}

          {tab === "schemes" && <div className="panel-card"><div className="panel-intro"><span className="large-icon gold">▣</span><div><h2>Government schemes</h2><p>Scheme records and beneficiary statistics are kept separate from eligibility rules.</p></div></div><div className="scheme-row"><div><b>PM-KISAN</b><p>Official scheme information and operational guidelines.</p><a href="https://pmkisan.gov.in/homenew.aspx" target="_blank" rel="noreferrer">Official PM-KISAN portal ↗</a></div><span className="status-tag">Guidelines available</span></div><div className="scheme-row"><div><b>Pradhan Mantri Fasal Bima Yojana</b><p>Crop insurance coverage, claim information and official application services.</p><a href="https://pmfby.gov.in/" target="_blank" rel="noreferrer">Official PMFBY portal ↗</a></div><span className="status-tag">Guidelines available</span></div><div className="notice notice-amber"><b>Eligibility is not being auto-approved</b><p>The Data.gov.in PM-KISAN dataset identified in the audit contains village/gender beneficiary counts. Counts do not establish an individual farmer's eligibility. Final eligibility must be checked against current official guidelines and state records.</p></div><a className="text-link" href="https://data.gov.in/keywords/pmfby" target="_blank" rel="noreferrer">View PMFBY datasets on Data.gov.in ↗</a></div>}

          {tab === "weather" && <div className="panel-card"><div className="panel-intro"><span className="large-icon blue">☼</span><div><h2>Weather from IMD</h2><p>Only official IMD data will be displayed. Historical rainfall is not described as a forecast.</p></div></div><div className="notice notice-amber"><b>Connection pending</b><p>IMD documents 7-day city forecasts, 5-day district rainfall forecasts, current weather, warnings and agromet advisories. Register with the official IMD API portal and confirm the selected endpoint's access method. No blanket IP-whitelist requirement is assumed.</p></div><button className="primary-button" onClick={loadWeather} disabled={weatherBusy}>{weatherBusy ? "Checking IMD connection…" : "Check configured IMD endpoint"}</button>{weather && <pre className="data-output">{JSON.stringify(weather, null, 2)}</pre>}<div className="source-line"><b>Source</b><a href="https://api.imd.gov.in/public/" target="_blank" rel="noreferrer">IMD API Management Portal ↗</a><br/><a href="https://api.imd.gov.in/public/api_reference.html" target="_blank" rel="noreferrer">IMD API reference ↗</a></div></div>}

          {tab === "mandi" && <div className="panel-card"><div className="panel-intro"><span className="large-icon purple">₹</span><div><h2>Daily mandi prices</h2><p>Minimum, maximum and modal wholesale prices must come from the official market dataset.</p></div></div><div className="notice notice-amber"><b>API not currently provisioned for the primary resource</b><p>The official Data.gov.in API details page for the daily mandi resource states that its API does not exist yet and offers a request-API action. The resource may still be downloadable as a CSV; the direct official download URL has not been recovered in this session.</p></div><div className="source-line"><b>Primary resource</b><a href="https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi" target="_blank" rel="noreferrer">Current daily mandi prices ↗</a></div><div className="source-line"><b>API request page</b><a href="https://data.gov.in/apis/9ef84268-d588-465a-a308-a864a43d0070" target="_blank" rel="noreferrer">Official API details / request API ↗</a></div><div className="source-line"><b>Variety-wise resource</b><a href="https://data.gov.in/resource/variety-wise-daily-market-prices-data-commodity" target="_blank" rel="noreferrer">Variety-wise daily market prices ↗</a></div></div>}

          {tab === "soil" && <div className="panel-card"><div className="panel-intro"><span className="large-icon green">♢</span><div><h2>Soil Health Card details</h2><p>Enter the values from your official soil-test report. Leave fields blank if they are not printed on your card.</p></div></div><div className="soil-grid">{[["state","State"],["district","District"],["village","Village"],["report_date","Report date"],["sample_reference","Sample / report reference"],["ph","pH"],["ec","Electrical conductivity (EC)"],["oc","Organic carbon (OC)"],["n","Nitrogen (N)"],["p","Phosphorus (P)"],["k","Potassium (K)"],["s","Sulphur (S)"],["zn","Zinc (Zn)"],["fe","Iron (Fe)"],["cu","Copper (Cu)"],["mn","Manganese (Mn)"],["b","Boron (B)"]] .map(([key, label]) => <label key={key}>{label}<input value={soil[key] ?? ""} onChange={(e) => setSoil((v) => ({ ...v, [key]: e.target.value }))} placeholder={key === "report_date" ? "YYYY-MM-DD" : "Enter report value"} /></label>)}</div><div className="profile-foot"><span>These are farmer-provided values, not records pulled from the government portal. They stay in this browser session and are sent with your chatbot question; they are not saved to a server.</span><button className="primary-button" onClick={saveSoil}>Use these values in the chatbot</button></div>{soilMessage && <div className="inline-message">{soilMessage}</div>}<div className="source-line"><b>Official reference</b><a href="https://soilhealth.dac.gov.in/home" target="_blank" rel="noreferrer">Soil Health Card portal ↗</a></div></div>}

          <div className="bottom-grid">
            <section className="chat-card"><div className="chat-head"><div><div className="eyebrow">YOUR FARMING ASSISTANT</div><h2>Ask KisanSaathi</h2></div><span className="online-indicator"><i/> Grounded mode</span></div><div className="chat-messages">{chat.map((item, i) => <div key={i} className={`chat-message ${item.role}`}><div className="message-avatar">{item.role === "assistant" ? "KS" : "F"}</div><div className="message-bubble">{item.content}</div></div>)}{busy && <div className="typing">Checking connected sources…</div>}</div><div className="chat-compose"><input value={message} onChange={(e) => setMessage(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void sendMessage(); }} placeholder="Ask about crops, soil, schemes or markets…"/><button onClick={() => void sendMessage()} disabled={busy || !message.trim()}>↑</button></div><div className="chat-foot">Responses will use verified, location-filtered records only. Farm and soil details typed here are sent to the configured AI provider when its service is enabled. Missing information will be called out.</div></section>
            <section className="sources-card"><div className="section-heading compact"><div><h2>Source connections</h2><p>Live status from the backend</p></div><span className="quiet-tag">{status ? "UPDATED" : "LOADING"}</span></div>{(status?.datasets ?? []).slice(0, 6).map((source) => <div className="source-item" key={source.slug}><div className="source-symbol">{source.slug.includes("weather") || source.slug.includes("rainfall") ? "☼" : source.slug.includes("mandi") ? "₹" : source.slug.includes("soil") ? "♢" : "▦"}</div><div className="source-meta"><b>{source.title}</b><small>{source.provider}</small></div><span className={`source-state ${source.databaseStatus === "verified" ? "verified" : "pending"}`}>{source.databaseStatus === "verified" ? "Verified" : "Pending"}</span></div>)}{!status && <p className="muted">Loading source status…</p>}<button className="text-button" onClick={() => fetch("/api/datasets/status", { cache: "no-store" }).then((r) => r.json()).then(setStatus)}>Refresh connection status ↻</button></section>
          </div>
          <footer className="footer-note">KisanSaathi · Source dates are shown separately from extraction dates · Not a substitute for official agricultural officers or current government instructions.</footer>
        </div>
      </section>
    </main>
  );
}

function ModuleCard({ icon, tone, title, text, status, onClick }: { icon: string; tone: string; title: string; text: string; status: string; onClick: () => void }) {
  return <button className="module-card" onClick={onClick}><div className={`module-icon ${tone}`}>{icon}</div><div className="module-text"><b>{title}</b><p>{text}</p></div><div className="module-status"><span/> {status}</div><span className="module-arrow">↗</span></button>;
}
