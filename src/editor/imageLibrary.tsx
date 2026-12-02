import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { ImageStore, loadImageEntry } from '../render/imageStore'

type BitmapMaker = (blob: Blob) => Promise<{ width: number; height: number } & CanvasImageSource>

/**
 * The pictures of the open project: what the canvas draws (`store`) and a small address for each one that the panels can show
 * (`urlFor`). Pictures stay in the browser: nothing is uploaded; the address is a local `blob:` URL.
 */
export class ImageLibrary {
  readonly store = new ImageStore()
  private readonly urls = new Map<string, string>()
  /** The files the user's pictures came from, so a project file can carry them (Save project). */
  private readonly files = new Map<string, Blob>()
  private readonly listeners = new Set<() => void>()
  private counter = 0
  private current = 0

  constructor(private readonly make?: BitmapMaker) {}

  /** Changes every time a picture is added, so the screen knows to redraw. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  readonly version = (): number => this.current

  /** The file a picture of the user's came from, if it is in this library. */
  fileFor(imageId: string): Blob | null {
    return this.files.get(imageId) ?? null
  }

  urlFor(imageId: string): string | undefined {
    return this.urls.get(imageId)
  }

  /** Remembers the address of a picture that was added another way (the built-in sample). */
  setUrl(imageId: string, url: string): void {
    this.urls.set(imageId, url)
    this.bump()
  }

  /** A new id for a picture the user chose. */
  nextId(): string {
    this.counter += 1
    return `picture-${this.counter}`
  }

  /** Called with every picture the user adds (autosave keeps it, R11.3). */
  onAdded: ((id: string, file: Blob) => void) | null = null

  /** Decodes a file the user picked and stores it under a new id. Rejects when the file is not a picture. */
  async addFile(file: Blob, objectUrl: (blob: Blob) => string = (b) => URL.createObjectURL(b)): Promise<string> {
    if (!file.type.startsWith('image/')) throw new Error('not a picture')
    const entry = await loadImageEntry(file, this.make)
    const id = this.nextId()
    this.store.set(id, entry)
    this.urls.set(id, objectUrl(file))
    this.files.set(id, file)
    this.bump()
    this.onAdded?.(id, file)
    return id
  }

  /**
   * Puts back a saved picture under its own id (a reloaded project). New ids then start after it, so they never clash.
   * A file that cannot be decoded is left out (the placeholder shows).
   */
  async restoreFile(id: string, file: Blob, objectUrl: (blob: Blob) => string = (b) => URL.createObjectURL(b)): Promise<void> {
    const n = /^picture-(\d+)$/.exec(id)
    if (n) this.counter = Math.max(this.counter, Number(n[1]))
    try {
      this.store.set(id, await loadImageEntry(file, this.make))
      this.urls.set(id, objectUrl(file))
      this.files.set(id, file)
      this.bump()
    } catch {
      // left out
    }
  }

  private bump(): void {
    this.current += 1
    for (const l of this.listeners) l()
  }
}

const LibraryContext = createContext<ImageLibrary | null>(null)

export function ImageLibraryProvider({ library, children }: { library: ImageLibrary; children: ReactNode }) {
  return <LibraryContext.Provider value={library}>{children}</LibraryContext.Provider>
}

/** The project's pictures. Outside a provider (some small tests) each component gets its own empty library. */
export function useImageLibrary(): ImageLibrary {
  const provided = useContext(LibraryContext)
  const own = useMemo(() => new ImageLibrary(), [])
  return provided ?? own
}

/** Re-renders when a picture is added to the library. */
export function useLibraryVersion(library: ImageLibrary): number {
  return useSyncExternalStore(library.subscribe, library.version)
}
