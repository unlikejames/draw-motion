# 03 Setting up (Figma 400:13104, 1440 x 831)

Measured 29 Nov with `measure.html?w=1440&h=831&preset=start&path=/?start=1%26ai=hold%26guide=0&type=…&send=1`.

| Part | Figma | Localhost | Matches |
| --- | --- | --- | --- |
| Prompt box | 360, 212.9, 720 x 120 | 360, 212.9, 720 x 120, smoothed | matches |
| Sent words | 382, 234.9 | 382, 234.9; 400 15px/22px | matches |
| Size chip | 376, 284.9, 32 high | 376, 284.9, 106.1 x 32 (tick icon, "Reel 9:16") | matches (Figma 109.1 wide: text width) |
| Status chip | 32 high, dashed 1 px #E4DDF7, padding 0 16.4 0 8, gap 9.7 | dashed 1 px rgb(228 221 247), 8 / 16.43 with the edge, gap 9.729 | matches |
| Diamond loader | 16 x 16, 8 in from the chip's left | 16 x 16 at chip + 8 | matches |
| Stop | 1024, 280.9, 40 x 40, #1C1530, 12 px square | 1024, 280.9, 40 x 40, rgb(28 21 48) | matches |
| Templates while it works | dimmed | opacity 0.35, inert | matches |
| Glow | voice-glow dither, behind the chips | live, see ai-effects.md | matches |
| Line under the box | Figma has a "Status" text layer at y 357.9 | none (James removed "Setting up your post…" as filler; the status is the chip, read out with role=status) | intended, listed in VISUAL_CHECK |
