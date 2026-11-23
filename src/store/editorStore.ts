import { createStore } from 'zustand/vanilla'
import type { StoreApi } from 'zustand/vanilla'
import type { Path } from '../engine'
import { objectsOnPath } from '../render/scene'
import type { MotionObject, Scene } from '../render/scene'
import type { View } from '../editor/canvas/view'
import { pushHistory, redoHistory, undoHistory } from './history'

export type ToolId = 'move' | 'freehand' | 'pen'

/** A pause point on a path. `index` is its place in `path.pauses`. */
export interface PauseSelection {
  pathId: string
  index: number
}

/** Everything except the document. None of it goes into undo. */
export interface ViewState {
  selectedPathId: string | null
  selectedPause: PauseSelection | null
  /** The object row the Pause point card edits. */
  selectedPauseObjectId: string | null
  tool: ToolId
  hiddenPathIds: ReadonlySet<string>
  playing: boolean
  /** Zoom and pan of the workspace. Null means "fit" (follows the window size). View state: not in undo, not in the export. */
  view: View | null
}

export interface EditorState extends ViewState {
  document: Scene
  /** Snapshots of the document, oldest first, at most 50. */
  undoStack: readonly Scene[]
  redoStack: readonly Scene[]
  /** The document from before a drag began. Null when no drag is going on. */
  gestureStart: Scene | null
}

export interface EditorActions {
  /** Changes the document with a pure function. One undo step, unless nothing changed. */
  edit(change: (scene: Scene) => Scene): void
  /** A drag starts: the edits that follow become one undo step. */
  beginGesture(): void
  endGesture(): void
  undo(): void
  redo(): void
  selectPath(id: string | null): void
  selectPause(selection: PauseSelection | null): void
  selectPauseObject(id: string | null): void
  setTool(tool: ToolId): void
  toggleHidden(pathId: string): void
  setPlaying(playing: boolean): void
  setView(view: View | null): void
  /** A finished path becomes the selected path in the same action. */
  addFinishedPath(path: Path, objects?: readonly MotionObject[]): void
}

export type EditorStore = EditorState & EditorActions
export type EditorStoreApi = StoreApi<EditorStore>

/** True when two scenes hold the same data. Edit functions return the same object when nothing changed. */
export function sameScene(a: Scene, b: Scene): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}

function firstObjectId(scene: Scene, pathId: string): string | null {
  return objectsOnPath(scene, pathId)[0]?.id ?? null
}

type SelectionFields = Pick<ViewState, 'selectedPathId' | 'selectedPause' | 'selectedPauseObjectId'>

/** Keeps the selection true after the document changed under it (undo, redo). */
function repairSelection(view: ViewState, scene: Scene): SelectionFields {
  const keepPath = view.selectedPathId !== null && scene.paths.some((p) => p.id === view.selectedPathId)
  const pathId = keepPath ? view.selectedPathId : (scene.paths[0]?.id ?? null)
  const pause = view.selectedPause
  const path = pause ? scene.paths.find((p) => p.id === pause.pathId) : undefined
  if (!pause || !path || pause.index >= path.pauses.length) {
    return { selectedPathId: pathId, selectedPause: null, selectedPauseObjectId: null }
  }
  const objectId = view.selectedPauseObjectId
  const stillThere = objectId !== null && objectsOnPath(scene, pause.pathId).some((o) => o.id === objectId)
  return {
    selectedPathId: pause.pathId,
    selectedPause: pause,
    selectedPauseObjectId: stillThere ? objectId : firstObjectId(scene, pause.pathId),
  }
}

export function createEditorStore(initial: Scene): EditorStoreApi {
  return createStore<EditorStore>()((set, get) => {
    /** Ends a drag first, so undo and redo never act in the middle of one. */
    const settle = () => {
      if (get().gestureStart !== null) get().endGesture()
    }
    return {
      document: initial,
      undoStack: [],
      redoStack: [],
      gestureStart: null,
      selectedPathId: initial.paths[0]?.id ?? null,
      selectedPause: null,
      selectedPauseObjectId: null,
      tool: 'move',
      hiddenPathIds: new Set<string>(),
      playing: true,
      view: null,

      edit: (change) => {
        const { document, gestureStart, undoStack, redoStack } = get()
        const next = change(document)
        if (sameScene(next, document)) return
        if (gestureStart !== null) {
          set({ document: next })
          return
        }
        const history = pushHistory({ undo: undoStack, redo: redoStack }, document)
        set({ document: next, undoStack: history.undo, redoStack: history.redo })
      },

      beginGesture: () => {
        if (get().gestureStart === null) set({ gestureStart: get().document })
      },

      endGesture: () => {
        const { gestureStart, document, undoStack, redoStack } = get()
        if (gestureStart === null) return
        if (sameScene(gestureStart, document)) {
          set({ gestureStart: null })
          return
        }
        const history = pushHistory({ undo: undoStack, redo: redoStack }, gestureStart)
        set({ gestureStart: null, undoStack: history.undo, redoStack: history.redo })
      },

      undo: () => {
        settle()
        const state = get()
        const step = undoHistory({ undo: state.undoStack, redo: state.redoStack }, state.document)
        if (!step) return
        set({ document: step.value, undoStack: step.history.undo, redoStack: step.history.redo, ...repairSelection(state, step.value) })
      },

      redo: () => {
        settle()
        const state = get()
        const step = redoHistory({ undo: state.undoStack, redo: state.redoStack }, state.document)
        if (!step) return
        set({ document: step.value, undoStack: step.history.undo, redoStack: step.history.redo, ...repairSelection(state, step.value) })
      },

      selectPath: (id) => set({ selectedPathId: id, selectedPause: null, selectedPauseObjectId: null }),

      selectPause: (selection) => {
        if (selection === null) {
          set({ selectedPause: null, selectedPauseObjectId: null })
          return
        }
        set({
          selectedPathId: selection.pathId,
          selectedPause: selection,
          selectedPauseObjectId: firstObjectId(get().document, selection.pathId),
        })
      },

      selectPauseObject: (id) => set({ selectedPauseObjectId: id }),
      setTool: (tool) => set({ tool }),

      toggleHidden: (pathId) => {
        const next = new Set(get().hiddenPathIds)
        if (!next.delete(pathId)) next.add(pathId)
        set({ hiddenPathIds: next })
      },

      setPlaying: (playing) => set({ playing }),
      setView: (view) => set({ view }),

      addFinishedPath: (path, objects = []) => {
        settle()
        const { document, undoStack, redoStack } = get()
        const next: Scene = { ...document, paths: [...document.paths, path], objects: [...document.objects, ...objects] }
        const history = pushHistory({ undo: undoStack, redo: redoStack }, document)
        set({
          document: next,
          undoStack: history.undo,
          redoStack: history.redo,
          selectedPathId: path.id,
          selectedPause: null,
          selectedPauseObjectId: null,
        })
      },
    }
  })
}
