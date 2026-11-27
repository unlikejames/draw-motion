import type { Scene } from '../render/scene'
import { removePaths } from './documentEdits'

/**
 * Takes a path out of a scene and out of its whole history, as if it had never been there (James, 27 Nov: the step tour's
 * starter Arc). Every snapshot loses the path and the objects riding on it. A step that only added or changed that path
 * then looks the same as the step next to it, so it is dropped: no undo brings the path back, and no empty undo step is
 * left behind. Every other change, the user's own, keeps its own step.
 */
export function forgetPath(
  history: { document: Scene; undo: readonly Scene[]; redo: readonly Scene[] },
  pathId: string,
): { document: Scene; undo: Scene[]; redo: Scene[] } {
  const strip = removePaths([pathId])
  const document = strip(history.document)
  const same = (a: Scene, b: Scene) => a === b || JSON.stringify(a) === JSON.stringify(b)
  // undo is oldest first and ends next to the document; drop a snapshot that matches the one after it
  const undoFull = history.undo.map(strip)
  const undo = undoFull.filter((s, i) => !same(s, undoFull[i + 1] ?? document))
  // redo: the last entry is the next state after the document; drop one that matches the state before it
  const redoFull = history.redo.map(strip)
  const redo = redoFull.filter((s, i) => !same(s, redoFull[i + 1] ?? document))
  return { document, undo, redo }
}
