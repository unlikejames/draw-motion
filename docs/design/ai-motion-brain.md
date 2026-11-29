# The AI motion brain (replaces Job B part 1) — 29 Nov

## Why
Today `api/setup.ts` asks the model to pick one of 5 template ids (`TEMPLATE_IDS`) and fill in text. That is why results look like nonsense: the model can't make anything, it can only choose a box. The AI must design the motion itself, freely, using Draw Motion's engine. **No template ids, no template examples in the prompt, no template fallback.**

## What good short social motion looks like (studied from Jitter's social / ads templates, e.g. "The Track: Product Reveal", "The Stack: Sale")
- 5-8 seconds, 4:5 or 9:16, loops cleanly.
- Told in 3-4 beats, one idea per beat: **hook** (brand or a bold word) → **product as the hero** → **the offer / key fact** (big type, price, %) → **call to action** (pill, "Order now", "Link in bio").
- Big bold type, few words on screen at once (at most ~6). Each line stays still long enough to read (about 1 s per 3 words) before anything else moves.
- Motion always has a job: things enter (slide in along a path, drop with a bounce, pop/scale up, fade, wipe), get emphasis (a short hold, a pulse, a small overshoot), then leave or the beat cuts.
- Elements in a group arrive staggered by 80-150 ms, never all at once. Fast in, slow settle (ease-out); bounce only for playful briefs.
- One hero at a time; background stays calm (solid or soft 2-stop gradient); strong contrast between text and background.

## Engine additions needed (small, all must export to MP4 exactly as previewed)
Per object (image, text, shape), add optional timing and look, all within the scene's time:
- `startAt` (s) and `endAt` (s): when it appears and leaves. Before `startAt` it is not drawn; after `endAt` it is gone.
- `enter`: `none | fade | pop | wipe-left | wipe-up` with `enterDuration` (0.15-0.8 s). `exit`: same set mirrored.
- `scaleFrom` / `scaleTo` (0.2-3) applied over its run along the path (lets a product grow as it arrives).
- `opacityFrom` / `opacityTo` (0-1) over its run.
- Text style: size (in % of frame height), weight (400/700/900: regular, bold, black), colour, alignment, max width (% of frame). No uppercase option (James, 29 Nov): the AI writes capitals itself if it wants them.
- Scene: `duration` 3-10 s and `background` (colour or 2-stop gradient, angle).
A path can be a still point (a 1-point path) so an object can simply appear and hold in place.
The editor shows these as a small "Appear / Leave" section in the object card (Figma design to follow), so a seller can change anything the AI made.

## The plan the model returns (strict JSON schema, Gemini structured output)
```
{ duration, background: { type: solid|gradient, colors[1..2], angle },
  paths: [ { id, shape: line|arc|wave|zigzag|s-curve|circle|spiral|point, box: {x,y,w,h} in 0-1 of the frame,
             feel, speed 0-100, loop, backAndForth, turnWithPath, pauses: [{ at 0-1, seconds }] } ]   // 1-4
  objects: [ { kind: photo|text|shape, pathId, text?, style?, shape?: circle|star|burst|pill|rect, color?,
               startAt, endAt, enter, enterDuration, exit, scaleFrom, scaleTo, opacityFrom, opacityTo } ] }  // 1-8
```
Text must come from the seller's own words, prices and names (max 30 characters each), no hashtags or emojis. Use the seller's photo as the hero when there is one.

## The prompt
Give the model: the frame size and safe area (8% margins, 12% at the bottom for 9:16), the engine vocabulary above, and the principles in "What good short social motion looks like" — written as rules, not as finished examples. Ask it to first decide the beats (internally) and then output the plan. Output budget about 1,500 tokens, lowest thinking that still passes the checks below (try Gemini 3.5 Flash Lite first; if fewer than 7 of the 8 test prompts pass, test Gemini 3.5 Flash and note the cost in DECISIONS).

## Checks and repair (never show a broken scene, never fall back to a template)
Validate, then repair in code before rendering: clamp everything into the safe area, keep text at least 4% of frame height, push overlapping text in the same time window apart in time, cap words on screen, ensure text/background contrast ≥ 4.5:1 (swap text to white/black if needed), clamp times into the duration. Only if the JSON can't be parsed at all: retry once, then show a plain message and keep the prompt so the seller can try again.

## Tests
- Property tests: any plan that passes validation renders every object inside the frame, every text readable size, and preview frames equal export frames.
- 8 seller prompts (sneakers 20% off; burgers $12 each; new shop opening Saturday; handmade leather bags; skincare serum new launch; coffee shop happy hour 3-5pm; phone case 2 for $25; yoga class free first session): save a 5-frame contact sheet for each in docs/design/ai-results/, and list in VISUAL_CHECK which ones look good and which don't.
