# Spec 5: "Describe it" — design

## Parts

| File | Job |
|---|---|
| `src/ai/recipe.ts` | The `Recipe` type, `parseRecipe` (strict check, used by the browser and the server), limits shared by both (`PROMPT_MAX` 200, `ANSWER_MAX_TOKENS` 400, `VISITOR_DAILY` 5, `TIMEOUT_MS` 10 000). Pure. |
| `api/setup.ts` | The one server function (Vercel, Web `Request` -> `Response`, `POST`). Checks the request, the limits, asks the provider, checks its recipe again, answers. Holds the mock provider and the marked spot for Amazon Nova 2 Lite on Bedrock. `handleSetup(body, env, deps)` is pure enough to test. |
| `src/ai/setupClient.ts` | The browser side: `requestSetup(prompt, size, hasPhoto, signal)` posts to `/api/setup` with a 10 s timeout and the visitor id, and returns `{ kind: 'recipe' }` or a friendly `{ kind: 'error', line }`. Never sends the photo. |
| `src/ai/buildFromRecipe.ts` | Recipe (+ optional photo id and size) -> `Scene`, from the templates, the preset path shapes and the object helpers. Pure. |
| `src/app/start/DescribeBox.tsx` | The prompt box, chips, size menu, send/stop, suggestions, setting-up steps and the status line. |
| `src/app/start/ContinuePill.tsx` | The small Continue pill next to the templates heading. |
| `vite.config.ts` | In development, `/api/setup` is served by the same `api/setup.ts` (a small middleware), so the start screen works with `npm run dev`. |
| `.kiro/steering/ai-setup.md` | Gemini 3.5 Flash Lite live, Nova 2 Lite as the second option (and why), no keys in code, one file for AI calls. |
| `scripts/kiro-hooks/secrets-check.mjs` + `.kiro/hooks/secrets-check.json` + git `pre-commit` | Block commits with AWS-looking keys or Google API keys; flag model ids other than the two allowed. |

## Flow
1. Mary types and presses send. `DescribeBox` goes to `setting-up` and calls `requestSetup`.
2. `api/setup` checks: method POST, JSON, prompt 1-200 characters, size one of reel/post/wide/custom, the visitor's 5 a day
   (keyed by the `x-dm-visitor` header, falling back to the address), the global cap from `SETUP_DAILY_CAP`. Over a limit: 429
   with `{ error: 'limit', scope }`.
3. The provider (mock now) returns text; the server parses it as JSON and runs `parseRecipe`. Invalid: 502 `{ error: 'invalid' }`.
4. The browser checks the recipe again with `parseRecipe`, then shows the steps one at a time (about 350 ms apart; at once
   with reduced motion), then calls `onOpen` with the built scene and the photo.
5. Stop aborts the request: the box goes back to its typed state.

## Limits
Counts are kept in memory in the function (per instance, reset each day by date). That is enough for a hackathon demo; a
shared store (for example Vercel KV) would make them exact across instances. Noted in DECISIONS.

## Live provider: Gemini 3.5 Flash Lite (28 Nov)
`geminiProvider` in `api/setup.ts` posts to
`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent` with the key in the
`x-goog-api-key` header (never in the URL). Body: `systemInstruction` (`SYSTEM_PROMPT`), the request as JSON in one user
turn, and `generationConfig` with `responseMimeType: application/json`, `responseJsonSchema: RECIPE_SCHEMA`,
`maxOutputTokens: ANSWER_MAX_TOKENS`, `thinkingConfig.thinkingLevel: minimal`. No temperature (deprecated for this
model). On the server timeout `handleSetup` aborts the call. A 429 throws `ProviderBusy`, which answers 429 with scope
`everyone` (the "lots of people" line). Any other error answers 500. The response body is never logged.

`providerName(env)`: `SETUP_PROVIDER` when it is `gemini`, `nova` or `mock`; otherwise `gemini` when `GEMINI_API_KEY`
is set, else `mock`.

## Second option: Nova 2 Lite
Inside `api/setup.ts`, `novaProvider` is the marked spot: `@aws-sdk/client-bedrock-runtime` `ConverseCommand`, region
`eu-north-1`, `modelId: 'eu.amazon.nova-2-lite-v1:0'`, `inferenceConfig.maxTokens: ANSWER_MAX_TOKENS`, credentials from
`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (or the role). Picked with `SETUP_PROVIDER=nova`. Not installed or called:
Bedrock is not enabled on the account (DECISIONS, 28 Nov). It gets the same `SYSTEM_PROMPT`.

## Errors (friendly lines)
| Case | Line |
|---|---|
| Timeout | "That took too long. Try again, or pick a template below." |
| Limit (you) | "That's 5 set-ups for today. You can still start from a template below." |
| Limit (everyone) | "Lots of people are setting up posts right now. Pick a template below, or try again tomorrow." |
| Invalid or error | "I couldn't set that up. Try different words, or pick a template below." |

## Testing
`recipe.test.ts` (fast-check: random objects never pass unless valid; every valid recipe round-trips), `setup.test.ts`
(mock keywords, limits, invalid provider output, request checks), `setupClient.test.ts` (timeout, abort, errors, the photo
is never sent), `buildFromRecipe.test.ts` (every template x size x path x feel builds a valid scene), `DescribeBox.test.tsx`
(empty, typed, counter, setting up, stop, done, error, suggestions, size menu).
