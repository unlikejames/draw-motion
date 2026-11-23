---
inclusion: always
---

# Product: Draw Motion

## What it is
A desktop web app where you draw how something should move, drop in what moves (a product photo, shape or text), and export a short video.

It is made for people who freeze at the sight of a timeline: anyone who has opened After Effects, Premiere or a video editor, seen keyframes, layers and tracks, and closed it again, or never dared to open one at all. In Draw Motion there is no timeline. The path you draw is the animation.

Pitch: "Draw how it moves, drop in your product, post it. No timeline, no keyframes, no fear."

## Who it is for
- Primary: small sellers who promote on Instagram, TikTok and WhatsApp. They need a short product video, not a timeline, and most find video-editing software intimidating.
- Secondary: freelancers and designers making quick showreels.

Demo story: Mary sells sneakers on Instagram. She picks Reel 9:16, opens the Product reveal template, swaps in her shoe photo, and exports an MP4 in under two minutes.

## Must have (MVP)
1. Start screen: pick a format (Reel 9:16, Post 1:1, Wide 16:9, Custom) and a template (Blank, Product reveal, Price-tag drop, Phone slide-in, Logo pop). Clicking a template opens it.
2. Editor with Move, Freehand and Pen tools, plus shape paths (square, circle, star, spiral).
3. Pen = Bézier: click to add points, drag to bend, click the first point to close. After drawing, edit: drag points and handles, add/remove points, switch corner/smooth.
4. Objects on paths: images, shapes and text, several per path, with spacing.
5. Motion engine: speed, spacing, loop, reverse, face direction, smoothness.
6. Feels (easing presets) in the right panel: Glide, Bounce, Zip, Steady.
7. Scenes: several scenes per project; Create new scene window with the same templates.
8. Export: MP4 (rendered in the browser) with GIF as the fallback. Settings, progress and done states.
9. Undo/redo.
10. A newly drawn path (Freehand, Pen or shape) is selected automatically the moment it is finished, so its right-hand panels (Path, Feel, Motion) appear straight away. The user never has to find it in the Motion Stack first.
11. Sub-tools: some tools open a small floating sub-tool bar above the wooden bottom bar (like Figma's bottom toolbar). Pen's sub-tools: Add point, Remove point, and Pause point. Designed in Figma (screen 11); build the bar so tools can register their own sub-tools.
12. Pause points: the user can mark a point on a path where objects stop for a set time (e.g. 0.5-3 s) before carrying on. When a pause point is selected, the right panel shows a Pause point card to set its length. Designed in Figma (screen 11).
13. Layer visibility: each row in the Motion Stack has an eye toggle (Layer = Visible or Hidden). Hidden shows an outline eye-closed icon, and only the little path drawing in the row fades to 15% opacity (the row keeps its colour). A hidden layer is hidden completely: its path line, its pause markers and the objects on its path are not drawn on the canvas, and it is left out of the exported video, until it is shown again. The exported video never shows path lines. Built in the editor UI spec (Spec 2).

## Should have
Convert to editable path (smooth a freehand line into a few Bézier points), autosave to the browser, keyboard shortcuts, delete/duplicate path, layer order, a starter sample image.

## Out of scope for the hackathon
Mobile/phone layout, accounts and login, server rendering, audio, collaboration, Lottie/CSS export, background removal.

## Rules
- Desktop only (min width 1280px). Show a friendly "open on a desktop" note on small screens.
- No login. Everything works for a judge who just opens the URL.
- Plain, friendly wording in the UI. No jargon like "keyframe", "easing curve" or "Bézier"; say "feel", "path", "speed", "smooth/corner point".
- Never upload user images anywhere. All rendering happens in the browser.
- This is a new build for Kiroween 2026. Do not copy code from the earlier Figma Makeathon prototype.
