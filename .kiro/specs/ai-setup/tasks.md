# Spec 5: "Describe it" — tasks

- [x] 1. Recipe: type, strict `parseRecipe`, shared limits. Property tests for random bad input. R3.1, R3.2, R5.1, R5.2.
- [x] 2. `api/setup.ts`: request checks, mock provider by keywords with a fake delay, server-side recipe check, limits (5 per visitor a day, `SETUP_DAILY_CAP`), the marked spot for Amazon Nova 2 Lite on Bedrock. Dev middleware in `vite.config.ts`. R4, R5.2, R5.3.
- [x] 3. `setupClient.ts`: post, 10 s timeout, stop, friendly lines; never sends the photo. R3.4, R5.4.
- [x] 4. `buildFromRecipe.ts`: template at the size, the path shape, feel, pauses, texts, the photo. Property test: every recipe builds a valid scene. R3.3.
- [x] 5. Start screen **[UI]** (Figma 360:7525, 362:7552): prompt box, chips, size menu (replaces the size cards and sets the tiles' size), send, counter, suggestions, the peeking ghost, the Continue pill, the new layout heights. R1.
- [x] 6. Setting up **[UI]** (Figma 362:7971): lavender border, the steps one by one, stop, the status line, the templates at 35%; open the editor with the built scene and the photo. R2.
- [x] 7. Kiro: steering `ai-setup.md`; the secrets and model-id hook. R6.
- [x] 8. Docs and `npm run check`; commit on `spec5-ai-setup` (not pushed). R7.
- [x] 9. (28 Nov) Gemini 3.5 Flash Lite as the live provider (REST, structured output, minimal thinking, 400 tokens, abort on timeout, 429 -> kind line); provider choice from `SETUP_PROVIDER` and `GEMINI_API_KEY`; better instructions with one line per template and 3 examples; (the privacy line under the box was removed again on 28 Nov and is not a requirement: see DECISIONS 29 Nov); steering and the secrets hook (allow `gemini-3.5-flash-lite`, block Google API keys). Tests with a mocked fetch. R4.5-R4.8, R6.1, R6.2.
