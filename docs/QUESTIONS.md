# Questions for James (written overnight, 29 Nov)

James answered all of these on 29 Nov ("all yes"). Only #10 is still open.

| # | Question | Answer |
| --- | --- | --- |
| 1 | Figma's Apple-look panels and top bar have no drop shadow. design.md (25 Nov) says "soft panel shadow". Keep them off? | ✅ Answered: keep off. |
| 2 | Figma's "Top bar (new)" sits 15 px from the top; the edge rule says every bar is 10 px from the window edge. Which one? | ✅ Answered: 10 px. |
| 3 | "Edit with AI" is in Figma's top bar (08). Add it now as a button that opens nothing yet? | ✅ Answered: only once it works (it does now, Job B part 3). |
| 4 | Skip in the intro guide: the pill recipe gives 19.3 px a side, Figma has 16. Keep the recipe for every window button? | ✅ Answered: the recipe. |
| 5 | The size menu: Figma puts it 4.1 px left of the chip (your note said left-aligned). | ✅ Answered: as Figma (chip − 4.1). |

## Job B (29 Nov, overnight)

| # | Question | Answer |
| --- | --- | --- |
| 6 | **The live Gemini run needs you.** The real key only lives in Vercel. The 8 contact sheets are from the stand-in designer (`docs/design/ai-results/README.md`). The brief says to test Gemini 3.5 Flash Lite first and try Gemini 3.5 Flash if fewer than 7 of 8 pass. | ✅ Answered: on a Vercel preview (the key stays in Vercel); one push of `spec5-ai-setup` approved. The 8-prompt Gemini test is still to do on that preview. |
| 7 | Your Job B message says "keep the templates as examples" and "fall back to the closest template"; `ai-motion-brain.md` says no templates. I followed the later note. | ✅ Answered: no templates in the AI path. |
| 8 | Figma 06 and 07 put the versions as a rail on the left; your message says a strip under it. | ✅ Answered: Figma, the rail on the left. |
| 9 | The old `src/ai/recipe.ts`, `buildFromRecipe.ts` and their tests are no longer used. May I delete them? | ✅ Answered: yes, only files nothing imports. Deleted (list in DECISIONS). |
| 10 | "Appear / Leave" section in the object card (edit start, end, enter, exit by hand) has no Figma design yet. | Open: needs a design. |
| 11 | On Vercel the function needs `maxDuration` of at least 30 s (`vercel.json`). | ✅ Answered: `vercel.json` sets 30 s for `api/setup.ts`. |

## 12. Scene size fields (asked 2026-11-29)
The new Scene card (Figma 465:11612, docs/design/manual-controls.md) has no Width and Height, so they are gone from the card. Size is now set only when a scene is made. Do you want the fields back, for example under a "Size" row? (Default: left out, as in Figma.)
Loop on the card turns Loop on or off for every path of the scene (a scene has no loop of its own).

## 13. Text card has no "Turn with the path" (asked 2026-11-29)
Figma 465:11816 shows the Text card without it, so I left it out. A text on a path now always turns the way the path says. Do you want the row back? (Default: as in Figma.)

## 10. Appear / Leave card: ANSWERED 2026-11-29
Built from Figma board 16 Manual controls.
