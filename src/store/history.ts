/** Undo and redo lists as plain data. Oldest snapshot first. */
export interface History<T> {
  undo: readonly T[]
  redo: readonly T[]
}

/** The most snapshots kept for undo. */
export const MAX_HISTORY = 50

export function emptyHistory<T>(): History<T> {
  return { undo: [], redo: [] }
}

/** A new edit: remember the snapshot from before it, forget redo, drop the oldest if full. */
export function pushHistory<T>(history: History<T>, before: T): History<T> {
  const undo = [...history.undo, before]
  return { undo: undo.length > MAX_HISTORY ? undo.slice(undo.length - MAX_HISTORY) : undo, redo: [] }
}

/** Steps back from `current`. Null when there is nothing to undo. */
export function undoHistory<T>(history: History<T>, current: T): { history: History<T>; value: T } | null {
  const value = history.undo[history.undo.length - 1]
  if (history.undo.length === 0 || value === undefined) return null
  return { value, history: { undo: history.undo.slice(0, -1), redo: [...history.redo, current] } }
}

/** Steps forward from `current`. Null when there is nothing to redo. */
export function redoHistory<T>(history: History<T>, current: T): { history: History<T>; value: T } | null {
  const value = history.redo[history.redo.length - 1]
  if (history.redo.length === 0 || value === undefined) return null
  return { value, history: { undo: [...history.undo, current], redo: history.redo.slice(0, -1) } }
}
