# Draw Motion

![Draw Motion: Remember Adobe Flash? Its draw-a-path trick is back, made for sellers.](docs/media/banner.png)

Remember Adobe Flash? Sentenced to death in 2017, gone by 2020. Its draw-a-path trick is back, made for sellers.

With Draw Motion, you can create animated product posts that stop the scroll! You draw a path, drop in your product and
text, and export a video ready to post. No timeline, no keyframes, no fear.

**Live app:** https://trydrawmotion.vercel.app (desktop browser; Chrome, Edge or Safari for MP4, Firefox exports a GIF)

**Demo video (2:45):** https://youtu.be/aO_EuLSlvcY

Built for [Kiroween 2026](https://kiroween.devpost.com/), Resurrection category.

## Why it's a Resurrection

Adobe Flash is dead technology, and its best idea died with it: the motion guide. Draw a line and the object follows it.
Draw Motion brings that obsolete trick back to life and reimagines it with today's innovations:

- **Made for today's formats:** Reel 9:16, Post 4:5 and Wide 16:9, for Instagram, TikTok and WhatsApp.
- **The browser makes the video:** Flash needed a plug-in. Draw Motion makes a real MP4 right in a browser tab with
  WebCodecs. Your photos aren't sent to any server, and there's no account to make.
- **No timeline at all:** the path you draw is the whole animation, with feels and pauses instead of keyframes.
- **Spec-driven development:** designed in Figma first, then specced, built and tested in Kiro Crew.

It solves a real problem for a real audience: small sellers need a moving post that stops the scroll, but most motion
tools assume a timeline and keyframes. Draw Motion is a complete product, not just a proof of concept: templates, scenes,
a guided welcome, save and open, and export, working end to end.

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
- Export an MP4 right in the browser (WebCodecs; your photos aren't sent to any server), or a GIF.
- Save a project as one `.drawmotion` file (every scene and your pictures inside), and open it again later from the start
  screen's "Open file…", on any computer.

Projects also autosave in the browser. There is no account, and your photos aren't sent to any server.

## Made with Draw Motion

Small sellers are already making their own videos with Draw Motion. Cake shops, perfume stores and jersey sellers start with
the product photos they already have. A path, product images, a price and a few words become a short video that's ready for Instagram,
TikTok or WhatsApp. Built entirely with Draw Motion.

- **Woyin Cakes** (cakes and sweet treats): [Instagram reel](https://www.instagram.com/reel/DgiDOJLuZUN/)
- **Avventura by Penaldo** (football jerseys): [Instagram post](https://www.instagram.com/share/BBLXMWB5wZ)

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

### Coming next: AI setup

The groundwork for the next feature is already in the repo: describe a post in one sentence and get a scene. It isn't
part of this version. The code is in `api/`, `server/` and `src/ai/`, behind one switch: set `VITE_AI_ENABLED=true` (and a `GEMINI_API_KEY` on the server) to turn it on.

## What's next for Draw Motion

- **AI that drafts the post for you:** describe your post in one sentence and get a scene to start from, with the path,
  product and text already placed. The groundwork is already in the code.

## Credits

- **distortion-waves** by Jakub Antalik, [libraries.dev](https://libraries.dev) (MIT): the glow on the start screen's banner
  and the wave when a new scene is created.
- **voice-glow** by Jakub Antalik, [libraries.dev](https://libraries.dev) (MIT), used by the upcoming AI setup.
- The pill spacing follows Haz's optical recipe (Ariakit).
- Corner smoothing: [figma-squircle](https://github.com/phamfoo/figma-squircle) (MIT).
- Inter, by Rasmus Andersson (SIL Open Font License).

## Licence

MIT. See [LICENSE](LICENSE).
