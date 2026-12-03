# Draw Motion

![Draw Motion: Remember Adobe Flash? Its draw-a-path trick is back, made for sellers.](docs/media/banner.png)

Remember Adobe Flash? Sentenced to death in 2017, gone by 2020. Its draw-a-path trick is back, made for sellers.

With Draw Motion, you can create animated product posts that stop the scroll! You draw a path, drop in your product and
text, and export a video ready to post. No timeline, no keyframes, no fear.

**Live app:** https://trydrawmotion.vercel.app (desktop browser; Chrome, Edge or Safari for MP4, Firefox exports a GIF)

Built for [Kiroween 2026](https://kiroween.devpost.com/), Resurrection category.

## See it

<p align="center">
  <img src="docs/media/welcome.gif" alt="The welcome card: five products ride an arc while a price tag slides in" height="420" />
  &nbsp;
  <img src="docs/media/export.png" alt="The Export window: the scene plays on the left, with size, format, frame rate and quality on the right" height="420" />
</p>

![The editor: three skincare products ride a circle path in the Glow Studio template](docs/media/editor.gif)

## What it does

- Pick a size: Reel 9:16, Post 4:5, Wide 16:9 or a custom size.
- Start from a template (New this week, Fresh kicks, Glow Studio, Juicy burgers) or a blank scene.
- Draw a path by hand, or add a preset (line, arc, circle, spiral). The path you draw is the animation.
- Put a product photo, text or shapes on it. Several objects can ride one path.
- Pick a feel (Glide, Bounce, Zip, Steady), speed and direction, and add pauses where objects should stop.
- Make several scenes, like slides.
- Export an MP4 right in the browser (WebCodecs, no upload, no server), or a GIF.
- Save a project as one `.drawmotion` file (every scene and your pictures inside), and open it again later from the start
  screen's "Open file…", on any computer.

Projects also autosave in the browser. There is no account and nothing is uploaded.

## Run it locally

You need Node.js 22 or newer.

```bash
git clone https://github.com/unlikejames/draw-motion.git
cd draw-motion
npm install
npm run dev      # opens on http://localhost:5173
```

Other commands:

```bash
npm run check    # lint, all tests, and a production build
npm test         # tests only
npm run build    # production build into dist/
```

## How it was built

Every screen was designed in Figma first, then the app was built in Kiro Crew, one spec at a time.

- **Specs** (`.kiro/specs/`): motion engine and export, editor UI, drawing tools, objects, scenes and export, AI setup.
- **Steering** (`.kiro/steering/`): product, tech, design ("Figma is the source of truth"), safety, docs, AI setup, plus
  `/end-of-day` and `/release-check`.
- **Hooks** (`.kiro/hooks/`, `scripts/kiro-hooks/`): tests after each write, a build log at the end of each turn, a UI words
  and colours check, an accessibility check, and a secrets check on every commit.
- **MCP:** the Figma server, used to read exact sizes, colours and fonts and to export icons.
- **Tests:** 1,400+ Vitest tests, including fast-check property tests on the motion maths and export.

The full story is in `docs/`: `KIRO_USAGE.md`, `KIRO_SURPRISES.md`, `CHALLENGES.md`, `DECISIONS.md` and `BUILD_LOG.md`.

**Stack:** Vite, React, TypeScript, Zustand, Canvas 2D, WebCodecs + mp4-muxer, gifenc, Vitest + fast-check, Vercel.

### The AI setup is switched off

The repo includes an AI setup (describe a post in a sentence and get a scene). It is held back from this submission
because its designs weren't good enough to post. The code stays in `api/`, `server/` and `src/ai/`, behind one switch:
set `VITE_AI_ENABLED=true` (and a `GEMINI_API_KEY` on the server) to turn it on.

## What's next for Draw Motion

- **AI that drafts the post for you:** describe your post in one sentence and get a scene to start from, with the path,
  product and text already placed. It's already in the code, switched off until the designs it makes are good enough to
  post.

## Credits

- **distortion-waves** by Jakub Antalik, [libraries.dev](https://libraries.dev) (MIT): the glow on the start screen's banner
  and the wave when a new scene is created.
- **voice-glow** by Jakub Antalik, [libraries.dev](https://libraries.dev) (MIT), used by the AI setup (switched off in this
  build).
- The pill spacing follows Haz's optical recipe (Ariakit).
- Corner smoothing: [figma-squircle](https://github.com/phamfoo/figma-squircle) (MIT).
- Inter, by Rasmus Andersson (SIL Open Font License).

## Licence

MIT. See [LICENSE](LICENSE).
