# Spec 5: "Describe it" AI scene setup — requirements

## Introduction
A seller types one line ("New sneakers, 20% off, make it bouncy"), maybe adds a product photo, and Draw Motion sets up the
scene for them: a size, a template, a path, a feel, up to two pauses and up to three short text lines. Everything it builds is
a normal, editable, undoable scene. Designs: Figma file S7xg55ZnXUHVwIZBs4BHq8, page "Draw Motion -- use this", frames
360:7525 (empty), 362:7552 (typed), 362:7971 (setting up), "00e Start screen -- Describe it" (James, 27 Nov).

The AI is called through one server function, `api/setup` (a Vercel serverless function). The first plan was Amazon Nova 2
Lite on Amazon Bedrock (region eu-north-1, inference profile `eu.amazon.nova-2-lite-v1:0`). Changed 28 Nov (James): AWS
had not enabled Bedrock on the account, so the live provider is Google's Gemini 3.5 Flash Lite (R4.5-R4.8), and Nova stays
wired as the second option. Credentials come from environment variables only.

## Out of scope
The real Bedrock call (a marked spot only), accounts, paying, storing prompts, uploading photos, images made by AI, text in
other languages than the prompt's own, pushing or merging this branch.

## Requirements

### Requirement 1: The prompt box on the start screen (Figma 360:7525, 362:7552)
**User story:** As Mary, I want to describe my post in my own words, so that I do not have to pick everything myself.
1. THE start screen SHALL show, inside the purple banner under "What are you making today?", a white prompt box (720 x 120,
   20 px corners, soft purple shadow) with the placeholder "Describe your post and I'll set it up…" (Regular 18, dark at 45%).
2. Under the text, two chips (lavender #F3F0FB, 1 px #E4DDF7, 10 px corners, Medium 13 #3B2F63): "Add your product photo"
   (with the picture icon) and the size chip "Reel 9:16 ▾" with the phone icon. Once a photo is chosen, the first chip shows a
   small round-cornered picture of it, its file name and an x that takes it away.
3. THE size chip SHALL open a small menu with Reel 9:16, Post 4:5, Wide 16:9 and Custom…. It replaces the four size cards and
   also sets the size of the template tiles below. Custom… opens the Custom size window; its size shows on the chip.
4. A round send button (40 px) sits on the right: pale (#6B3FD8 at 25%) and off while the box is empty; full purple when
   there is text. Enter sends; Shift+Enter is not needed (one line).
5. (Changed 28 Nov, James) No "Try:" chips under the box. While the box is empty, example prompts type in where the
   placeholder is, in dollars only; a click or typing stops them and Tab fills in the one showing.
6. THE logo's ghost SHALL peek over the box's top-left edge (Figma 360:7887), behind the box.
7. "Pick up where you left off" SHALL become a small Continue pill on the right of the "Start with a template" heading
   (Figma 361:7552: white at 6%, 1 px white at 8%, 12 px corners, a 32 px picture, the name Semi Bold 13 and "Edited 5 min
   ago" Regular 12 #A8A29E, a purple Continue button), with 28 px clear space above the tiles.
8. THE start screen still never scrolls (R1.7 of Spec 4): the layout uses the new heights.

### Requirement 2: Setting up (Figma 362:7971)
1. WHEN sent, THE box SHALL get a 2 px lavender border (#B9A4F5), the typed line stays (dark at 55%), and the chips are
   replaced by the recipe's choices, one at a time: "[✓] Reel 9:16", "[✓] Arc path", "[✓] Bounce feel", then a dashed white
   chip with a spinner, "Writing “20% off”…", while the text is made.
2. THE send button SHALL turn into a stop button (#1C1530, a white 12 px square); it cancels, and the start screen is as before.
3. THE line under the box SHALL read "Setting up your post. You can change everything after." (white, Medium 13), in place of
   the suggestions.
4. THE "Start with a template" area SHALL fade to 35% and not take clicks while it sets up.
5. WHEN done, THE editor SHALL open with the scene built from the recipe. Everything in it stays editable and undoable;
   the scene opens as a new project with a fresh history, like a template.
6. With reduced motion the chips appear without a fade and the spinner does not turn.

### Requirement 3: The recipe
1. THE answer SHALL be a small JSON recipe: `size` (reel | post | wide), `template` (blank | product-reveal | price-tag-drop |
   phone-slide-in | logo-pop), `path` (line | arc | circle | spiral), `feel` (glide | bounce | zip | steady), `pauses` (0 to 2
   numbers, each more than 0 and less than 1), `texts` (0 to 3 lines, each 1 to 30 characters).
2. THE recipe SHALL be checked strictly in the browser and on the server: any other key, a wrong type, an unknown value, too
   many items or too long a line makes it invalid. An invalid recipe is never built.
3. Building: the template at the recipe's size; its first path takes the recipe's path shape (in the middle, like the presets),
   feel and pauses; a blank template gets that path. Text lines replace the template's text objects in order; lines left
   over are added as text objects on the path. The product photo replaces the template's first picture, or is added on the
   path when there is none.
4. THE product photo SHALL never leave the browser: only the prompt, the chosen size and whether there is a photo are sent.

### Requirement 4: One server function, api/setup
1. ALL AI calls SHALL go through `api/setup` (one file). Switching provider SHALL be a change to that one file plus
   environment variables.
2. For now it uses a mock provider: it picks a pretend recipe by keywords (bouncy or bounce → Bounce; price, ₦, $ or % →
   Price-tag drop; phone or app → Phone slide-in; logo, brand or opening → Logo pop; shoe, sneaker or product → Product
   reveal; fast or quick → Zip; slow or calm → Glide), takes texts from the prompt ("20% off", "$12"), and waits a short
   fake delay so the steps animate.
3. A clearly marked spot SHALL hold the real provider: Amazon Nova 2 Lite on Amazon Bedrock, region eu-north-1, the
   `eu.amazon.nova-2-lite-v1:0` inference profile, credentials only from environment variables, never in code.
4. THE server SHALL check the recipe the provider returns with the same strict rules before it answers.
5. (28 Nov) THE live provider SHALL be Google's Gemini API, model `gemini-3.5-flash-lite`, called over REST with the key
   from `GEMINI_API_KEY` (a host secret; never in code, logs or tests), with structured output (JSON and a schema matching
   the recipe), the lowest thinking level, and the answer capped at about 400 tokens. The 10 s timeout, strict check,
   limits and fallback stay as they are.
6. (28 Nov) `SETUP_PROVIDER` SHALL pick the provider: `gemini` (the default when `GEMINI_API_KEY` is set), `nova` (kept,
   unchanged) or `mock` (the default with no key, so local development and tests still work).
7. (28 Nov) THE instructions to the model SHALL describe each template in one line (product-reveal: a product photo
   glides in and is revealed; price-tag-drop: any post with a price, discount or offer; phone-slide-in: ONLY apps,
   websites or phone screens; logo-pop: a brand, a shop opening or a logo intro; blank: when nothing fits) and give 3
   short examples in dollars (28 Nov: no local currency or dishes). Texts SHALL reuse the seller's own words, prices and places, at most 30 characters, no
   hashtags or emojis.
8. (28 Nov) A rate limit from the provider (HTTP 429) SHALL show a kind line and leave the manual start working.

### Requirement 5: Limits and fallback
1. A prompt is at most 200 characters; a counter shows near the limit (from 170) and the box takes no more.
2. THE AI answer SHALL be capped at about 400 tokens.
3. Each visitor gets 5 setups a day; there is also a global daily cap read from an environment variable
   (`SETUP_DAILY_CAP`). When a limit is hit, a kind line says so and the manual start keeps working.
4. Anything invalid, a timeout (10 s) or an error SHALL show a friendly line under the box and leave the normal start screen
   working: the templates, the size chip and Continue.

### Requirement 6: Kiro
1. A steering file `.kiro/steering/ai-setup.md`: we use Amazon Nova 2 Lite on Amazon Bedrock because it is Amazon's own
   model, which fits the AWS sponsor story better than a model from another company; never commit keys; all AI calls go
   through `api/setup`. (28 Nov: Gemini 3.5 Flash Lite is now the live model because AWS had not enabled Bedrock on the
   account in time; Nova 2 Lite stays wired as the second option. The hook also allows `gemini-3.5-flash-lite` and blocks
   anything that looks like a Google API key.)
2. (28 Nov, WITHDRAWN 29 Nov by James) There is no privacy or data-sharing line in the product. Kiroween does not require
   one. THE app SHALL NOT show one anywhere (start screen, stage or editor).
2. A hook SHALL block a commit that contains anything that looks like an AWS access key or secret, and flag any model id
   other than Nova 2 Lite.

### Requirement 7: Tests
Recipe checks (property tests with fast-check for random bad input), the mock provider, the limits, the fallback, and the UI
states (empty, typed, setting up, done, error).

## Job B (29 Nov): these replace Requirement 3, R4.7, R4.8 (templates) and R5.2 (400 tokens)

### Requirement 8: The free-form scene plan
1. THE answer SHALL be a scene plan (`src/ai/plan.ts`), not a template choice: background, paths in a 0-1 box, objects
   (photo, text up to 30 characters from the seller's words, shapes) with appear and leave looks, and the scene length.
2. THE plan SHALL be parsed strictly (`parsePlan`) and repaired (`repairPlan`) on the server and in the browser. Repair is
   idempotent and keeps every object inside the frame, text readable (4.5:1) and big enough.
3. THE instructions SHALL have no template ids or template examples. A rejected plan is retried once; then the browser shows a
   kind line and keeps the prompt. There is never a template fallback.
4. THE answer SHALL be capped at 2000 tokens with a 25 s timeout.

### Requirement 9: The result stage (Figma 06, 07)
1. THE result SHALL play big on a full-screen stage with a versions rail on the left, "Use this" and a close X at the top,
   and the prompt bar at the bottom with rotating change examples.
2. WHILE a new version is being made, THE stage SHALL blur, show "Drawing version N · Cancel" with the diamond loader and a
   loading tile, glow the bar, and turn Send into Stop. Cancel and Stop end the request and keep the earlier versions.
3. WHEN a version arrives, it SHALL appear with the vertical distortion wave (instant with reduced motion).
4. "Use this" SHALL be one undo step. Close SHALL keep the scene as it was.

### Requirement 10: Edit with AI (Figma 08)
1. THE editor top bar SHALL have "Edit with AI" next to Export. It opens the same stage with the current scene as version 1.
2. THE request SHALL carry a `context` describing the current scene (plan JSON up to 3800 characters, else a summary). Never
   a picture.

### Requirement 11: Tests
Property tests: every repaired plan stays in the frame, every rejected plan falls back to a kind line. Versions rail,
Cancel and Stop, Use this as one undo step, reduced motion.
