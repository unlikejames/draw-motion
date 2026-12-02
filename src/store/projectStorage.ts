import { imageIdsOf } from '../render/scene'
import type { Scene } from '../render/scene'
import type { EditorState, RestoredProject } from './editorStore'

/** The saved project (R11): every scene with its data, the scene on the canvas, and the project settings. No history, selection or zoom. */
export interface SavedProject {
  version: 1
  scenes: { id: string; name: string; scene: Scene; hiddenPathIds: string[] }[]
  currentSceneId: string
  moreOptionsOpen: boolean
  recentColours: string[]
  /** When it was last saved (ms since 1970), for "edited 5 min ago" on the start screen. Older saves have none. */
  savedAt?: number
}

/** Where the project and its pictures are kept (design §5). Pictures are files, by picture id. */
export interface ProjectStorage {
  loadProject(): Promise<SavedProject | null>
  saveProject(project: SavedProject): Promise<void>
  loadImage(id: string): Promise<Blob | null>
  saveImage(id: string, blob: Blob): Promise<void>
  /** Forgets the project and every picture (a new project replaces the saved one, R11.4). */
  clear(): Promise<void>
}

/** The toast shown once when the work cannot be saved (R11.5). */
export const CANT_SAVE = "Your work can't be saved in this browser"
/** At most this long after a change, the project is saved (R11.1). */
export const SAVE_DELAY_MS = 1000

/** The project as it is saved: the scene on the canvas written back into its slot. */
export function snapshotProject(state: Pick<EditorState, 'scenes' | 'currentSceneId' | 'document' | 'hiddenPathIds' | 'moreOptionsOpen' | 'recentColours'>): SavedProject {
  return {
    version: 1,
    scenes: state.scenes.map((slot) => {
      const onCanvas = slot.id === state.currentSceneId
      return {
        id: slot.id,
        name: slot.name,
        scene: onCanvas ? state.document : slot.document,
        hiddenPathIds: [...(onCanvas ? state.hiddenPathIds : slot.hiddenPathIds)],
      }
    }),
    currentSceneId: state.currentSceneId,
    moreOptionsOpen: state.moreOptionsOpen,
    recentColours: [...state.recentColours],
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** A saved project read back, checked enough to open safely; null when it is not one (a broken or old save is ignored). */
export function readProject(raw: unknown): SavedProject | null {
  if (!isObject(raw) || raw.version !== 1 || !Array.isArray(raw.scenes) || raw.scenes.length === 0) return null
  const scenes: SavedProject['scenes'] = []
  for (const s of raw.scenes) {
    if (!isObject(s) || typeof s.id !== 'string' || typeof s.name !== 'string' || !isObject(s.scene)) return null
    const scene = s.scene as Partial<Scene>
    if (typeof scene.width !== 'number' || typeof scene.height !== 'number' || !Array.isArray(scene.paths) || !Array.isArray(scene.objects)) return null
    const hidden = Array.isArray(s.hiddenPathIds) ? s.hiddenPathIds.filter((x): x is string => typeof x === 'string') : []
    scenes.push({ id: s.id, name: s.name, scene: s.scene as unknown as Scene, hiddenPathIds: hidden })
  }
  const current = typeof raw.currentSceneId === 'string' && scenes.some((s) => s.id === raw.currentSceneId) ? raw.currentSceneId : (scenes[0] as { id: string }).id
  const recent = Array.isArray(raw.recentColours) ? raw.recentColours.filter((c): c is string => typeof c === 'string').slice(0, 6) : []
  const project: SavedProject = { version: 1, scenes, currentSceneId: current, moreOptionsOpen: raw.moreOptionsOpen === true, recentColours: recent }
  if (typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt)) project.savedAt = raw.savedAt
  return project
}

/** The project stamped with the time it is saved. */
export function stamped(project: SavedProject, now: number): SavedProject {
  return { ...project, savedAt: now }
}

/** The scene shown for a saved project: the one that was on the canvas. */
export function savedCurrentScene(p: SavedProject): SavedProject['scenes'][number] {
  return p.scenes.find((s) => s.id === p.currentSceneId) ?? (p.scenes[0] as SavedProject['scenes'][number])
}

/** What the store needs to open it. */
export function toRestored(p: SavedProject): RestoredProject {
  return { scenes: p.scenes, currentSceneId: p.currentSceneId, moreOptionsOpen: p.moreOptionsOpen, recentColours: p.recentColours }
}

/** The picture ids a project uses. */
export function projectImageIds(p: SavedProject): string[] {
  return [...new Set(p.scenes.flatMap((s) => imageIdsOf(s.scene.objects)))]
}

/** A storage that lives in memory (tests, and the fallback when the browser has no IndexedDB). */
export class MemoryStorage implements ProjectStorage {
  project: SavedProject | null = null
  readonly images = new Map<string, Blob>()
  saves = 0
  async loadProject() {
    return this.project === null ? null : readProject(JSON.parse(JSON.stringify(this.project)))
  }
  async saveProject(project: SavedProject) {
    this.saves += 1
    this.project = JSON.parse(JSON.stringify(project)) as SavedProject
  }
  async loadImage(id: string) {
    return this.images.get(id) ?? null
  }
  async saveImage(id: string, blob: Blob) {
    this.images.set(id, blob)
  }
  async clear() {
    this.project = null
    this.images.clear()
  }
}

const DB = 'draw-motion'
const PROJECT = 'project'
const IMAGES = 'images'

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error ?? new Error('storage'))
  })
}

/** The browser's own storage (IndexedDB, R11.3): one project and its pictures. Nothing leaves the browser. */
export class IndexedDbStorage implements ProjectStorage {
  private db: Promise<IDBDatabase> | null = null
  constructor(private readonly factory: IDBFactory = indexedDB) {}

  private open(): Promise<IDBDatabase> {
    if (!this.db) {
      this.db = new Promise((resolve, reject) => {
        const r = this.factory.open(DB, 1)
        r.onupgradeneeded = () => {
          const db = r.result
          if (!db.objectStoreNames.contains(PROJECT)) db.createObjectStore(PROJECT)
          if (!db.objectStoreNames.contains(IMAGES)) db.createObjectStore(IMAGES)
        }
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error ?? new Error('storage'))
        r.onblocked = () => reject(new Error('storage blocked'))
      })
      this.db.catch(() => {
        this.db = null
      })
    }
    return this.db
  }

  private async store(name: string, mode: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await this.open()).transaction(name, mode).objectStore(name)
  }

  async loadProject() {
    return readProject(await request((await this.store(PROJECT, 'readonly')).get('current')))
  }
  async saveProject(project: SavedProject) {
    await request((await this.store(PROJECT, 'readwrite')).put(project, 'current'))
  }
  async loadImage(id: string) {
    const v: unknown = await request((await this.store(IMAGES, 'readonly')).get(id))
    return v instanceof Blob ? v : null
  }
  async saveImage(id: string, blob: Blob) {
    await request((await this.store(IMAGES, 'readwrite')).put(blob, id))
  }
  async clear() {
    await request((await this.store(PROJECT, 'readwrite')).clear())
    await request((await this.store(IMAGES, 'readwrite')).clear())
  }
}

/** The app's storage: IndexedDB when the browser has it, else memory (work is then kept only until the tab closes). */
export function appStorage(): { storage: ProjectStorage; persistent: boolean } {
  try {
    if (typeof indexedDB !== 'undefined') return { storage: new IndexedDbStorage(indexedDB), persistent: true }
  } catch {
    // some private modes throw on access
  }
  return { storage: new MemoryStorage(), persistent: false }
}
