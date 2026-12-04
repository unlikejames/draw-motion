import { createStore } from 'zustand/vanilla'
import type { StoreApi } from 'zustand/vanilla'
import type { Path, Point } from '../engine'
import { objectsOnPath } from '../render/scene'
import type { MotionObject, Scene } from '../render/scene'
import type { View } from '../editor/canvas/view'
import { pushHistory, redoHistory, undoHistory } from './history'
import { forgetPath } from './forgetPath'
import { addObject as addObjectEdit, removeObject as removeObjectEdit } from './objectEdits'
import { withRecent } from '../editor/colour'
import { sceneRow, viewAfterSwitch } from './sceneRow'

export type ToolId = 'move' | 'freehand'

/** The modes of a selected path. 'pausePoint' is pause mode ("Add a pause" in the Path panel); there is no sub-tool bar. */
export type SubToolId = 'pausePoint' | (string & Record<never, never>)

/** The line being drawn with Freehand. Never in undo. `straight` while Shift is held. */
export interface Draft {
  points: Point[]
  straight: boolean
}

/** A short message at the top of the editor. One at a time; a new one replaces the old. */
export interface Toast {
  id: number
  kind: 'error' | 'hint'
  text: string
  /** A button in the toast, e.g. Undo after a scene is deleted. */
  action?: { label: string; run: () => void }
}

/** A pause point on a path. `index` is its place in `path.pauses`. */
export interface PauseSelection {
  pathId: string
  index: number
}

/** Everything except the document. None of it goes into undo. */
export interface ViewState {
  selectedPathId: string | null
  /**
   * Every selected path (James, 2026-11-25: several at once). One id when a single path is selected (then it is also
   * `selectedPathId`); two or more is a group, and `selectedPathId` is null. Not in undo.
   */
  selectedPathIds: readonly string[]
  /** The selected object (Spec 4 task 5): its card shows instead of the Path panel; its path is `selectedPathId`. Not in undo. */
  selectedObjectId: string | null
  selectedPause: PauseSelection | null
  /** The object row the Pause point card edits. */
  selectedPauseObjectId: string | null
  tool: ToolId
  /** Layers hidden with the eye. Hiding and showing are undo steps (James, 2026-12-04); each undo snapshot remembers this set. */
  hiddenPathIds: ReadonlySet<string>
  playing: boolean
  /** Zoom and pan of the workspace. Null means "fit" (follows the window size). View state: not in undo, not in the export. */
  view: View | null
  draft: Draft | null
  subTool: SubToolId | null
  toast: Toast | null
  /** The Path panel's "More options" section is open. Kept for the whole project (all scenes), saved with it; not in undo. */
  moreOptionsOpen: boolean
  /** "Lines" by the zoom (James, 2 Dec): every path line hidden while editing (they are never in the video). Not saved. */
  linesHidden: boolean
  /**
   * Paths whose line still shows while "Lines" is off (James, 2026-12-04): their own "Show line while editing" switched on while
   * every other line is hidden. Not saved, not in undo.
   */
  linesKept: ReadonlySet<string>
  /** The text being typed into on the canvas (double-click, James 2 Dec): the canvas leaves it out while the editor shows it. */
  editingTextId: string | null
  /** The Custom colour picker's recent colours (R7b.6): newest first, at most 6. For the whole project, saved with it; not in undo. */
  recentColours: readonly string[]
}

/**
 * One scene of the project (Spec 4: scenes work like slides). The scene on the canvas lives in `document`, `undoStack`,
 * `redoStack` and `hiddenPathIds`; its slot is brought up to date whenever the canvas switches to another scene.
 */
export interface SceneSlot {
  id: string
  name: string
  document: Scene
  undo: readonly Scene[]
  redo: readonly Scene[]
  hiddenPathIds: ReadonlySet<string>
}

/** What a saved project gives back to the store (R11). */
export interface RestoredProject {
  scenes: readonly { id: string; name: string; scene: Scene; hiddenPathIds: readonly string[] }[]
  currentSceneId: string
  moreOptionsOpen: boolean
  recentColours: readonly string[]
}

/** A scene of the project as the app sees it: its id, its name and its data. */
export interface ProjectScene {
  id: string
  name: string
  scene: Scene
}

export interface EditorState extends ViewState {
  /** Every scene of the project, in order. The one on the canvas is `currentSceneId`. */
  scenes: readonly SceneSlot[]
  currentSceneId: string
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
  /** Takes a path out of the scene on the canvas and out of its undo and redo history, leaving no step behind (the tour's starter Arc). */
  forgetPath(id: string): void
  selectPath(id: string | null): void
  /** Shift-click: adds a path to the selection, or takes it out. */
  toggleSelectPath(id: string): void
  /** The selection rectangle and Cmd/Ctrl+A: exactly these paths (unknown ids are left out). */
  selectPaths(ids: readonly string[]): void
  /** Cmd/Ctrl+A: every visible path of the scene. */
  selectAllPaths(): void
  selectPause(selection: PauseSelection | null): void
  /** Selects an object and its path (R4.1); null goes back to the path's panel. Not an undo step. */
  selectObject(id: string | null): void
  /** Adds an object at the end of its path's train and selects it, as one undo step (R3.5). False when the path is full or missing. */
  addObject(object: MotionObject): boolean
  /** Removes an object (one undo step); if it was selected, its path's panel shows again (R3.6). */
  removeObject(id: string): void
  selectPauseObject(id: string | null): void
  setTool(tool: ToolId): void
  /** Hides or shows a layer. One undo step. */
  toggleHidden(pathId: string): void
  setPlaying(playing: boolean): void
  setView(view: View | null): void
  /**
   * A finished path (Freehand release, shape button) goes on top of the Motion Stack and becomes the selected path in the same
   * action; the tool becomes Move so it can be moved, resized and turned at once. One undo step.
   */
  addFinishedPath(path: Path, objects?: readonly MotionObject[]): void
  setDraft(draft: Draft | null): void
  /** Turns a sub-tool on, or off with null. Choosing the one that is on turns it off. */
  setSubTool(id: SubToolId | null): void
  setMoreOptionsOpen(open: boolean): void
  setLinesHidden(hidden: boolean): void
  /** While "Lines" is off: show this path's line anyway, or hide it again. */
  keepLine(pathId: string, keep: boolean): void
  setEditingText(id: string | null): void
  /** Puts a colour first in the recent colours (no repeats, at most 6). */
  addRecentColour(hex: string): void
  /**
   * Opens a saved project (R11.2): its scenes, the one that was on the canvas, "More options" and the recent colours. History,
   * selection and zoom start fresh (R11.6).
   */
  restoreProject(project: RestoredProject): void
  /** Shows a toast in place of any other one. Returns its id. */
  showToast(kind: Toast['kind'], text: string, action?: Toast['action']): number
  /** Closes the toast with this id (a later toast is left alone). */
  dismissToast(id: number): void
  /** Adds a scene after the one on the canvas and puts it on the canvas. Returns its id. Not an undo step. */
  addScene(scene: Scene, name?: string): string
  /** Puts another scene on the canvas: its own history, nothing selected, Fit. Not an undo step. */
  switchScene(id: string): void
  renameScene(id: string, name: string): void
  /**
   * Takes a scene out of the project (James, 2 Dec); never the last one. If it was on the canvas, the scene before it (or
   * after, for the first) takes its place. Not an undo step: `restoreScene` puts it back where it was, history and all.
   */
  deleteScene(id: string): boolean
  /** Puts the last deleted scene back in its place and on the canvas. False when there is none. */
  restoreScene(): boolean
  /** Every scene with its latest data (the one on the canvas included), for autosave and the scene picker. */
  projectScenes(): ProjectScene[]
}

export type EditorStore = EditorState & EditorActions
export type EditorStoreApi = StoreApi<EditorStore>

/** True when two scenes hold the same data. Edit functions return the same object when nothing changed. */
/** The top path that is a real line (not one made for an object on the spot): what a fresh scene starts with selected. */
function firstRealPath(paths: readonly { id: string; spot?: boolean }[]): string | null {
  return paths.find((p) => !p.spot)?.id ?? null
}

export function sameScene(a: Scene, b: Scene): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}

function firstObjectId(scene: Scene, pathId: string): string | null {
  return objectsOnPath(scene, pathId)[0]?.id ?? null
}

type SelectionFields = Pick<ViewState, 'selectedPathId' | 'selectedPathIds' | 'selectedObjectId' | 'selectedPause' | 'selectedPauseObjectId'>

/** The selection fields for one path (or none). */
export function onePath(id: string | null): Pick<ViewState, 'selectedPathId' | 'selectedPathIds' | 'selectedObjectId'> {
  return { selectedPathId: id, selectedPathIds: id === null ? [] : [id], selectedObjectId: null }
}

/** The selection fields for any number of paths: one is a single selection, two or more a group. */
export function somePaths(ids: readonly string[]): Pick<ViewState, 'selectedPathId' | 'selectedPathIds' | 'selectedObjectId'> {
  const unique = [...new Set(ids)]
  return unique.length === 1 ? onePath(unique[0] as string) : { selectedPathId: null, selectedPathIds: unique, selectedObjectId: null }
}

/**
 * Which layers were hidden when each undo snapshot was taken (James, 2026-12-04): hiding and showing a layer is an undo step
 * too, so undo and redo bring the eyes back with the scene.
 */
const hiddenAt = new WeakMap<Scene, ReadonlySet<string>>()

/** `scene` for the undo or redo list, remembering which layers were hidden at that moment (a copy only when it already stands for another moment). */
function snapshot(scene: Scene, hidden: ReadonlySet<string>): Scene {
  const known = hiddenAt.get(scene)
  const same = known !== undefined && known.size === hidden.size && [...known].every((id) => hidden.has(id))
  const entry = known === undefined || same ? scene : { ...scene }
  hiddenAt.set(entry, hidden)
  return entry
}

/** The hidden layers to show with a scene taken back from the undo or redo list. */
function hiddenFor(scene: Scene, fallback: ReadonlySet<string>): ReadonlySet<string> {
  return hiddenAt.get(scene) ?? fallback
}

/** Keeps the selection true after the document changed under it (undo, redo). */
function repairSelection(view: ViewState, scene: Scene): SelectionFields {
  const object = view.selectedObjectId === null ? undefined : scene.objects.find((o) => o.id === view.selectedObjectId)
  if (object) return { ...onePath(object.pathId), selectedObjectId: object.id, selectedPause: null, selectedPauseObjectId: null }
  if (view.selectedPathIds.length > 1) {
    const still = view.selectedPathIds.filter((id) => scene.paths.some((p) => p.id === id))
    if (still.length > 1) return { ...somePaths(still), selectedPause: null, selectedPauseObjectId: null }
    if (still.length === 1) return { ...onePath(still[0] as string), selectedPause: null, selectedPauseObjectId: null }
  }
  const keepPath = view.selectedPathId !== null && scene.paths.some((p) => p.id === view.selectedPathId)
  const pathId = keepPath ? view.selectedPathId : firstRealPath(scene.paths)
  const pause = view.selectedPause
  const path = pause ? scene.paths.find((p) => p.id === pause.pathId) : undefined
  if (!pause || !path || pause.index >= path.pauses.length) {
    return { ...onePath(pathId), selectedPause: null, selectedPauseObjectId: null }
  }
  const objectId = view.selectedPauseObjectId
  const stillThere = objectId !== null && objectsOnPath(scene, pause.pathId).some((o) => o.id === objectId)
  return {
    ...onePath(pause.pathId),
    selectedPause: pause,
    selectedPauseObjectId: stillThere ? objectId : firstObjectId(scene, pause.pathId),
  }
}

/**
 * The one name a scene shows everywhere: the Export list, the label above the canvas, the exported file names (James,
 * 2026-11-27). A renamed scene shows only its own name ("James"); one never renamed keeps its "Scene <n>". A blank name,
 * which the store never keeps, falls back to "Scene <n>" by its place.
 */
export function sceneDisplayName(name: string, index: number): string {
  return name.trim() || `Scene ${index + 1}`
}

/** The first free "Scene <n>" name. */
export function nextSceneName(slots: readonly { name: string }[]): string {
  const used = new Set(slots.map((s) => s.name))
  let n = slots.length + 1
  while (used.has(`Scene ${n}`)) n++
  return `Scene ${n}`
}

export function createEditorStore(initial: Scene, options: { sceneId?: string; sceneName?: string } = {}): EditorStoreApi {
  let toastCount = 0
  let sceneCount = 1
  let deleted: { slot: SceneSlot; index: number } | null = null
  /** The blank scene put in when the last scene was deleted, until Undo or another delete. */
  let standIn: string | null = null
  const firstId = options.sceneId ?? 'scene-1'
  return createStore<EditorStore>()((set, get) => {
    /** Ends a drag first, so undo and redo never act in the middle of one. */
    const settle = () => {
      if (get().gestureStart !== null) get().endGesture()
    }
    /** The slot list with the scene on the canvas written back into its slot. */
    const syncedSlots = (): SceneSlot[] => {
      const st = get()
      return st.scenes.map((slot) =>
        slot.id === st.currentSceneId ? { ...slot, document: st.document, undo: st.undoStack, redo: st.redoStack, hiddenPathIds: st.hiddenPathIds } : slot,
      )
    }
    const onCanvas = (slot: SceneSlot) => ({
      currentSceneId: slot.id,
      document: slot.document,
      undoStack: slot.undo,
      redoStack: slot.redo,
      hiddenPathIds: slot.hiddenPathIds,
      gestureStart: null,
      ...onePath(null),
      selectedPause: null,
      selectedPauseObjectId: null,
      subTool: null,
      draft: null,
      view: null,
    })
    return {
      scenes: [{ id: firstId, name: options.sceneName ?? 'Scene 1', document: initial, undo: [], redo: [], hiddenPathIds: new Set<string>() }],
      currentSceneId: firstId,
      document: initial,
      undoStack: [],
      redoStack: [],
      gestureStart: null,
      ...onePath(firstRealPath(initial.paths)),
      selectedPause: null,
      selectedPauseObjectId: null,
      tool: 'move',
      hiddenPathIds: new Set<string>(),
      playing: true,
      view: null,
      draft: null,
      subTool: null,
      toast: null,
      moreOptionsOpen: false,
      linesHidden: false,
      linesKept: new Set<string>(),
      editingTextId: null,
      recentColours: [],

      edit: (change) => {
        const { document, gestureStart, undoStack, redoStack, hiddenPathIds } = get()
        const next = change(document)
        if (sameScene(next, document)) return
        if (gestureStart !== null) {
          set({ document: next })
          return
        }
        const history = pushHistory({ undo: undoStack, redo: redoStack }, snapshot(document, hiddenPathIds))
        set({ document: next, undoStack: history.undo, redoStack: history.redo })
      },

      beginGesture: () => {
        if (get().gestureStart === null) set({ gestureStart: get().document })
      },

      endGesture: () => {
        const { gestureStart, document, undoStack, redoStack, hiddenPathIds } = get()
        if (gestureStart === null) return
        if (sameScene(gestureStart, document)) {
          set({ gestureStart: null })
          return
        }
        const history = pushHistory({ undo: undoStack, redo: redoStack }, snapshot(gestureStart, hiddenPathIds))
        set({ gestureStart: null, undoStack: history.undo, redoStack: history.redo })
      },

      undo: () => {
        settle()
        const state = get()
        const step = undoHistory({ undo: state.undoStack, redo: state.redoStack }, snapshot(state.document, state.hiddenPathIds))
        if (!step) return
        set({
          document: step.value,
          hiddenPathIds: hiddenFor(step.value, state.hiddenPathIds),
          undoStack: step.history.undo,
          redoStack: step.history.redo,
          ...repairSelection(state, step.value),
        })
      },

      forgetPath: (id) => {
        settle()
        const state = get()
        if (!state.document.paths.some((p) => p.id === id) && !state.undoStack.some((s) => s.paths.some((p) => p.id === id))) return
        const next = forgetPath({ document: state.document, undo: state.undoStack, redo: state.redoStack }, id)
        set({ document: next.document, undoStack: next.undo, redoStack: next.redo, ...repairSelection(state, next.document) })
      },

      redo: () => {
        settle()
        const state = get()
        const step = redoHistory({ undo: state.undoStack, redo: state.redoStack }, snapshot(state.document, state.hiddenPathIds))
        if (!step) return
        set({
          document: step.value,
          hiddenPathIds: hiddenFor(step.value, state.hiddenPathIds),
          undoStack: step.history.undo,
          redoStack: step.history.redo,
          ...repairSelection(state, step.value),
        })
      },

      selectPath: (id) => {
        // a path made for one object on the spot stands for that object: selecting it selects the object
        const spotObject = id === null || !get().document.paths.find((p) => p.id === id)?.spot ? undefined : get().document.objects.find((o) => o.pathId === id)
        if (spotObject) {
          set({ ...onePath(id), selectedObjectId: spotObject.id, selectedPause: null, selectedPauseObjectId: null, subTool: null })
          return
        }
        if (id === get().selectedPathId && get().selectedPathIds.length <= 1) {
          set({ selectedPause: null, selectedPauseObjectId: null, selectedObjectId: null })
          return
        }
        set({ ...onePath(id), selectedPause: null, selectedPauseObjectId: null, subTool: null })
      },

      toggleSelectPath: (id) => {
        const ids = get().selectedPathIds
        const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
        set({ ...somePaths(next), selectedPause: null, selectedPauseObjectId: null, subTool: null })
      },

      selectPaths: (ids) => {
        const known = ids.filter((id) => get().document.paths.some((p) => p.id === id))
        set({ ...somePaths(known), selectedPause: null, selectedPauseObjectId: null, subTool: null })
      },

      selectAllPaths: () => get().selectPaths(get().document.paths.filter((p) => !get().hiddenPathIds.has(p.id)).map((p) => p.id)),

      selectObject: (id) => {
        if (id === null) {
          set({ selectedObjectId: null })
          return
        }
        const object = get().document.objects.find((o) => o.id === id)
        if (!object) return
        set({ ...onePath(object.pathId), selectedObjectId: id, selectedPause: null, selectedPauseObjectId: null, subTool: null })
      },

      addObject: (object) => {
        const before = get().document
        get().edit(addObjectEdit(object))
        if (get().document === before) return false
        get().selectObject(object.id)
        return true
      },

      removeObject: (id) => {
        get().edit(removeObjectEdit(id))
        if (get().selectedObjectId === id) set({ selectedObjectId: null })
      },

      selectPause: (selection) => {
        if (selection === null) {
          set({ selectedPause: null, selectedPauseObjectId: null })
          return
        }
        set({
          ...onePath(selection.pathId),
          selectedPause: selection,
          selectedPauseObjectId: firstObjectId(get().document, selection.pathId),
        })
      },

      selectPauseObject: (id) => set({ selectedPauseObjectId: id }),
      setTool: (tool) => {
        if (tool !== get().tool) set({ tool, subTool: null, draft: null })
      },

      toggleHidden: (pathId) => {
        // one undo step (James, 2026-12-04): undo shows or hides the layer again
        settle()
        const { document, undoStack, redoStack, hiddenPathIds } = get()
        const next = new Set(hiddenPathIds)
        if (!next.delete(pathId)) next.add(pathId)
        const history = pushHistory({ undo: undoStack, redo: redoStack }, snapshot(document, hiddenPathIds))
        set({ hiddenPathIds: next, undoStack: history.undo, redoStack: history.redo })
      },

      setPlaying: (playing) => set({ playing }),
      setView: (view) => set({ view }),

      addFinishedPath: (path, objects = []) => {
        settle()
        const { document, undoStack, redoStack, hiddenPathIds } = get()
        const next: Scene = { ...document, paths: [path, ...document.paths], objects: [...document.objects, ...objects] }
        const history = pushHistory({ undo: undoStack, redo: redoStack }, snapshot(document, hiddenPathIds))
        set({
          document: next,
          undoStack: history.undo,
          redoStack: history.redo,
          ...onePath(path.id),
          selectedPause: null,
          selectedPauseObjectId: null,
              subTool: null,
          draft: null,
          tool: 'move',
        })
      },

      setDraft: (draft) => set({ draft }),

      setMoreOptionsOpen: (open) => set({ moreOptionsOpen: open }),

      setLinesHidden: (hidden) => set({ linesHidden: hidden, linesKept: new Set<string>() }),
      keepLine: (pathId, keep) => {
        const next = new Set(get().linesKept)
        if (keep) next.add(pathId)
        else next.delete(pathId)
        set({ linesKept: next })
      },
      setEditingText: (id) => set({ editingTextId: id }),

      addRecentColour: (hex) => set({ recentColours: withRecent(get().recentColours, hex) }),

      restoreProject: (project) => {
        const slots: SceneSlot[] = project.scenes.map((s) => ({ id: s.id, name: s.name, document: s.scene, undo: [], redo: [], hiddenPathIds: new Set(s.hiddenPathIds) }))
        const slot = slots.find((s) => s.id === project.currentSceneId) ?? slots[0]
        if (!slot) return
        settle()
        set({
          scenes: slots,
          ...onCanvas(slot),
          ...onePath(firstRealPath(slot.document.paths)),
          moreOptionsOpen: project.moreOptionsOpen,
          recentColours: project.recentColours.slice(0, 6),
        })
      },

      setSubTool: (id) => {
        const next = id === get().subTool ? null : id
        set({ subTool: next })
      },

      showToast: (kind, text, action) => {
        toastCount += 1
        set({ toast: action ? { id: toastCount, kind, text, action } : { id: toastCount, kind, text } })
        return toastCount
      },

      dismissToast: (id) => {
        if (get().toast?.id === id) set({ toast: null })
      },

      addScene: (scene, name) => {
        settle()
        const slots = syncedSlots()
        const used = new Set(slots.map((s) => s.id))
        let id = ''
        do {
          sceneCount += 1
          id = `scene-${sceneCount}`
        } while (used.has(id))
        const slot: SceneSlot = { id, name: name?.trim() || nextSceneName(slots), document: scene, undo: [], redo: [], hiddenPathIds: new Set<string>() }
        // scenes sit side by side (Figma 324:6125): a new one goes to the right of the last; Fit (view null) shows it
        const next = [...slots, slot]
        set({ scenes: next, ...onCanvas(slot) })
        return id
      },

      switchScene: (id) => {
        const from = get().currentSceneId
        if (id === from) return
        settle()
        const slots = syncedSlots()
        const slot = slots.find((s) => s.id === id)
        if (!slot) return
        // the row stays where it is on screen: the view moves to the new active scene by its offset (Fit stays Fit)
        const view = get().view
        const row = sceneRow(slots.map((s) => ({ id: s.id, width: s.document.width, height: s.document.height })))
        set({ scenes: slots, ...onCanvas(slot), view: view ? viewAfterSwitch(row, from, id, view) : null })
      },

      renameScene: (id, name) => {
        const clean = name.trim().slice(0, 40)
        if (!clean) return
        set({ scenes: get().scenes.map((s) => (s.id === id ? { ...s, name: clean } : s)) })
      },

      deleteScene: (id) => {
        settle()
        const slots = syncedSlots()
        const index = slots.findIndex((s) => s.id === id)
        const slot = slots[index]
        if (!slot) return false
        deleted = { slot, index }
        // any scene can go, the last one too (James, 3 Dec): a blank scene of the same size takes its place, since the
        // editor always shows one; Undo brings the deleted one back
        if (slots.length === 1) {
          let fresh = ''
          do {
            sceneCount += 1
            fresh = `scene-${sceneCount}`
          } while (fresh === id)
          const blank: SceneSlot = {
            id: fresh,
            name: 'Scene 1',
            document: { width: slot.document.width, height: slot.document.height, background: '#FFFFFF', paths: [], objects: [] },
            undo: [],
            redo: [],
            hiddenPathIds: new Set<string>(),
          }
          standIn = fresh
          set({ scenes: [blank], ...onCanvas(blank) })
          return true
        }
        const rest = slots.filter((s) => s.id !== id)
        if (get().currentSceneId !== id) {
          set({ scenes: rest })
          return true
        }
        const next = rest[Math.max(0, index - 1)] ?? rest[0]
        if (!next) return false
        set({ scenes: rest, ...onCanvas(next) })
        return true
      },

      restoreScene: () => {
        if (!deleted) return false
        settle()
        const { slot, index } = deleted
        deleted = null
        // the blank stand-in for a deleted last scene goes away again if nothing was put on it
        const isUntouchedStandIn = (x: SceneSlot) => x.document.paths.length === 0 && x.document.objects.length === 0 && x.undo.length === 0
        let slots = syncedSlots().filter((s) => s.id !== slot.id)
        if (slots.length === 1 && slots[0] && isUntouchedStandIn(slots[0]) && standIn === slots[0].id) slots = []
        standIn = null
        slots.splice(Math.min(index, slots.length), 0, slot)
        set({ scenes: slots, ...onCanvas(slot) })
        return true
      },

      projectScenes: () => syncedSlots().map((s) => ({ id: s.id, name: s.name, scene: s.document })),
    }
  })
}
