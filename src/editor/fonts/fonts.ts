import type { Scene } from '../../render/scene'

/** A Google Fonts family and its upright weights. */
export type FontFamily = readonly [name: string, weights: readonly number[]]

/** The Popular section of the Font menu (R5.6, Figma 258:5828), in this order. */
export const POPULAR_FONTS: readonly FontFamily[] = [
  ['Inter', [100, 200, 300, 400, 500, 600, 700, 800, 900]],
  ['Poppins', [100, 200, 300, 400, 500, 600, 700, 800, 900]],
  ['Bebas Neue', [400]],
  ['Playfair Display', [400, 500, 600, 700, 800, 900]],
  ['Pacifico', [400]],
]

/** The bundled family list (R5.7: no API key). Loaded only when the Font menu first opens, so it stays out of the first page. */
export async function loadFamilyList(): Promise<readonly FontFamily[]> {
  const data = (await import('./googleFonts.json')).default as unknown as { families: FontFamily[] }
  return data.families
}

/** A family's weights: from the Popular list at once, else from the bundled list. Null for a name Google Fonts does not have. */
export async function findWeights(family: string): Promise<readonly number[] | null> {
  const popular = POPULAR_FONTS.find(([name]) => name === family)
  if (popular) return popular[1]
  const list = await loadFamilyList()
  return list.find(([name]) => name === family)?.[1] ?? null
}

/** Families whose name contains the search, ignoring case and spaces at the ends; alphabetical as given. */
export function searchFamilies(list: readonly FontFamily[], query: string): FontFamily[] {
  const q = query.trim().toLowerCase()
  return q ? list.filter(([name]) => name.toLowerCase().includes(q)) : [...list]
}

/** The weight B uses for a family: 700 when it has it, else its heaviest. */
export function boldWeight(weights: readonly number[]): number {
  return weights.includes(700) ? 700 : Math.max(...weights, 400)
}

/** The plain weight: 400 when it has it, else its lightest above 400 or its heaviest. */
export function regularWeight(weights: readonly number[]): number {
  if (weights.includes(400)) return 400
  const above = weights.filter((w) => w > 400)
  return above.length ? Math.min(...above) : Math.max(...weights, 400)
}

/** True when B can do anything: the family has more than one weight (R5.9: Bebas Neue and Pacifico have one). */
export function canBold(weights: readonly number[]): boolean {
  return new Set(weights).size > 1
}

/** The weight to keep after picking another family: bold stays bold if it can, else the plain weight. */
export function weightAfterSwitch(weight: number, weights: readonly number[]): number {
  if (!canBold(weights)) return weights[0] ?? 400
  return weight >= 600 ? boldWeight(weights) : regularWeight(weights)
}

/** The Google Fonts stylesheet for one family, every weight it has, `display=swap`. */
export function fontCssUrl(family: string, weights: readonly number[]): string {
  const name = encodeURIComponent(family).replace(/%20/g, '+')
  const list = [...new Set(weights)].sort((a, b) => a - b).join(';')
  return `https://fonts.googleapis.com/css2?family=${name}:wght@${list}&display=swap`
}

/** How long a font may take to load before it counts as missing (offline). */
export const FONT_TIMEOUT_MS = 8000

export interface FontEnv {
  /** Adds the stylesheet link once. */
  addStylesheet(url: string): void
  /** Resolves true when a face for this CSS font string is ready. */
  load(font: string): Promise<boolean>
}

const browserEnv = (): FontEnv => ({
  addStylesheet(url) {
    if (document.querySelector(`link[data-font-url="${CSS.escape(url)}"]`)) return
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = url
    link.dataset.fontUrl = url
    document.head.appendChild(link)
  },
  async load(font) {
    if (!('fonts' in document)) return false
    const faces = await document.fonts.load(font)
    return faces.length > 0
  },
})

/**
 * The project's fonts: each family is fetched from Google Fonts only when it is chosen or shown (R5.7). Inter is bundled and
 * never fetched. Listeners hear when a font has loaded, so the canvas and the menu draw again.
 */
export class FontLibrary {
  private readonly state = new Map<string, Promise<boolean>>()
  private readonly ready = new Set<string>(['Inter'])
  private readonly listeners = new Set<() => void>()
  private current = 0

  constructor(
    private readonly env: FontEnv | null = typeof document === 'undefined' ? null : browserEnv(),
    /** The weights a family has (Google Fonts refuses a stylesheet that asks for a weight the family lacks). */
    private readonly weightsOf: (family: string) => Promise<readonly number[] | null> = findWeights,
  ) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  readonly version = (): number => this.current

  isReady(family: string): boolean {
    return this.ready.has(family)
  }

  /** Starts loading a family (once). Resolves false when it cannot load in time (offline): the text is drawn in Inter. */
  load(family: string): Promise<boolean> {
    if (this.ready.has(family)) return Promise.resolve(true)
    const known = this.state.get(family)
    if (known) return known
    const env = this.env
    if (!env) return Promise.resolve(false)
    const attempt = (async () => {
      try {
        const weights = await this.weightsOf(family)
        if (!weights || weights.length === 0) return false
        env.addStylesheet(fontCssUrl(family, weights))
        const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), FONT_TIMEOUT_MS))
        const ok = await Promise.race([env.load(`${regularWeight(weights)} 16px "${family}"`), timeout])
        if (ok) {
          this.ready.add(family)
          this.current += 1
          for (const l of this.listeners) l()
        }
        return ok
      } catch {
        return false
      }
    })()
    this.state.set(family, attempt)
    return attempt
  }
}

/** Every text font a scene uses (Inter left out: it is bundled). */
export function fontsInScene(scene: Scene): string[] {
  const names = new Set<string>()
  for (const o of scene.objects) if (o.kind === 'text' && o.fontFamily && o.fontFamily !== 'Inter') names.add(o.fontFamily)
  return [...names].sort()
}

/**
 * Before an export (R5.10): waits until every font the scenes use has loaded. Returns the families that could not load;
 * their text is drawn in Inter and the export window says so (task 16).
 */
export async function waitForFonts(library: FontLibrary, scenes: readonly Scene[]): Promise<string[]> {
  const families = [...new Set(scenes.flatMap(fontsInScene))]
  const results = await Promise.all(families.map((f) => library.load(f)))
  return families.filter((_, i) => !results[i])
}
