---
inclusion: always
---

# Product: Draw Motion

## What it is
A desktop web app where you draw how something should move, drop in what moves (a product photo, shape or text), and export a short video.

It is made for people who freeze at the sight of a timeline: anyone who has opened After Effects, Premiere or a video editor, seen keyframes, layers and tracks, and closed it again, or never dared to open one at all. In Draw Motion there is no timeline. The path you draw is the animation.

Pitch: "Draw how it moves, drop in your product, post it. No timeline, no keyframes, no fear."

Kiroween category: Resurrection, "bring your favorite dead technology back to life". Flash's motion guide (draw a line, the object follows it) is the dead technology; Draw Motion reimagines it with today's innovations (browser-made MP4 with WebCodecs, Reel/Post/Wide formats, no timeline) for a real problem and a real audience: small sellers.

## Who it is for
- Primary: small sellers who promote on Instagram, TikTok and WhatsApp. They need a short product video, not a timeline, and most find video-editing software intimidating.
- Secondary: freelancers and designers making quick showreels.

Demo story: Mary sells sneakers on Instagram. She picks Reel 9:16, opens the Product reveal template, swaps in her shoe photo, and exports an MP4 in under two minutes.

## Must have (MVP)
1. Start screen: pick a format (Reel 9:16, Post 4:5, Wide 16:9, Custom) and a template (Blank, Product reveal, Price-tag drop, Phone slide-in, Logo pop). Clicking a template opens it.
2. Editor with two tools, Move (V) and "Draw a path" (P), plus preset paths (Line, Arc, Circle, Spiral). There is no Pen tool (James, 2026-11-24).
3. Paths have no editable points (James, 2026-11-25): a selected path shows only its box, which moves, resizes (any corner handle) and rotates (just outside any corner).
4. Objects on paths: images, shapes and text, several per path, with spacing.
5. Motion engine: speed, spacing, loop, reverse, face direction, smoothness.
6. Feels (easing presets) in the right panel: Glide, Bounce, Zip, Steady.
7. Scenes: several scenes per project; Create new scene window with the same templates.
8. Export: MP4 (rendered in the browser) with GIF as the fallback. Settings, progress and done states.
9. Undo/redo.
10. A newly drawn path ("Draw a path" or a preset path) is selected automatically the moment it is finished, so the Path panel appears straight away. The user never has to find it in the Paths list first.
11. Adding a pause: "Add a pause" under Speed in the Path panel turns pause mode on; a click on the path adds the pause there and opens its popover (Figma 278:6218, 278:8060). There is no floating sub-tool bar (James, 2026-11-25).
12. Pause points: the user can mark a point on a path where objects stop for a set time (0-600 s, typed or stepped) before carrying on. Clicking a marker opens a small popover under it to set the time, for every object or for each one; hovering a marker shows an x that removes it. Designed in Figma (screen 11 and page "Right panel — simplification proposal (25 Nov)").
13. Layer visibility: each row in the Paths list has an eye toggle (Layer = Visible or Hidden). Hidden shows an outline eye-closed icon that stays visible, and the row's picture and name fade. A hidden layer is hidden completely: its path line, its pause markers and the objects on its path are not drawn on the canvas, and it is left out of the exported video, until it is shown again. The exported video never shows path lines. Built in the editor UI spec (Spec 2).

## Should have
Autosave to the browser, more keyboard shortcuts, delete/duplicate path, layer order, a starter sample image.

## Out of scope for the hackathon
Mobile/phone layout, accounts and login, server rendering, audio, collaboration, Lottie/CSS export, background removal.

## Rules
- Desktop only (min width 1280px). Show a friendly "open on a desktop" note on small screens.
- No login. Everything works for a judge who just opens the URL.
- Plain, friendly wording in the UI. No jargon like "keyframe", "easing curve" or "Bézier"; say "feel", "path", "speed".
- Never upload user images anywhere. All rendering happens in the browser. One exception (James, 29 Nov): with "Describe it" and "Edit with AI", a 512 px JPEG copy of the product photo is sent to the AI (Gemini) so it can design around the real product. It is not stored or logged. The app shows no privacy or data-sharing line about it, anywhere (James, 29 Nov): do not add one.
- This is a new build for Kiroween 2026. Do not copy code from the earlier Figma Makeathon prototype.
