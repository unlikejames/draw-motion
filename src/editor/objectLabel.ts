import type { MotionObject } from '../render/scene'

/** The name of an object in plain words: "Photo", "Star", or the words of a text. */
export function objectLabel(object: MotionObject): string {
  if (object.kind === 'image') return 'Photo'
  if (object.kind === 'shape') return object.shape.charAt(0).toUpperCase() + object.shape.slice(1)
  return object.text.trim() === '' ? 'Text' : object.text
}
