/**
 * The current version for "Edit with AI" (the stage's prompt bar sends this as `context`, so the seller's words are a change
 * to it): its whole plan with its concept as JSON, or, for a scene that came from no plan, a summary in words. Only text:
 * the photo goes separately, as its own small JPEG.
 */
import type { Version } from './versions'
import type { Scene } from '../render/scene'

/** The longest context the browser sends (the server takes 12,000). A whole plan with its concept is about 6,000. */
export const CONTEXT_LIMIT = 11_800

const fillWords = (fill: Scene['background']): string => (typeof fill === 'string' ? fill : `a gradient from ${fill.from} to ${fill.to}`)

/** A short plain description of a scene: size, length, background, its words, its photos and shapes, its paths. */
export function describeScene(scene: Scene): string {
  const texts = scene.objects.flatMap((o) => (o.kind === 'text' ? [`“${o.text}”`] : []))
  const images = scene.objects.filter((o) => o.kind === 'image').length
  const shapes = scene.objects.flatMap((o) => (o.kind === 'shape' ? [`${o.shape} ${typeof o.fill === 'string' ? o.fill : `gradient ${o.fill.from} to ${o.fill.to}`}`] : []))
  const lines = [
    `The scene is ${scene.width} by ${scene.height} pixels${scene.duration ? `, ${scene.duration} seconds long` : ''}, on ${fillWords(scene.background)}.`,
    texts.length ? `Words: ${texts.join(' ')}.` : 'It has no words.',
    images ? `It has ${images} photo${images > 1 ? 's' : ''} of the seller's.` : 'It has no photo.',
    shapes.length ? `Shapes: ${shapes.join(', ')}.` : '',
    `Paths: ${scene.paths.map((p) => `${p.feel} at speed ${Math.round(p.motion.speed)}${p.motion.loop ? ' looping' : ''}${p.pauses.length ? ` with ${p.pauses.length} pause${p.pauses.length > 1 ? 's' : ''}` : ''}`).join('; ') || 'none'}.`,
  ]
  return lines.filter(Boolean).join(' ')
}

/** What to send as `context` for a version: its whole plan as JSON when it has one (never a summary of it), else the words. */
export function contextFor(version: Version): string {
  if (version.plan) {
    const json = JSON.stringify(version.plan)
    if (json.length <= CONTEXT_LIMIT) return json
  }
  return describeScene(version.scene).slice(0, CONTEXT_LIMIT)
}
