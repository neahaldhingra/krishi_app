# KisanSaathi — AI Farmer Advisory Chatbot

KisanSaathi is a student project that provides general agricultural guidance through a conversational web app. The active app does **not** require Data.gov.in, IMD, Supabase, or any other government API connection.

## What the app can help with

- General crop selection and cultivation questions.
- Explanations of soil-test values entered by the farmer.
- Irrigation and seasonal preparedness guidance.
- General explanations of farmer support schemes.
- Help understanding and comparing mandi quotations supplied by the user.

## Important limitations

- The assistant uses general AI knowledge and the farmer profile supplied in the chat.
- It does not fetch live weather forecasts, rainfall alerts, current mandi prices, government records, or current scheme eligibility.
- It must not invent current prices, forecasts, scheme benefits, deadlines, or official statistics.
- Users should verify time-sensitive decisions with current local information and qualified agricultural experts.
- Farm profile and soil values remain in the browser session; they are sent to the configured AI provider along with the user's question and are not saved in a KisanSaathi database.

## Run locally

Requirements: Node.js 20.9+ and npm.

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000.

## Configure the AI assistant

The chatbot requires an OpenAI API key. A ChatGPT website subscription does not automatically provide API access; API usage may require separate billing.

1. Create or access an OpenAI API key through the OpenAI platform.
2. Add `OPENAI_API_KEY` to `.env.local` for local development.
3. Optionally set `OPENAI_MODEL`; the app defaults to `gpt-4o-mini` if it is omitted.
4. In Vercel, open Project Settings → Environment Variables and add the same variables for Production.
5. Redeploy after changing environment variables.

Keep the API key server-side. Never put it in a `NEXT_PUBLIC_` variable or commit it to GitHub.

## Deploy

Connect this GitHub repository to Vercel. New commits to the connected production branch should trigger a new deployment. After the deployment is marked Ready, open the Production deployment and test the chatbot.

## Current mode

The app is in **general AI guidance mode**. Government data ingestion scripts and older source-audit material may remain in the repository for reference, but the active user interface and chatbot do not depend on them.
