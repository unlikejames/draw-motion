# Questions for James (written overnight, 29 Nov)

I carried on with my best guess for each. Say the word and I will switch.

| # | Question | What I did for now |
| --- | --- | --- |
| 1 | Figma's Apple-look panels and top bar have no drop shadow. design.md (25 Nov) says "soft panel shadow". Keep them off? | Off (Figma wins). |
| 2 | Figma's "Top bar (new)" sits 15 px from the top; the edge rule says every bar is 10 px from the window edge. Which one? | 10 px (the edge rule). |
| 3 | "Edit with AI" is in Figma's top bar (08). It belongs to Job B part 2. Add it now as a button that opens nothing yet? | Not added until it works. |
| 4 | Skip in the intro guide: the pill recipe gives 19.3 px a side, Figma has 16. Keep the recipe for every window button? | Recipe. |
| 5 | The size menu: Figma puts it 4.1 px left of the chip (your note said left-aligned). | Copied Figma (chip − 4.1). |

## Job B (29 Nov, overnight)

| # | Question | What I did for now |
| --- | --- | --- |
| 6 | **The live Gemini run needs you.** The real key only lives in Vercel. I made the 8 contact sheets with the stand-in designer and labelled them (`docs/design/ai-results/README.md`). To judge the real result: push a preview branch (you approve the push), or put `GEMINI_API_KEY` in `.env.local` here and run `npm run dev` with `SETUP_PROVIDER=gemini`. The brief says to test Gemini 3.5 Flash Lite first and try Gemini 3.5 Flash if fewer than 7 of 8 pass: that test is waiting. | Stand-in sheets only; Gemini quality is unverified. |
| 7 | Your Job B message says "keep the templates as examples in the prompt" and "fall back to the closest template". Your later note (`ai-motion-brain.md`) says no template ids, no template examples, never a template. I followed the later note. If a plan is bad the box shows a kind line and keeps your words. | No templates anywhere in the AI path. |
| 8 | Figma 06 and 07 put the versions as a **rail on the left** (52 wide), your message says a **strip under** it. | Figma wins: the rail on the left. |
| 9 | The old `src/ai/recipe.ts`, `buildFromRecipe.ts` (and their tests) are no longer used by the app. May I delete them? (I did not delete anything.) | Left in place. `limits.ts` re-exports what the app still needs. |
| 10 | "Appear / Leave" section in the object card (so a seller can edit what the AI made: start, end, enter, exit) has no Figma design yet. Without it, the editor can play these scenes and export them, but cannot change `look` by hand. | Not built; needs a design. |
| 11 | The server answer can take longer than 10 s now (a whole plan). `TIMEOUT_MS` is 25 s in the browser, 22 s on the server. On Vercel the function needs `maxDuration` of at least 30 s (vercel.json). | Not changed; needs your OK to add `vercel.json`. |
