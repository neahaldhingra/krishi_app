# Kisan Saathi — Farmer Advisory Chatbot

A new Next.js starter for a farmer-facing advisory chatbot. The interface is built around farmer profile capture, soil-test inputs, crop guidance, government scheme awareness, weather, mandi prices, and a single conversational advisory panel.

**Important data integrity rule:** this project does not ship with fabricated crop, scheme, weather, or mandi records. Government datasets that are not yet accessible are labelled as pending. The uploaded historical CSV is retained in `data/staging/` but is marked `provenance_unverified`; it is not treated as official government data or a live forecast.

## Current implementation status

- Frontend: initial responsive UI implemented.
- Backend: API route scaffolding implemented for source status, dataset access, farmer-submitted soil values, weather provider connection, and the AI advisory.
- Database: SQL migration supplied; not applied because no Supabase project/credentials have been provided.
- Official data: source manifest supplied; no external government records are represented as successfully downloaded or integrated.
- Deployment: not deployed. No Vercel project has been created or authorized.

## Start locally

Requirements: Node.js 20.9+ and npm.

PowerShell (Windows):

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
```

macOS/Linux:

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000. The UI can be explored without credentials; data-dependent operations display setup/access messages until real services are configured.

## Official public-source route (without a Data.gov.in API key)

A Data.gov.in API key is not required for the following official-source discovery path. The source manifest tracks these separately; the records remain pending until their actual files/responses are extracted and validated.

### Crop-production history

- Primary alternative: DES Area, Production and Yield district query report: https://data.desagri.gov.in/website/apy-query-report-web
- The public report interface exposes state, district, crop, season, year range and report-format filters. Generate each required report from the official interface and download its actual output. The query page is not itself a bulk API, so do not claim nationwide extraction until all intended filters/pages have been covered.
- Supplementary publication: Agricultural Statistics at a Glance 2024: https://desagri.gov.in/document-report-category/agriculture-statistics-at-a-glance/

### Official district crop-context source: ICAR-CRIDA

- Crop Contingency Plan portal: https://icar-crida.res.in/ccp.html
- District-level resource characterization: https://www.icar-crida.res.in/Resource_Characterization.html
- The portal exposes district agriculture profiles, agro-climatic/ecological zones, major soils, land-use patterns, irrigation, field crops/horticulture, production/productivity, sowing windows and contingency strategies for delayed monsoon, drought, excess rain/flood and crop stages.
- CRIDA reports district contingency plans for 648 districts, with 502 updated by 2021. The date on each district plan must be checked; older plans are contextual guidance, not current weather advice or a universal crop suitability rating. No plan is marked current without checking its own issue date.

### Official public mandi-price dashboard: e-NAM

- Public trade details page: https://enam.gov.in/dashboard/trade-data
- The page exposes State, APMC, Commodity, From date and To date filters, with columns for minimum/modal/maximum price, commodity arrivals, commodity traded, unit and date.
- The public page is an interactive dashboard. A bulk API or downloadable complete export has not been verified. It remains a source candidate until a lawful public export/API is available. It is not silently substituted for the DES historical price publication.

### Mandi / wholesale prices

- Historical official source: Agricultural Prices in India 2025 (DES, 41st edition): https://www.desagri.gov.in/wp-content/uploads/2026/07/Agricultural-Prices-in-India-2025-PDF.pdf
- The publication states that it contains all-India annual/monthly average wholesale-price trends and wholesale prices in important market centres for 2024 and 2025, released 25 June 2026. It is a PDF and its tables need extraction/validation before import; it is not a live daily mandi feed.
- The Data.gov.in daily mandi API was not provisioned in the inspected API page. The daily CSV should be used only if the official resource download is accessible. No third-party replacement is configured.

### Extracting official DES / PMFBY / PM-KISAN PDF tables without manual copying

The helper `scripts/extract_official_pdf.py` extracts every PDF page's text to `page_text.jsonl` and every detected table row to `records.jsonl`. It preserves raw cell order, page/table/row coordinates, and a SHA-256 hash of the source PDF. It does not infer headers or units, drop repeated headers, deduplicate values, or mark a dataset verified.

Install the ingestion dependencies:

```powershell
py -m pip install -r requirements-ingestion.txt
```

Download the official DES PDF from the source page into a local folder, for example `data/source-files/Agricultural-Prices-in-India-2025.pdf`, then run:

```powershell
py scripts/extract_official_pdf.py data/source-files/Agricultural-Prices-in-India-2025.pdf --slug des-agricultural-prices-2025 --title "Agricultural Prices in India 2025 (41st edition)" --provider "Agricultural Marketing Division, Department of Agriculture and Farmers Welfare" --source-url "https://www.desagri.gov.in/wp-content/uploads/2026/07/Agricultural-Prices-in-India-2025-PDF.pdf" --published-on 2026-06-25
```

The script creates a run folder under `data/raw/des-agricultural-prices-2025/<run-id>/`. Inspect the manifest, raw table rows, page text, and original PDF. Then run a dry-run import:

```powershell
py scripts/ingest_jsonl_to_supabase.py data/raw/des-agricultural-prices-2025/<run-id>
```

Do not use `--commit` until the extracted table coverage, commodity names, centre/state labels, units, year/month headers, and missing cells have been reviewed. The imported raw rows remain `extracted`, not `verified`. PDF page rows are not daily mandi quotes and must be labelled as historical/periodic wholesale prices.

For the crop module, DES's APY query interface is interactive. Select the required state/district/crop/season/year range and choose an available report format. Save the official CSV/XLS export and use `scripts/ingest_official_csv.py` for a dry run. Because the form is parameterized, a single exported report is only that selected scope; do not describe it as a complete nationwide dataset.

### IMD weather

- Documented five-day state/district rainfall endpoint: https://api.imd.gov.in/api/v1/state_district_rainfall_forecast
- API documentation: https://api.imd.gov.in/public/api_reference.html
- The weather route now attempts this documented endpoint by default when `IMD_API_BASE_URL` is empty. It filters the response to the farmer's requested state and district and stores only matching results. If IMD refuses the request or returns an unexpected schema, the route reports the issue; it does not use a substitute provider.
- IMD also publishes district/block Agromet bulletins at https://mausam.imd.gov.in/responsive/agromet_adv_ser_district_past_en.php. Bulletins must be matched by issue date and district; old bulletins must not be presented as current advice.

### Scheme references

- PM-KISAN: https://pmkisan.gov.in/ and its operational-guideline PDF revised 29 March 2020: https://pmkisan.gov.in/Documents/RevisedPM-KISANOperationalGuidelines%28English%29.pdf. Because this PDF is dated, check all later amendments and the live portal before using it for current eligibility.
- PMFBY: https://pmfby.gov.in/downloads. The official portal lists 2023 operational guidelines. Use the current document and the relevant state/season notification; older 2018/2020 PDFs may be superseded.
- Beneficiary-count datasets do not establish any individual farmer's eligibility.

### Soil Health Card

- The official portal's 12 soil parameters are documented in its FAQ: https://soilhealth.dac.gov.in/files/FAQ_Final_English.pdf
- No unrestricted public bulk API for individual soil-test records has been verified. The app accepts farmer-provided Soil Health Card values; it does not infer them from district averages.

### Extraction and verification status

- Adding a URL or API endpoint to the source manifest does not mean records have been downloaded.
- The DES price PDF has been identified and inspected at the document/table level, but its PDF bytes have not yet been imported into the project or database.
- The DES APY page is an interactive query interface; exports need to be generated for the selected state/district/crop/season/year scope.
- The IMD endpoint is wired for a live test by the deployed app; access and response schema remain pending until a successful location-matched request is recorded.
- Supabase schema is connected, but these new source rows and any data records still need import. No dataset is marked verified until record counts, columns, dates, missingness and provenance are validated.

## Configure Supabase

1. Create a Supabase project.
2. Open its SQL Editor and run `supabase/migrations/001_initial_schema.sql`.
3. Copy the Project URL, server-side service-role key, and PostgreSQL connection string into `.env.local`.
4. Keep `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` server-side only. Never prefix them with `NEXT_PUBLIC_` or commit `.env.local`.

The schema separates `data_sources` (provenance/metadata) from `source_records` (original raw JSON plus optional canonical `normalized_json`). `soil_reports` is prepared for future use after private farmer authentication and per-user access controls are enabled; cloud saving is disabled in this starter. `weather_snapshots` stores dated, source-labelled forecast/observation snapshots.

## Official data access prerequisites

### data.gov.in

- Register/sign in at https://data.gov.in/, open the account/profile page and generate an API key. The official help also says registered users can submit an API request for a resource.
- Confirm that each selected resource has a working API or a real downloadable file. Do not assume every catalogue record has an API; the primary mandi resource's API detail page was reported as not provisioned during the audit. Use the official resource/API details page's Request API action when available.
- The current catalogue pages observed during the audit display a sandbox/testing disclaimer. Verify that the download/API is from the intended live resource and validate it with the publishing department before production use.
- Never guess resource UUIDs. Use the exact ID shown on the individual official resource/API page.
- The ingestion script separates local extraction from database integration. By default it saves raw page JSON, a deduplicated JSONL file, and a manifest under `data/raw/<slug>/<run-id>/`. Supabase is not required for this extraction stage.

Example after generating an API key and confirming the exact resource UUID:

```bash
python -m pip install -r requirements-ingestion.txt
python scripts/ingest_data_gov.py \
  --resource-id '<official-resource-uuid>' \
  --slug 'crop-production' \
  --source-url '<canonical-data.gov.in-resource-url>' \
  --title 'Official dataset title' \
  --provider 'Publishing ministry/department'
```

The command above saves the complete paginated extraction locally. To also insert records into Supabase, configure `DATABASE_URL`, apply the migration, and append `--commit-db`. The script supports up to 10,000 records per page, preserves raw API responses, removes duplicate rows from the JSONL/DB record set while reporting their count, and stops based on the provider's total or a short final page. If no key or resource API is available, it reports the access error and does not substitute another source.

After inspecting exact API/CSV headers, create a mapping JSON whose canonical keys (for example `state`, `district`, `crop`, `season`) map to exact source header strings. Run `scripts/normalize_records.py --slug '<dataset-slug>' --mapping mapping.json`. This writes a separate `normalized_json` field while preserving `record_json`. A dataset remains `extracted` until a person verifies source, coverage, field meanings, dates, units and missingness.

Run the preflight checks after editing `.env.local`:

```bash
python scripts/preflight.py
python scripts/preflight.py --data-gov-resource-id '<official-resource-uuid>'
python scripts/preflight.py --test-imd
```

The preflight checks configuration without printing secrets. It can make a one-record Data.gov.in test request and test the exact IMD endpoint configured in the environment. If data was extracted locally before Supabase existed, first dry-run the saved export, then commit it after Supabase is configured and the migration is applied:

```bash
python scripts/ingest_jsonl_to_supabase.py data/raw/<slug>/<run-id>
python scripts/ingest_jsonl_to_supabase.py data/raw/<slug>/<run-id> --commit
```

The weather route expects `IMD_API_BASE_URL` to be the exact approved district-forecast endpoint (or another endpoint whose response schema is compatible). It requires `state` and `district` query parameters, filters the response to that location, and stores a dated snapshot when Supabase is configured. It deliberately does not return a full unfiltered response when it cannot identify the requested district.

### IMD

- Start with the official API Management Platform: https://api.imd.gov.in/public/ . It exposes account registration/login and an API exploration link.
- Review endpoints and fields at https://api.imd.gov.in/public/api_reference.html. The current reference lists city 7-day forecasts, district rainfall forecasts for 5 days, current weather, warnings and Agromet Advisory.
- Register and confirm the access method for the API you select. Determine whether that endpoint needs a token/header, subscription or network allowlisting from the authenticated portal or IMD support.
- The public API reference inspected for this project does not state a blanket IP-whitelisting requirement. The app therefore does not enforce one and does not recommend buying a fixed-IP hosting plan unless IMD confirms it is required for the chosen endpoint.
- Put the exact endpoint in `IMD_API_BASE_URL`. Set `IMD_AUTH_HEADER_NAME` and `IMD_AUTH_HEADER_VALUE` only if the IMD portal documents that exact auth method. `IMD_API_TEST_URL` can be used for a separate connectivity test. Do not use mock forecasts or substitute third-party weather data.

### Soil Health Card

- The official Soil Health Card documentation specifies 12 parameters: N, P, K, S, Zn, Fe, Cu, Mn, B, pH, electrical conductivity (EC), and organic carbon (OC).
- No unrestricted bulk API for individual farm soil-test records has been verified in this source audit.
- The official public Soil Health Card support material describes account- and role-based laboratory/administrative workflows and farmer-specific test reports. Those workflows are not a public bulk-data API.
- The current UI accepts values manually entered from a farmer's Soil Health Card; PDF/image upload is not implemented yet. It never infers an individual soil test from a district average. Cloud storage of personal soil reports should remain disabled until farmer authentication, consent, and row-level access controls are configured.

### Scheme eligibility

- PM-KISAN beneficiary counts and PMFBY statistics are not the same as a complete eligibility rulebook.
- Use official scheme guidelines/FAQs as separately cited reference documents. Keep scheme name, source URL, jurisdiction, applicable dates, eligibility conditions, exclusions, benefit, and application steps with each scheme record.
- The two supplied AgriFarming and Krishi Jagran pages are editorial articles, not government datasets. They may be used only as clearly attributed general background.

## Uploaded CSV

`data/staging/Custom_Crops_yield_Historical_Dataset.csv` is extracted from the user's ZIP. Audit summary:

- 50,765 rows; 20 columns.
- Years 1966–2017; 20 states; 311 district labels.
- Four crop labels: rice, maize, chickpea, cotton.
- 0 missing cells; 0 exact duplicate rows; 0 duplicate `(Dist Code, Year, Crop)` keys.
- Publisher, original URL, methods, and version are unknown. Some environmental columns have only a few distinct values. Old state/district boundaries may not match current boundaries.

It remains `provenance_unverified`. Do not promote it to official data, current district-level suitability, or weather forecasting without source documentation and validation.

## Data audit and provenance

See `docs/DATA_AUDIT.md` and `lib/source-manifest.ts`. The manifest stores source URL, publisher, publication/update dates where known, frequency, known fields, access status, and limitations. Update it only from evidence returned by the official source.

## Vercel deployment from scratch

1. Create a GitHub repository and push this project (do not commit `.env.local`, API keys, or service-role credentials).
2. Sign in to https://vercel.com/ and select **Add New → Project**; import the GitHub repository.
3. Add the environment variables from `.env.example` in Vercel Project Settings → Environment Variables.
4. Deploy and test `/api/health` and `/api/datasets/status`.
5. Complete the approved data access and database setup before enabling data-backed recommendations.

This repository has not been connected to a Vercel account, and no live deployment exists yet. The user must authorize GitHub/Vercel and create or select their Supabase project.
