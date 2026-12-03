// Every picture here was exported from the Figma file (S7xg55ZnXUHVwIZBs4BHq8) with get_design_context.
// Never draw a replacement by hand: export it from Figma and add it here.
import barFilmstrip from './assets/figma/bar-filmstrip.svg'
// the round arrow of Play from start (Figma 608:13859, drawn for it on 3 Dec)
import barRestart from './assets/figma/bar-restart.svg'
import barLog from './assets/figma/bar-log.webp'
import barPlay from './assets/figma/bar-play.svg'
import barTwig1 from './assets/figma/bar-twig-1.png'
import barTwig2 from './assets/figma/bar-twig-2.png'
import eyeClosed from './assets/figma/eye-closed.svg'
import eyeOpen from './assets/figma/eye-open.svg'
import eyeOpenMuted from './assets/figma/eye-open-muted.svg'
import eyeClosedMuted from './assets/figma/eye-closed-muted.svg'
import spookySticker from './assets/figma/spooky-sticker.svg'
import emptyPathsBg from './assets/figma/empty-paths-bg.webp'
import feelBounce from './assets/figma/feel-bounce.svg'
import feelGlide from './assets/figma/feel-glide.svg'
import feelSteady from './assets/figma/feel-steady.svg'
import feelZip from './assets/figma/feel-zip.svg'
import motionReel from './assets/figma/motion-reel.svg'
import pauseBadge from './assets/figma/pause-badge.svg'
import pauseChipBars from './assets/figma/pause-chip-bars.svg'
import plusImage from './assets/figma/plus-image.svg'
import plusShape from './assets/figma/plus-shape.svg'
import plusText from './assets/figma/plus-text.svg'
import reelHollow from './assets/figma/reel-hollow.svg'
import reelTwig from './assets/figma/reel-twig.png'
import reelVector1 from './assets/figma/reel-vector-1.svg'
import reelVector2 from './assets/figma/reel-vector-2.svg'
import reelWoodRing from './assets/figma/reel-wood-ring.webp'
import rowPathDrawing from './assets/figma/row-path-drawing.svg'
import sceneFilm from './assets/figma/scene-film.svg'
import shapeSpiral from './assets/figma/shape-spiral.svg'
import switchOff from './assets/figma/switch-off.svg'
import switchOn from './assets/figma/switch-on.svg'
import tileCancel from './assets/figma/tile-cancel.svg'
import toolFreehandActive from './assets/figma/tool-freehand-active.svg'
import toolFreehandDefault from './assets/figma/tool-freehand-default.svg'
import toolFreehandWhenMove from './assets/figma/tool-freehand-when-move.svg'
import toolMoveActive from './assets/figma/tool-move-active.svg'
import toolMoveDefault from './assets/figma/tool-move-default.svg'
import exportCheck from './assets/figma/export-check.svg'
import topRedo from './assets/figma/top-redo.svg'
import topRocket from './assets/figma/top-rocket.svg'
import topUndo from './assets/figma/top-undo.svg'

export const figma = {
  bar: { filmstrip: barFilmstrip, log: barLog, play: barPlay, restart: barRestart, twig1: barTwig1, twig2: barTwig2 },
  eye: { open: eyeOpen, closed: eyeClosed, openMuted: eyeOpenMuted, closedMuted: eyeClosedMuted },
  spookySticker,
  emptyPathsBg,
  feel: { glide: feelGlide, bounce: feelBounce, zip: feelZip, steady: feelSteady },
  motion: { reel: motionReel, switchOn, switchOff },
  pause: { badge: pauseBadge, chipBars: pauseChipBars },
  plus: { image: plusImage, shape: plusShape, text: plusText },
  reel: { hollow: reelHollow, twig: reelTwig, web: reelVector1, webSmall: reelVector2, ring: reelWoodRing },
  rowPathDrawing,
  sceneFilm,
  shape: { spiral: shapeSpiral },
  tileCancel,
  tool: {
    move: { default: toolMoveDefault, active: toolMoveActive },
    freehand: { default: toolFreehandDefault, whenMove: toolFreehandWhenMove, active: toolFreehandActive },
  },
  top: { undo: topUndo, redo: topRedo, rocket: topRocket, check: exportCheck },
} as const
