---
inclusion: fileMatch
fileMatchPattern: ["server/**", "api/**", "src/ai/**", "src/app/start/**"]
---

# AI set-up ("Describe it", Spec 5)

> **An AI setup is the next feature, so it's off in this version (AI_ENABLED). The code and tests are kept for it.** (James, 2 Dec) every AI entry point is behind `aiEnabled()` (`src/config.ts`, `VITE_AI_ENABLED=true` turns it on; default off). Keep the code; do not call `/api/setup` or show AI UI while it is off.

## The model
- **Live: Google's Gemini 3.5 Flash Lite** (`gemini-3.5-flash-lite`, the default since 29 Nov evening) through the Gemini API (REST `generateContent`), with structured output (JSON and the plan schema, the `concept` first), thinking level `medium` and `maxOutputTokens` = `PLAN_MAX_TOKENS` + 8,000, because thinking tokens count against it. Gemini 3.5 Flash (low or medium thinking) timed out at 27 s on the free tier. **`SETUP_MODEL` and `SETUP_THINKING` (Vercel environment) switch the model (any `gemini-…` id) and the level (`minimal`, `low`, `medium`, `high`) without a code change**; anything else falls back to the defaults. Every Gemini call logs one line with the model, level, milliseconds and finish reason, and a timeout logs `aborted`.
- Why Gemini now: AWS had not enabled Bedrock on James's account in time. Every Nova call failed with "ValidationException: Operation not allowed" (Nova 2 Lite and Nova Lite, in-region and cross-region), and support case 179580318700155 stayed unassigned for over 24 hours (James, 28 Nov).
- **Second option, kept wired: Amazon Nova 2 Lite on Amazon Bedrock**, region `eu-north-1`, inference profile `eu.amazon.nova-2-lite-v1:0`. It was our first choice: Amazon's own model fits the AWS sponsor story better than a model from another company. Switch back with `SETUP_PROVIDER=nova` if AWS unlocks the account before 3 Dec.
- Do not add or switch to any other model id. The secrets hook allows only Gemini 3.5 Flash (and Flash Lite) and Nova 2 Lite.

## One file for AI calls
- Every AI call goes through `server/setup.ts` (the Vercel serverless function `POST /api/setup`). Nothing else in the app calls a model. **Vercel runs `api/setup.js`, a bundle made from it by `npm run build:api` (`scripts/bundle-api.mjs`; `npm run check` runs it first). Never edit `api/setup.js`. Do not put the function source back in `api/`:** Node ESM needs file extensions on relative imports and the unbundled function failed on Vercel with ERR_MODULE_NOT_FOUND (29 Nov). `server/bundle.test.ts` loads the bundle in plain Node.
- The browser only calls `/api/setup` through `src/ai/setupClient.ts`.
- `SETUP_PROVIDER` picks the provider: `gemini` (the default when `GEMINI_API_KEY` is set), `nova`, or `mock` (the default with no key, so local dev and tests need nothing). Switching provider is a change to `server/setup.ts` plus environment variables.
- The provider's answer is a free-form scene plan (`src/ai/plan.ts`, design in `docs/design/ai-motion-brain.md`): background, paths (line, arc, wave, zigzag, S-curve, circle, spiral, point) in a 0-1 box, feel, speed, loop, turn with path, pauses, and photo, text and shape objects with appear/leave looks. It always goes through `parsePlan` and `repairPlan` on the server, and again in the browser. Never trust it unchecked.
- No templates anywhere in the AI path (James, 29 Nov): no template ids, no template examples in `SYSTEM_PROMPT`, never a template fallback. A plan that fails is retried once on the server, then the browser shows a kind line and keeps the prompt.
- The plan starts with a `concept` (the AI writes it first): one idea sentence and 3-4 beats `{from, to, what, why}`. The objects' `startAt` follow the beats. The server asks once more when the timing does not follow the concept (`conceptProblems`); the repair then stretches a beat to cover an object. The concept is kept in the version (`Version.plan`), so Edit with AI can reuse it.
- The playbook (`docs/design/motion-playbook.md`, 30 Nov) is in `SYSTEM_PROMPT` as inspiration, not templates: the AI may mix, bend or invent, and must not copy one idea whole. The concept now starts with `personality`, `feeling` and `motionIdea` (which path idea carries the hero and why), then `idea` and the beats; the plan must follow it. A live answer missing any of the three is asked for again when the first call was quick (`conceptGaps`). **Variety:** the request's `previousMotion` (the last version's motionIdea, main path shape and beat lengths, read from `context` by `previousMotion`) tells the model to use a different main path shape and rhythm unless the seller asked to keep the motion. Words: 2-4 short copywriter lines, never the seller's sentence. Keep the prompt short (under 9,000 characters; a test checks it) so answers stay quick.
- Motion first (30 Nov): the hero rides a moving path (`point` only for things that hold still); `repairPlan` turns the hero's path into an arc across the frame if no object rides a moving path. The prompt also asks for varied beat lengths and short punchy on-post words, never the seller's sentence.
- `repairPlan` keeps everything in the frame (box room, scale cap, photo size cap, text shrunk until it fits), text readable (4.5:1), and it is idempotent (a fixed-point loop).
- Edit with AI sends the `context`: the whole current plan with its concept as JSON (up to 12,000 characters), and only for a scene with no plan a plain-words summary. The prompt asks for the whole new plan with the change.
- The seller's product photo goes to Gemini as a 512 px JPEG (`src/ai/photoJpeg.ts`, base64, at most 300,000 characters, only with `hasPhoto`), so it can design around the real product. It goes to no one else and is never stored or logged.
- Dev only: `logRepair` logs how many values the repair changed of the AI's plan. A reply from the stand-in carries `standIn: true` and the editor shows a "Stand-in AI" label (development builds only).
- A result shows no earlier than 10 s after Send (`MIN_LOADING_MS`, Cancel and Stop work at any time).
- Dollars only (James, 28 Nov: no local currency or dishes). Texts reuse the seller's own words, prices and places: at most 30 characters, no hashtags, no emojis.
- With no key, `server/mockDesigner.ts` is a stand-in designer (deterministic, not an AI). Its results must be labelled as stand-in.

## Keys
- Never commit keys. Credentials come only from environment variables on the host: `GEMINI_API_KEY` (a secret in Vercel for Production, Preview and Development), and for Nova `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (or a role). Never in code, tests, docs or logs. Tests use a stand-in key.
- The git `pre-commit` hook (`scripts/kiro-hooks/secrets-check.mjs`) blocks a commit with anything that looks like an AWS access key or secret, or a Google API key.

## Privacy and limits
- The product photo file and its full size never leave the browser. Sent: the prompt (at most 600 characters, no counter in the box), the size, a "has a photo" flag and, with a photo, a 512 px JPEG copy for the AI (James, 29 Nov). No privacy or data-sharing line is shown anywhere in the app, and none is required (James, 29 Nov: Kiroween does not ask for it). Do not add one.
- A rate limit from the provider (HTTP 429) shows the "Lots of people are setting up posts right now" line.
- The answer is capped at 2000 tokens (`PLAN_MAX_TOKENS`, a plan is about 1,200), with a 30 s timeout (the server gives up at 27 s, Vercel at 35 s). 5 set-ups per visitor a day, plus the global cap `SETUP_DAILY_CAP`.
- Any failure shows a kind line and leaves the normal start screen working.
