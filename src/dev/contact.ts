import { designPlan } from '../../server/mockDesigner'
import { buildFromPlan } from '../ai/buildFromPlan'
import { busiestWords, parsePlan, repairPlan } from '../ai/plan'
import { PoseCache } from '../engine'
import { loadTemplateImages } from '../editor/templateImages'
import { TEMPLATE_IMAGES } from '../templates/images'
import { ImageStore } from '../render/imageStore'
import { FORMAT_SIZES } from '../render/scene'
import { renderScene } from '../render/renderScene'

/** The eight seller prompts of docs/design/ai-motion-brain.md; a picture stands in for the seller's photo where one fits. */
export const TEST_PROMPTS: { prompt: string; photo: 'sneaker' | 'phone' | null }[] = [
  { prompt: 'Make a bouncy reel for my new sneakers, 20% off this week', photo: 'sneaker' },
  { prompt: 'My burgers are $12 each, make the price drop in', photo: null },
  { prompt: "We're opening our new shop this Saturday, make it exciting", photo: null },
  { prompt: 'Show off my handmade leather bags, slow and classy', photo: null },
  { prompt: 'New skincare serum launch, make it feel fresh and soft', photo: null },
  { prompt: 'Coffee shop happy hour 3-5pm, half price lattes', photo: null },
  { prompt: 'Phone case, 2 for $25', photo: 'phone' },
  { prompt: 'Yoga class, free first session', photo: null },
]

const FRACTIONS = [0.08, 0.25, 0.45, 0.7, 0.95]
const FRAME_W = 200

async function sheet(index: number, images: ImageStore, root: HTMLElement): Promise<void> {
  const test = TEST_PROMPTS[index]
  if (!test) return
  const size = FORMAT_SIZES.reel
  const raw = designPlan({ prompt: test.prompt, size: 'reel', hasPhoto: test.photo !== null })
  const parsed = parsePlan(JSON.parse(JSON.stringify(raw)))
  if (!parsed) throw new Error('the plan does not parse')
  const { plan, fixes } = repairPlan(parsed, { width: size.width, height: size.height, hasPhoto: test.photo !== null })
  const picture = test.photo === 'phone' ? TEMPLATE_IMAGES.phone : TEMPLATE_IMAGES.sneaker
  const scene = buildFromPlan(plan, { size, photo: test.photo ? { imageId: picture.id, width: picture.width, height: picture.height, fileName: test.photo } : undefined })

  const scale = FRAME_W / size.width
  const h = Math.round(size.height * scale)
  const holder = document.createElement('section')
  holder.className = 'sheet'
  holder.id = `sheet-${index + 1}`
  holder.innerHTML = `<h2 style="color:#fbbf24">STAND-IN DESIGNER (no AI key), not Gemini &middot; ${index + 1}. ${test.prompt.replace(/</g, '&lt;')}</h2><p>${plan.duration} s · ${plan.objects.length} objects · busiest ${busiestWords(plan)} words · repair: ${fixes.join(', ') || 'none'}<br>paths: ${plan.paths.map((p) => `${p.id} ${p.shape} (${p.box.x}, ${p.box.y}, ${p.box.w} x ${p.box.h})`).join(' · ')}</p>`
  const canvas = document.createElement('canvas')
  canvas.width = FRAME_W * FRACTIONS.length + 8 * (FRACTIONS.length - 1)
  canvas.height = h
  holder.appendChild(canvas)
  root.appendChild(holder)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#222'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const cache = new PoseCache()
  FRACTIONS.forEach((f, k) => {
    // one frame at a time into its own place on the sheet
    const frame = document.createElement('canvas')
    frame.width = FRAME_W
    frame.height = h
    const fctx = frame.getContext('2d')
    if (!fctx) return
    renderScene(fctx, scene, f * plan.duration * 1000, { scale, showPaths: false, images, cache })
    ctx.drawImage(frame, k * (FRAME_W + 8), 0)
  })
}

async function main(): Promise<void> {
  const root = document.getElementById('root')
  if (!root) return
  const images = new ImageStore()
  await loadTemplateImages(images)
  const only = Number(new URLSearchParams(location.search).get('n'))
  for (let i = 0; i < TEST_PROMPTS.length; i++) if (!only || only === i + 1) await sheet(i, images, root)
  document.title = 'contact ready'
}

void main()
