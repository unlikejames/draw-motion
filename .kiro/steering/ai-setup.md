---
inclusion: fileMatch
fileMatchPattern: ["api/**", "src/ai/**", "src/app/start/**"]
---

# AI set-up ("Describe it", Spec 5)

## The model
- We use **Amazon Nova 2 Lite on Amazon Bedrock**: region `eu-north-1`, through the inference profile `eu.amazon.nova-2-lite-v1:0`.
- Why: it is Amazon's own model, which fits the AWS sponsor story better than a model from another company. It is also small and cheap, and a recipe is a short JSON answer.
- Do not add or switch to another model id. The secrets hook flags any other model id in a commit.

## One file for AI calls
- Every AI call goes through `api/setup.ts` (the Vercel serverless function `POST /api/setup`). Nothing else in the app calls a model.
- The browser only calls `/api/setup` through `src/ai/setupClient.ts`.
- Switching provider is a change to `api/setup.ts` plus environment variables (`SETUP_PROVIDER=nova`). Until then the mock provider answers.
- The provider's answer always goes through `parseRecipe` on the server, and again in the browser. Never trust it unchecked.

## Keys
- Never commit keys. Credentials come only from environment variables on the host (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, or a role). Never in code, tests, docs or logs.
- The git `pre-commit` hook (`scripts/kiro-hooks/secrets-check.mjs`) blocks a commit with anything that looks like an AWS access key or secret.

## Privacy and limits
- The product photo never leaves the browser. Only the prompt (at most 200 characters), the size and a "has a photo" flag are sent.
- The answer is capped at about 400 tokens. 5 set-ups per visitor a day, plus the global cap `SETUP_DAILY_CAP`.
- Any failure shows a kind line and leaves the normal start screen working.
