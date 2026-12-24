# KisanSaathi — AI Farmer Advisory Chatbot

KisanSaathi is a student project that provides general agricultural guidance through a conversational web app. The active application works in **built-in guidance mode without any API key, government API, or database connection**.

## What the app can help with

- General crop selection and cultivation questions.
- Explanations of soil-test values entered by the farmer.
- Irrigation and seasonal preparedness guidance.
- General explanations of farmer support schemes.
- Help understanding and comparing mandi quotations supplied by the user.

## How the chatbot works

- Without an AI key, the app uses a built-in guidance responder for common crop, soil, irrigation, weather-planning, scheme and mandi topics. This is a limited set of prepared responses, not a fully generative AI model.
- Optionally, an OpenAI API key can be configured to enable broader generative AI responses.
- The assistant uses general knowledge and the farmer profile supplied in the chat.

## Important limitations

- The app does not fetch live weather forecasts, rainfall alerts, current mandi prices, government records, or current scheme eligibility.
- It must not invent current prices, forecasts, scheme benefits, deadlines, or official statistics.
- Users should verify time-sensitive decisions with current local information and qualified agricultural experts.
- Farm profile and soil values remain in the browser session; they are sent to the configured AI provider only when an OpenAI key is configured and the user sends a chat question. They are not saved in a KisanSaathi database.

## Run locally

Requirements: Node.js 20.9+ and npm.

```powershell
npm install
npm run dev
```

Open http://localhost:3000. The built-in guidance mode works without creating a `.env.local` file.

## Optional generative AI setup

A ChatGPT website subscription does not automatically provide API access. OpenAI API use may require a separate account setup and billing.

1. Create or access an OpenAI API key through the OpenAI platform.
2. Add `OPENAI_API_KEY` to `.env.local` for local development.
3. Optionally set `OPENAI_MODEL`; the app defaults to `gpt-4o-mini` if it is omitted.
4. In Vercel, open Project Settings → Environment Variables and add the same variables for Production.
5. Redeploy after changing environment variables.

Keep the API key server-side. Never put it in a `NEXT_PUBLIC_` variable or commit it to GitHub.

## Deploy

Connect this GitHub repository to Vercel. New commits to the connected production branch should trigger a new deployment. After the deployment is marked Ready, open the Production deployment and test the chatbot.

## Current mode

The active app does not depend on government data ingestion or the old Supabase setup. Older data-ingestion scripts and source-audit files may remain in the repository for reference, but they are not required by the active user interface or chatbot.
