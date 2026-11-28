---
inclusion: fileMatch
fileMatchPattern: ["api/**", "src/ai/**", "src/app/start/**"]
---

# AI set-up ("Describe it", Spec 5)

## The model
- **Live: Google's Gemini 3.5 Flash Lite** (`gemini-3.5-flash-lite`) through the Gemini API (REST `generateContent`), with structured output (JSON and the recipe schema) and the lowest thinking level (`minimal`).
- Why Gemini now: AWS had not enabled Bedrock on James's account in time. Every Nova call failed with "ValidationException: Operation not allowed" (Nova 2 Lite and Nova Lite, in-region and cross-region), and support case 179580318700155 stayed unassigned for over 24 hours (James, 28 Nov).
- **Second option, kept wired: Amazon Nova 2 Lite on Amazon Bedrock**, region `eu-north-1`, inference profile `eu.amazon.nova-2-lite-v1:0`. It was our first choice: Amazon's own model fits the AWS sponsor story better than a model from another company. Switch back with `SETUP_PROVIDER=nova` if AWS unlocks the account before 3 Dec.
- Do not add or switch to any other model id. The secrets hook flags any model id other than these two.

## One file for AI calls
- Every AI call goes through `api/setup.ts` (the Vercel serverless function `POST /api/setup`). Nothing else in the app calls a model.
- The browser only calls `/api/setup` through `src/ai/setupClient.ts`.
- `SETUP_PROVIDER` picks the provider: `gemini` (the default when `GEMINI_API_KEY` is set), `nova`, or `mock` (the default with no key, so local dev and tests need nothing). Switching provider is a change to `api/setup.ts` plus environment variables.
- The provider's answer always goes through `parseRecipe` on the server, and again in the browser. Never trust it unchecked.
- The model's instructions (`SYSTEM_PROMPT`) describe each template in one line and give 3 examples, one Nigerian. Texts reuse the seller's own words, prices and places: at most 30 characters, no hashtags, no emojis.

## Keys
- Never commit keys. Credentials come only from environment variables on the host: `GEMINI_API_KEY` (a secret in Vercel for Production, Preview and Development), and for Nova `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (or a role). Never in code, tests, docs or logs. Tests use a stand-in key.
- The git `pre-commit` hook (`scripts/kiro-hooks/secrets-check.mjs`) blocks a commit with anything that looks like an AWS access key or secret, or a Google API key.

## Privacy and limits
- The product photo never leaves the browser. Only the prompt (at most 200 characters), the size and a "has a photo" flag are sent, and the start screen says so under the box: "What you type is sent to Google's Gemini AI to set up your post. Your photo stays on your device."
- A rate limit from the provider (HTTP 429) shows the "Lots of people are setting up posts right now" line.
- The answer is capped at about 400 tokens. 5 set-ups per visitor a day, plus the global cap `SETUP_DAILY_CAP`.
- Any failure shows a kind line and leaves the normal start screen working.
