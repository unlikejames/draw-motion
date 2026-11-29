# AI contact sheets (docs/design/ai-motion-brain.md, "Tests")

**These are made by the STAND-IN designer (`api/mockDesigner.ts`), not by Gemini.** The real Gemini key lives only in Vercel,
so there was none on this machine. Every picture is labelled "STAND-IN DESIGNER (no AI key), not Gemini". They show that the
pipeline works end to end (plan → strict check → repair → build → the editor's own render at 5 moments of the run). They do
**not** show what Gemini designs. The live run needs James: see `docs/QUESTIONS.md`.

Made with `/contact.html?n=1..8` (dev only, `src/dev/contact.ts`). Five frames at 8%, 25%, 45%, 70% and 95% of the run, reel 9:16.
Photos: the sneaker and the phone from the templates stand in for a seller's photo on prompts 1 and 7; the others have none, so
the hero is a bold star.

| # | Prompt | File |
| --- | --- | --- |
| 1 | Make a bouncy reel for my new sneakers, 20% off this week | `01-sneakers-standin.png` |
| 2 | My burgers are $12 each, make the price drop in | `02-burgers-standin.png` |
| 3 | We're opening our new shop this Saturday, make it exciting | `03-shop-opening-standin.png` |
| 4 | Show off my handmade leather bags, slow and classy | `04-leather-bags-standin.png` |
| 5 | New skincare serum launch, make it feel fresh and soft | `05-skincare-serum-standin.png` |
| 6 | Coffee shop happy hour 3-5pm, half price lattes | `06-coffee-happy-hour-standin.png` |
| 7 | Phone case, 2 for $25 | `07-phone-case-standin.png` |
| 8 | Yoga class, free first session | `08-yoga-class-standin.png` |

The 8 prompts above are the ones in the doc, with the first four being the start screen's own examples.
