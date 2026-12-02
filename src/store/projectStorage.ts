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
  /** Every saved project, by key (the shelf). */
  async allProjects(): Promise<{ keys: IDBValidKey[]; values: unknown[] }> {
    const s = await this.store(PROJECT, 'readonly')
    const keys = await request(s.getAllKeys())
    const values = await request((await this.store(PROJECT, 'readonly')).getAll())
    return { keys, values }
  }
  async getProject(key: string): Promise<unknown> {
    return request((await this.store(PROJECT, 'readonly')).get(key))
  }
  async putProject(key: string, project: SavedProject): Promise<void> {
    await request((await this.store(PROJECT, 'readwrite')).put(project, key))
  }
  /** Takes one project out, and the pictures whose keys `mine` picks. */
  async removeProject(key: string, mine: (imageKey: string) => boolean): Promise<void> {
    await request((await this.store(PROJECT, 'readwrite')).delete(key))
    const images = await this.store(IMAGES, 'readwrite')
    const keys = await request(images.getAllKeys())
    for (const k of keys) if (typeof k === 'string' && mine(k)) await request((await this.store(IMAGES, 'readwrite')).delete(k))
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

/**
 * Every project kept in this browser (James, 2 Dec: "Your projects" on the start page). Each project has its own saved data
 * and pictures, behind the same ProjectStorage the editor already saves through, so starting a new project never erases
 * another one. The project saved before this ("current") is kept as one of them.
 */
export interface ProjectShelf {
  /** The saved projects, most recently edited first. A broken one is left out. */
  list(): Promise<{ id: string; project: SavedProject }[]>
  /** The storage of one project (its data and its own pictures). */
  storage(id: string): ProjectStorage
  /** An id no project has yet. */
  newId(): string
  /** Forgets one project and its pictures. */
  remove(id: string): Promise<void>
}

/** The project from before projects had ids keeps this one; its pictures keep their old keys. */
export const LEGACY_ID = 'current'

const imageKey = (projectId: string, imageId: string) => (projectId === LEGACY_ID ? imageId : `${projectId}/${imageId}`)

let shelfCount = 0
const freshId = () => `project-${Date.now().toString(36)}-${(shelfCount += 1)}`

const newestFirst = (a: { project: SavedProject }, b: { project: SavedProject }) => (b.project.savedAt ?? 0) - (a.project.savedAt ?? 0)

/** A shelf in memory (tests, and browsers without IndexedDB). */
export class MemoryShelf implements ProjectShelf {
  readonly projects = new Map<string, SavedProject>()
  readonly images = new Map<string, Blob>()
  async list() {
    const out: { id: string; project: SavedProject }[] = []
    for (const [id, raw] of this.projects) {
      const project = readProject(JSON.parse(JSON.stringify(raw)))
      if (project) out.push({ id, project })
    }
    return out.sort(newestFirst)
  }
  newId() {
    return freshId()
  }
  async remove(id: string) {
    this.projects.delete(id)
    for (const key of [...this.images.keys()]) if (id === LEGACY_ID ? !key.includes('/') : key.startsWith(`${id}/`)) this.images.delete(key)
  }
  storage(id: string): ProjectStorage {
    return {
      loadProject: async () => {
        const p = this.projects.get(id)
        return p ? readProject(JSON.parse(JSON.stringify(p))) : null
      },
      saveProject: async (project) => {
        this.projects.set(id, JSON.parse(JSON.stringify(project)) as SavedProject)
      },
      loadImage: async (imageId) => this.images.get(imageKey(id, imageId)) ?? null,
      saveImage: async (imageId, blob) => {
        this.images.set(imageKey(id, imageId), blob)
      },
      clear: () => this.remove(id),
    }
  }
}

/** The shelf in the browser's own storage (IndexedDB): the same database as before, one entry per project. */
export class IndexedDbShelf implements ProjectShelf {
  private readonly db: IndexedDbStorage
  constructor(factory: IDBFactory = indexedDB) {
    this.db = new IndexedDbStorage(factory)
  }
  async list() {
    const { keys, values } = await this.db.allProjects()
    const out: { id: string; project: SavedProject }[] = []
    keys.forEach((key, i) => {
      const project = readProject(values[i])
      if (typeof key === 'string' && project) out.push({ id: key, project })
    })
    return out.sort(newestFirst)
  }
  newId() {
    return freshId()
  }
  async remove(id: string) {
    await this.db.removeProject(id, id === LEGACY_ID ? (key) => !key.includes('/') : (key) => key.startsWith(`${id}/`))
  }
  storage(id: string): ProjectStorage {
    return {
      loadProject: async () => readProject(await this.db.getProject(id)),
      saveProject: (project) => this.db.putProject(id, project),
      loadImage: (imageId) => this.db.loadImage(imageKey(id, imageId)),
      saveImage: (imageId, blob) => this.db.saveImage(imageKey(id, imageId), blob),
      clear: () => this.remove(id),
    }
  }
}

/** The app's shelf: IndexedDB when the browser has it, else memory (work is then kept only until the tab closes). */
export function appShelf(): ProjectShelf {
  try {
    if (typeof indexedDB !== 'undefined') return new IndexedDbShelf(indexedDB)
  } catch {
    // some private modes throw on access
  }
  return new MemoryShelf()
}

/** One storage seen as a shelf of at most one project (older callers and tests): a new project replaces it, as before. */
export function singleShelf(storage: ProjectStorage): ProjectShelf {
  return {
    list: async () => {
      const project = await storage.loadProject()
      return project ? [{ id: LEGACY_ID, project }] : []
    },
    storage: () => storage,
    newId: () => LEGACY_ID,
    remove: () => storage.clear(),
  }
}
