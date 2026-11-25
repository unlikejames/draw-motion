# Design: Objects, scenes, start screen and export (Spec 4)

Implements `requirements.md`. Stack and folders follow `tech.md`. Figma values are read from the nodes at the start of each UI task; this file decides structure only.

## 1. Where things live

```
src/engine/types.ts        MotionSettings.direction ('forward' | 'backward'); timeline runs backward legs from the end
src/render/scene.ts        Project, Scene.name, Scene.background as Fill (colour or gradient), MotionObject.rotation?, .faceDirection?
src/render/drawObject.ts   object rotation and per-object face direction; background gradient
src/store/                 project store: scenes[], currentSceneId, one history per scene; object selection
src/templates/             template data per format (blank, productReveal, priceTagDrop, phoneSlideIn, logoPop) + pictures
src/app/StartScreen.tsx    Figma 00
src/editor/panels/         PathPanel (PathCard.tsx: Objects, Feel, Speed, More options in MotionPanel.tsx), the pause point popover (PauseCard.tsx), ImageCard, ShapeCard, TextCard with the "‹ Path n" row, SceneCard
src/editor/windows/        NewSceneWindow (Figma 05), ExportWindow (Figma 09, 09b, 09c), a shared Window (focus trap, Esc)
src/editor/canvas/         object selection box and corner handles in MoveLayer
```

## 2. Data

```ts
type Fill = string | { kind: 'linear'; angle: number; stops: { at: number; color: string }[] }
interface Scene { id: string; name: string; width: number; height: number; background: Fill; paths: Path[]; objects: MotionObject[] }
interface Project { scenes: Scene[] }
MotionObject += { rotation?: number /* degrees */; faceDirection?: boolean }
ShapeKind += 'triangle'; shape objects: size = width, height?: number (absent = size)
text objects: fontWeight 400 (Regular) or 700 (Bold); fontFamily?: string (absent = Inter, for older scenes)
MotionSettings += { direction?: 'forward' | 'backward' } // absent = forward
```

- `Scene` keeps its shape; `id` and `name` are new. The export still takes one `Scene`.
- **Face direction per object:** the pose angle is used when `object.faceDirection ?? path.motion.faceDirection` is true. Old scenes keep working. The Image card writes the object's own value.
- **Rotation per object:** added to the pose angle when drawing (degrees to radians). Object box hit-testing turns the box by the same angle.
- **Direction:** the engine maps the fraction `f` to `1 - f` and pause `at` to `1 - at` for backward, before the existing timeline, so pauses keep their places and every existing property test still holds for forward. New property tests: backward at t equals forward on the reversed points; pauses hold at the same points.
- **Gradient background:** `renderScene` fills with a canvas linear gradient over the scene rectangle; the GIF and MP4 paths use the same `renderScene`, so they match.

## 3. Store

- `ProjectStore`: `scenes`, `currentSceneId`, and per scene `{ undo, redo }`. The existing editor store API (`document`, `edit`, `undo`, `redo`, gestures) keeps working against the current scene, so Spec 2 and 3 code does not change. `switchScene(id)` saves nothing extra (every edit is already in the scene) and clears selection, sub-tool, draft and view.
- Object selection: `selectedObjectId` in view state. `selectPath` clears it; `selectObject` sets the path too.
- Adding objects: `addObject(pathId, object)` puts it at the end of the path's train and selects it (one undo step).

## 4. Start screen and templates

- Route `/` shows `StartScreen`; choosing a template builds a `Project` with one scene from the template for the chosen format and opens the editor (`/editor` keeps the state in memory; reload goes back to the start screen, since autosave is out of scope).
- Templates are functions `(format) => Scene`, so each format gets its own layout. Custom: the closest of the three formats, scaled to fit, centred.
- Hover preview: a small canvas per card drawn with `renderScene` (no paths shown) while hovered; reduced motion shows frame 0.

## 4b. Colour picker

`src/editor/colour/`: pure `hsv.ts` (hex to and from hue, saturation and brightness; `parseHex` for 3 or 6 digits) and `ColourPicker.tsx` (popover beside the card, focus moves into it and back to the swatch when it closes). While it is open the store's gesture is on (`beginGesture`), so every live change lands in one undo step at `endGesture` when it closes. Recent colours live on the `Project` (`recentColours: string[]`, newest first, at most 5), so autosave keeps them.

## 4c. Fonts

- `src/editor/fonts/googleFonts.ts`: the bundled list of Google Fonts families (name, category, weights), made by a script from the public Google Fonts metadata and checked in; no API key at run time.
- `fontLoader.ts`: `ensureFont(family, weight)` adds a `<link>` to `fonts.googleapis.com/css2?family=...&display=swap` once per family and waits for `document.fonts.load('<weight> 48px "<family>"')` with a timeout (5 s). It returns `loaded` or `fallback`. The menu calls it for the fonts on screen (Popular, and rows as they scroll into view); the Text card for the chosen one.
- `drawObject` draws text with `"<family>", Inter, sans-serif`, so a font that has not loaded shows in Inter in the preview.
- Export: before the first frame, `ensureFont` for every text font in the scene; any `fallback` is listed in the export window ("Pacifico could not load, so the video uses Inter"), and those objects draw with Inter.
- Privacy: loading a font asks Google's font servers for it (they see the address of the browser). No pictures or project data are sent. Noted for James in DECISIONS.

## 5. Autosave

A small `ProjectStorage` interface (`loadProject`, `saveProject`, `loadImage`, `saveImage`) with an IndexedDB version for the app and an in-memory version for tests. The store is watched and the project JSON (without view state or history) is written at most once a second (trailing debounce, plus on `pagehide`). Pictures are saved once when added, keyed by their image id. On load the app reads the project and its pictures before showing the editor. Storage errors are caught; one toast says the work can't be saved.

## 6. Windows

One `Window` component: dark panel (Figma 24 px corners), title, x button, backdrop blur as in Figma, focus trap, Escape closes, focus returns to the opener. `NewSceneWindow` reuses the template cards. `ExportWindow` runs `exportMp4` / `exportGif` with `onProgress` and an `AbortController`; the plan comes from `planExport` / `planGif`; the file size estimate from `suggestedBitrate` x duration (MP4) or a GIF estimate.

## 7. Testing

| What | How |
|---|---|
| Backward direction: same points as forward on the reversed path; pauses at the same places | engine property tests |
| Per-object face direction and rotation: draw calls | render tests |
| Gradient background: preview and export draw the same | render test |
| Adding, removing, replacing objects; one undo step each | store and component tests |
| Image card: proportions kept, ranges clamped, Face Direction per object | component tests |
| Scenes: create, switch, names, picker, undo per scene | store and component tests |
| Templates: valid scenes for every format, objects inside the scene | property test over templates x formats |
| Export window: options, progress, cancel, done, GIF fallback | component tests with fake encoders (Spec 1 deps) |
| Start screen: formats, cards, open a template | component tests |
| Fonts: search filters the list; weights only the font has; export waits for fonts; a font that does not load falls back to Inter and is reported | unit tests with a fake font loader |
| Autosave: save after a change, load restores every scene and picture, storage failure keeps working | store tests with the in-memory storage |
| Accessibility: names, focus rings, 44 px, focus trap | extended accessibility test |

Each UI task ends with the side-by-side screenshot check at 1440 x 1024 and about 1430 x 757, differences listed in `docs/VISUAL_CHECK.md`.
