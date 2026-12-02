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
  const sorted = [...new Set(weights)].sort((a, b) => a - b)
  if (ITALIC_FAMILIES.has(family)) {
    // the upright and the italic faces in one stylesheet (the templates' headlines mix them)
    const pairs = [...sorted.map((w) => `0,${w}`), ...sorted.map((w) => `1,${w}`)].join(';')
    return `https://fonts.googleapis.com/css2?family=${name}:ital,wght@${pairs}&display=swap`
  }
  return `https://fonts.googleapis.com/css2?family=${name}:wght@${sorted.join(';')}&display=swap`
}

/** Families whose italic is loaded too (each has an italic for every weight it has): the templates' serifs. */
export const ITALIC_FAMILIES: ReadonlySet<string> = new Set(['DM Serif Display', 'Playfair Display', 'Instrument Serif'])

/** How long a font may take to load before it counts as missing (offline). */
export const FONT_TIMEOUT_MS = 8000

export interface FontEnv {
  /** Adds the stylesheet link once; resolves when its @font-face rules are in (or it failed). */
  addStylesheet(url: string): void | Promise<void>
  /** Resolves true when a face for this CSS font string is ready. */
  load(font: string): Promise<boolean>
}

/** The font stylesheets added so far, each with the promise of its rules being in. */
const stylesheets = new Map<string, Promise<void>>()

const browserEnv = (): FontEnv => ({
  addStylesheet(url) {
    const known = stylesheets.get(url)
    if (known) return known
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = url
    link.dataset.fontUrl = url
    // document.fonts.load finds no face until the @font-face rules have arrived, so the load waits for them
    // (never longer than the font timeout, and not at all where there is no font loading, as in tests)
    const ready = !('fonts' in document)
      ? Promise.resolve()
      : new Promise<void>((resolve) => {
          link.onload = () => resolve()
          link.onerror = () => resolve()
          setTimeout(resolve, FONT_TIMEOUT_MS)
        })
    stylesheets.set(url, ready)
    document.head.appendChild(link)
    return ready
  },
  async load(font) {
    if (!('fonts' in document)) return false
    const faces = await document.fonts.load(font)
    return faces.length > 0
  },
})

/** "All fonts" rows load their look this many at a time (James, 2026-11-26). */
export const PREVIEW_BATCH = 10
/** A row must stay in view this long before its look is fetched, so rows scrolled past quickly are skipped. */
export const PREVIEW_SETTLE_MS = 150

/** The family name a menu preview is registered under, so it never mixes with the real font used on the scene. */
export function previewFamily(name: string): string {
  return `DM Preview ${name.replace(/["\\]/g, '')}`
}

/**
 * One Google Fonts request for a batch of menu rows. `text=` asks only for the letters of their names, so each file is tiny
 * (Google Fonts "text" parameter). A family without a 400 weight asks for its lightest one.
 */
export function previewCssUrl(batch: readonly FontFamily[]): string {
  const letters = [...new Set(batch.map(([name]) => name).join(''))].sort().join('')
  const families = batch.map(([name, weights]) => {
    const n = encodeURIComponent(name).replace(/%20/g, '+')
    return weights.length === 0 || weights.includes(400) ? `family=${n}` : `family=${n}:wght@${Math.min(...weights)}`
  })
  return `https://fonts.googleapis.com/css2?${families.join('&')}&text=${encodeURIComponent(letters)}&display=swap`
}

/** The font files in a Google Fonts stylesheet: family and address. Only https://fonts.gstatic.com/ files are kept. */
export function parseFaces(css: string): { family: string; url: string }[] {
  const faces: { family: string; url: string }[] = []
  for (const block of css.match(/@font-face\s*{[^}]*}/g) ?? []) {
    const family = /font-family:\s*['"]?([^;'"]+)['"]?\s*;/.exec(block)?.[1]?.trim()
    const url = /src:\s*url\(\s*['"]?([^)'"]+)['"]?\s*\)/.exec(block)?.[1]
    if (family && url && url.startsWith('https://fonts.gstatic.com/')) faces.push({ family, url })
  }
  return faces
}

export interface PreviewEnv {
  /** The stylesheet's text. Throws when offline or refused. */
  fetchCss(url: string): Promise<string>
  /** Registers one small font file under `family`. Resolves false or throws when it fails. */
  addFace(family: string, url: string): Promise<boolean>
}

const browserPreviewEnv = (): PreviewEnv | null =>
  typeof FontFace === 'undefined' || typeof fetch === 'undefined' || typeof document === 'undefined'
    ? null
    : {
        async fetchCss(url) {
          const res = await fetch(url)
          if (!res.ok) throw new Error(`font css ${res.status}`)
          return res.text()
        },
        async addFace(family, url) {
          const face = new FontFace(family, `url(${JSON.stringify(url)})`)
          await face.load()
          document.fonts.add(face)
          return true
        },
      }

/**
 * The looks of the "All fonts" rows (James, 2026-11-26): fetched in batches of up to 10, only the letters of each name. A
 * family is asked for once; a failure (offline, refused) keeps that row in Inter. Listeners hear when a batch arrives.
 */
export class FontPreviews {
  private readonly ready = new Set<string>()
  private readonly asked = new Set<string>()
  private readonly listeners = new Set<() => void>()
  private current = 0

  constructor(private readonly env: PreviewEnv | null = browserPreviewEnv()) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  readonly version = (): number => this.current

  /** True once the row's own look has arrived. */
  isReady(name: string): boolean {
    return this.ready.has(name)
  }

  /** True once the row was asked for (loaded, failed or on its way): it is never asked again. */
  wasAsked(name: string): boolean {
    return this.asked.has(name)
  }

  /** Fetches the first 10 of these that were not asked for yet, in one request. */
  async loadBatch(rows: readonly FontFamily[]): Promise<void> {
    const env = this.env
    const batch = rows.filter(([name]) => !this.asked.has(name)).slice(0, PREVIEW_BATCH)
    if (!env || batch.length === 0) return
    for (const [name] of batch) this.asked.add(name)
    try {
      const wanted = new Set(batch.map(([name]) => name))
      const faces = parseFaces(await env.fetchCss(previewCssUrl(batch))).filter((f) => wanted.has(f.family))
      const done = await Promise.all(faces.map((f) => env.addFace(previewFamily(f.family), f.url).then((ok) => (ok ? f.family : null), () => null)))
      let changed = false
      for (const name of done) {
        if (name && !this.ready.has(name)) {
          this.ready.add(name)
          changed = true
        }
      }
      if (changed) {
        this.current += 1
        for (const l of this.listeners) l()
      }
    } catch {
      // offline or refused: these rows stay in Inter
    }
  }
}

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
    /** The "All fonts" row looks (letters only). Separate from the full fonts the scene uses. */
    readonly previews: FontPreviews = new FontPreviews(env === null ? null : undefined),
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
        await env.addStylesheet(fontCssUrl(family, weights))
        const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), FONT_TIMEOUT_MS))
        const faces = [env.load(`${regularWeight(weights)} 16px "${family}"`)]
        if (ITALIC_FAMILIES.has(family)) faces.push(env.load(`italic ${regularWeight(weights)} 16px "${family}"`))
        const loaded = Promise.all(faces).then((all) => all[0] === true)
        const markReady = () => {
          if (this.ready.has(family)) return
          this.ready.add(family)
          this.current += 1
          for (const l of this.listeners) l()
        }
        const ok = await Promise.race([loaded, timeout])
        if (ok) markReady()
        // too slow for now (drawn in Inter meanwhile), but when it does arrive, everything redraws in it
        else void loaded.then((late) => late && markReady(), () => undefined)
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
  const walk = (list: readonly Scene['objects'][number][]) => {
    for (const o of list) {
      if (o.kind === 'text' && o.fontFamily && o.fontFamily !== 'Inter') names.add(o.fontFamily)
      else if (o.kind === 'group') walk(o.children)
    }
  }
  walk(scene.objects)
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
