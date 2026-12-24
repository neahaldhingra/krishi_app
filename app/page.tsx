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
              <ModuleCard icon="♧" tone="green" title="Crop guidance" text="DES district crop reports, ICAR district plans and farmer soil-test information." status="Official sources found; extraction pending" onClick={() => setTab("crops")} />
              <ModuleCard icon="▣" tone="gold" title="Government schemes" text="Scheme information, eligibility notes and official application links." status="Guidelines need final source ingestion" onClick={() => setTab("schemes")} />
              <ModuleCard icon="☼" tone="blue" title="Weather & alerts" text="IMD district rainfall forecasts and agromet advisories." status="Official 5-day endpoint ready to test" onClick={() => setTab("weather")} />
              <ModuleCard icon="₹" tone="purple" title="Mandi prices" text="e-NAM trade dashboard plus DES historical wholesale-price series." status="Official dashboards/reports found; extraction pending" onClick={() => setTab("mandi")} />
            </div>
          </>}

          {tab === "crops" && <div className="panel-card"><div className="panel-intro"><span className="large-icon green">♧</span><div><h2>Crop guidance</h2><p>Crop selection needs local crop performance, a genuine soil test, crop calendars and climate conditions.</p></div></div><div className="notice notice-amber"><b>Not ready for automated crop ranking</b><p>The Directorate of Economics and Statistics provides a public APY report interface with state, district, crop, season, year-range and report-format filters. Its complete export still needs to be generated and validated. The uploaded ZIP remains source-unverified and is not used to score crops.</p></div><div className="source-line"><b>Official district crop report</b><a href="https://data.desagri.gov.in/website/apy-query-report-web" target="_blank" rel="noreferrer">DES Area, Production and Yield query report ↗</a></div><div className="source-line"><b>District agriculture profiles and contingency plans</b><a href="https://icar-crida.res.in/ccp.html" target="_blank" rel="noreferrer">ICAR-CRIDA Crop Contingency Plans ↗</a><p>These official district plans provide major-soil, crop, sowing-window and weather-contingency context. Check each plan's date; they are not a universal crop-suitability scorecard.</p></div><div className="source-line"><b>Official crop statistics publication</b><a href="https://desagri.gov.in/document-report-category/agriculture-statistics-at-a-glance/" target="_blank" rel="noreferrer">Agricultural Statistics at a Glance 2024 ↗</a></div><div className="source-line"><b>Crop-weather reference</b><a href="https://mausam.imd.gov.in/responsive/agromet_adv_ser_district_past_en.php" target="_blank" rel="noreferrer">IMD District Agromet Advisories ↗</a></div><button className="secondary-button" onClick={() => setTab("soil")}>Enter your soil test →</button></div>}

          {tab === "schemes" && <div className="panel-card"><div className="panel-intro"><span className="large-icon gold">▣</span><div><h2>Government schemes</h2><p>Scheme records and beneficiary statistics are kept separate from eligibility rules.</p></div></div><div className="scheme-row"><div><b>PM-KISAN</b><p>Official portal plus operational guidelines revised 29 March 2020. Check later amendments and the live portal before treating any rule as current.</p><a href="https://pmkisan.gov.in/" target="_blank" rel="noreferrer">Official PM-KISAN portal ↗</a><br/><a href="https://pmkisan.gov.in/Documents/RevisedPM-KISANOperationalGuidelines%28English%29.pdf" target="_blank" rel="noreferrer">Operational Guidelines (2020 revision) ↗</a></div><span className="status-tag">Revision needs review</span></div><div className="scheme-row"><div><b>Pradhan Mantri Fasal Bima Yojana</b><p>Use the latest 2023 operational guidelines and the relevant state/season notification from the official portal. Older guideline PDFs may be superseded.</p><a href="https://pmfby.gov.in/" target="_blank" rel="noreferrer">Official PMFBY portal ↗</a><br/><a href="https://pmfby.gov.in/downloads" target="_blank" rel="noreferrer">PMFBY downloads and guidelines ↗</a></div><span className="status-tag">State/season check required</span></div><div className="notice notice-amber"><b>Eligibility is not being auto-approved</b><p>The Data.gov.in PM-KISAN dataset identified in the audit contains village/gender beneficiary counts. Counts do not establish an individual farmer's eligibility. Final eligibility must be checked against current official guidelines and state records.</p></div><a className="text-link" href="https://data.gov.in/keywords/pmfby" target="_blank" rel="noreferrer">View PMFBY datasets on Data.gov.in ↗</a></div>}

          {tab === "weather" && <div className="panel-card"><div className="panel-intro"><span className="large-icon blue">☼</span><div><h2>Weather from IMD</h2><p>Only official IMD responses are displayed. Historical rainfall is never labelled as a forecast.</p></div></div><div className="notice notice-amber"><b>Official endpoint ready for a live access test</b><p>KisanSaathi now tests IMD's documented five-day State/District Rainfall Forecast endpoint by default. If IMD requires authorization or refuses the request, the app will show that exact access failure and will not substitute another weather provider.</p></div><button className="primary-button" onClick={loadWeather} disabled={weatherBusy}>{weatherBusy ? "Checking IMD connection…" : "Test IMD 5-day district forecast"}</button>{weather && <pre className="data-output">{JSON.stringify(weather, null, 2)}</pre>}<div className="source-line"><b>Forecast API</b><a href="https://api.imd.gov.in/api/v1/state_district_rainfall_forecast" target="_blank" rel="noreferrer">IMD 5-day district rainfall endpoint ↗</a></div><div className="source-line"><b>API documentation</b><a href="https://api.imd.gov.in/public/api_reference.html" target="_blank" rel="noreferrer">IMD API reference ↗</a></div><div className="source-line"><b>Agricultural guidance</b><a href="https://mausam.imd.gov.in/responsive/agromet_adv_ser_district_past_en.php" target="_blank" rel="noreferrer">IMD district Agromet advisories ↗</a></div></div>}

          {tab === "mandi" && <div className="panel-card"><div className="panel-intro"><span className="large-icon purple">₹</span><div><h2>Mandi and wholesale prices</h2><p>Daily market quotations and historical wholesale-price series are kept clearly separate.</p></div></div><div className="notice notice-amber"><b>Historical official price series identified; daily feed still pending</b><p>The DES publication “Agricultural Prices in India 2025” was released on 25 June 2026. It contains all-India annual/monthly average wholesale prices and state/market-centre price tables for selected commodities for 2024 and 2025. These are historical/periodic prices, not today's live mandi quotes. The PDF still needs local extraction and validation before records can be imported.</p></div><div className="source-line"><b>Official historical price publication</b><a href="https://www.desagri.gov.in/wp-content/uploads/2026/07/Agricultural-Prices-in-India-2025-PDF.pdf" target="_blank" rel="noreferrer">Agricultural Prices in India 2025 (PDF) ↗</a></div><div className="source-line"><b>Official market trade dashboard</b><a href="https://enam.gov.in/dashboard/trade-data" target="_blank" rel="noreferrer">e-NAM Mandis Trade Details ↗</a><p>The public dashboard lists State, APMC, Commodity, date range, minimum/modal/maximum price, arrivals and traded quantity. A machine-readable export/API has not yet been verified.</p></div><div className="source-line"><b>Publication index</b><a href="https://desagri.gov.in/document-report-category/agricultural-prices-in-india/" target="_blank" rel="noreferrer">DES Agricultural Prices in India ↗</a></div><div className="notice notice-amber"><b>Daily mandi quotation source remains pending</b><p>The Data.gov.in daily mandi resource's API is not provisioned in the inspected API details page. We will ingest its CSV only if the official download is accessible; no synthetic or third-party prices will be shown.</p></div><div className="source-line"><b>Daily mandi resource</b><a href="https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi" target="_blank" rel="noreferrer">Current daily mandi prices ↗</a></div></div>}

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
