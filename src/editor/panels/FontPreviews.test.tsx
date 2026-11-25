// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makePath } from '../../engine/testHelpers'
import type { MotionObject, Scene } from '../../render/scene'
import { EditorStoreProvider } from '../../store/StoreContext'
import { createEditorStore } from '../../store/editorStore'
import editorCss from '../editor.css?raw'
import { FontLibraryProvider } from '../fonts/FontContext'
import { FontLibrary, FontPreviews, PREVIEW_SETTLE_MS, parseFaces, previewCssUrl, previewFamily } from '../fonts/fonts'
import type { FontEnv, PreviewEnv } from '../fonts/fonts'
import { RightPanel } from './RightPanel'

/** A stand-in for IntersectionObserver: the test says which rows come into view or leave. */
class FakeObserver {
  static last: FakeObserver | null = null
  readonly watched = new Set<Element>()
  constructor(private readonly callback: IntersectionObserverCallback) {
    FakeObserver.last = this
  }
  observe(el: Element) {
    this.watched.add(el)
  }
  unobserve(el: Element) {
    this.watched.delete(el)
  }
  disconnect() {
    this.watched.clear()
  }
  takeRecords() {
    return []
  }
  /** Rows with these names come into view (true) or leave it (false). */
  show(names: readonly string[], inView = true) {
    const els = [...this.watched].filter((el) => names.includes((el as HTMLElement).dataset.fontRow ?? ''))
    this.callback(els.map((target) => ({ target, isIntersecting: inView }) as IntersectionObserverEntry), this as unknown as IntersectionObserver)
  }
}

/** A Google Fonts stand-in: answers each stylesheet with one face per asked family, and records what was asked. */
function fakePreviewEnv(opts: { offline?: boolean; failing?: string[] } = {}): PreviewEnv & { urls: string[]; faces: string[] } {
  const urls: string[] = []
  const faces: string[] = []
  return {
    urls,
    faces,
    fetchCss(url) {
      urls.push(url)
      if (opts.offline) return Promise.reject(new Error('offline'))
      const names = [...url.matchAll(/family=([^&:]+)/g)].map((m) => decodeURIComponent((m[1] as string).replace(/\+/g, ' ')))
      return Promise.resolve(names.map((n, i) => `@font-face { font-family: '${n}'; src: url(https://fonts.gstatic.com/l/font?kit=${i}) format('woff2'); }`).join('\n'))
    },
    addFace(family) {
      faces.push(family)
      return Promise.resolve(!(opts.failing ?? []).some((f) => family === previewFamily(f)))
    },
  }
}
const noFullFonts: FontEnv = { addStylesheet: () => undefined, load: () => Promise.resolve(true) }

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', FakeObserver)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  FakeObserver.last = null
})

const sale: MotionObject = { id: 'tx', pathId: 'a', kind: 'text', text: 'SALE', fontSize: 48, fontWeight: 700, fill: '#17121F', fontFamily: 'Poppins' }
const base: Scene = { width: 1080, height: 1920, background: '#fff', paths: [makePath({ id: 'a' })], objects: [sale] }

async function openMenu(previewEnv = fakePreviewEnv()) {
  const store = createEditorStore(base)
  store.getState().selectObject('tx')
  const fonts = new FontLibrary(noFullFonts, undefined, new FontPreviews(previewEnv))
  const load = vi.spyOn(fonts, 'load')
  render(
    <FontLibraryProvider library={fonts}>
      <EditorStoreProvider store={store}>
        <RightPanel />
      </EditorStoreProvider>
    </FontLibraryProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Font: Poppins' }))
  await waitFor(() => expect(within(screen.getByRole('listbox', { name: 'All fonts' })).getAllByRole('option').length).toBeGreaterThan(1500))
  await waitFor(() => expect(FakeObserver.last?.watched.size).toBeGreaterThan(1500))
  const names = within(screen.getByRole('listbox', { name: 'All fonts' }))
    .getAllByRole('option')
    .map((o) => o.textContent ?? '')
  return { store, fonts, env: previewEnv, names, load }
}
const rowOf = (name: string) => within(screen.getByRole('listbox', { name: 'All fonts' })).getByRole('option', { name }) as HTMLElement
const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))

describe('preview requests', () => {
  it('ask only for the letters of the names, every family in one request', () => {
    const url = previewCssUrl([
      ['Abel', [400]],
      ['Abril Fatface', [400]],
      ['Anton SC', [700]],
    ])
    expect(url).toBe('https://fonts.googleapis.com/css2?family=Abel&family=Abril+Fatface&family=Anton+SC:wght@700&text=%20ACFSabcefilnort&display=swap')
  })

  it('keep only Google Fonts files from the stylesheet', () => {
    const css = `@font-face { font-family: 'Abel'; src: url(https://fonts.gstatic.com/l/font?kit=1) format('woff2'); }
@font-face { font-family: 'Evil'; src: url(https://example.com/x.woff2); }`
    expect(parseFaces(css)).toEqual([{ family: 'Abel', url: 'https://fonts.gstatic.com/l/font?kit=1' }])
  })

  it('a batch holds at most 10; each family is asked once; a failure or offline keeps Inter', async () => {
    const env = fakePreviewEnv({ failing: ['B2'] })
    const previews = new FontPreviews(env)
    const rows = Array.from({ length: 12 }, (_, i) => [`B${i}`, [400]] as const)
    await previews.loadBatch(rows)
    expect(env.urls).toHaveLength(1)
    expect(env.faces).toHaveLength(10)
    expect(previews.isReady('B0')).toBe(true)
    expect(previews.isReady('B2')).toBe(false)
    expect(previews.isReady('B11')).toBe(false)
    await previews.loadBatch(rows) // only the two not asked yet
    expect(env.urls).toHaveLength(2)
    expect(previews.isReady('B11')).toBe(true)
    await previews.loadBatch(rows) // cached: nothing new
    expect(env.urls).toHaveLength(2)
    const offline = new FontPreviews(fakePreviewEnv({ offline: true }))
    await offline.loadBatch(rows)
    expect(offline.isReady('B0')).toBe(false)
    expect(offline.wasAsked('B0')).toBe(true)
  })
})

describe('"All fonts" rows in their own look (James, 2026-11-26)', () => {
  it('rows in view load 10 at a time and swap from Inter; the row keeps its height', async () => {
    const { env, names } = await openMenu()
    const first = names.slice(0, 12)
    expect(rowOf(first[0] as string).style.fontFamily).toBe('') // Inter until it arrives
    FakeObserver.last?.show(first)
    await wait(PREVIEW_SETTLE_MS + 50)
    await waitFor(() => expect(rowOf(first[0] as string).style.fontFamily).toContain(previewFamily(first[0] as string)))
    expect(rowOf(first[0] as string).style.fontFamily).toContain('Inter') // fallback kept in the stack
    expect(env.urls).toHaveLength(2) // 10 + 2
    expect(env.urls[0]).toContain('&text=')
    expect(/\.dm-fontmenu__row\s*{([^}]*)}/.exec(editorCss)?.[1]).toMatch(/height:\s*34px[\s\S]*overflow:\s*hidden/)
  })

  it('rows scrolled past quickly are skipped', async () => {
    const { env, names } = await openMenu()
    FakeObserver.last?.show(names.slice(0, 10))
    FakeObserver.last?.show(names.slice(0, 10), false) // gone before the settle time
    FakeObserver.last?.show(names.slice(40, 45))
    await wait(PREVIEW_SETTLE_MS + 50)
    expect(env.urls).toHaveLength(1)
    expect(env.faces).toEqual(names.slice(40, 45).map(previewFamily))
  })

  it('offline: rows stay in Inter, nothing breaks', async () => {
    const { names } = await openMenu(fakePreviewEnv({ offline: true }))
    FakeObserver.last?.show(names.slice(0, 5))
    await wait(PREVIEW_SETTLE_MS + 50)
    expect(rowOf(names[0] as string).style.fontFamily).toBe('')
  })

  it('a preview never loads the full font; picking a row does', async () => {
    const { names, load, store } = await openMenu()
    FakeObserver.last?.show(names.slice(0, 3))
    await wait(PREVIEW_SETTLE_MS + 50)
    const fullLoads = load.mock.calls.map((c) => c[0])
    expect(fullLoads.some((f) => names.slice(0, 3).includes(f))).toBe(false)
    fireEvent.click(rowOf(names[1] as string))
    expect(load).toHaveBeenCalledWith(names[1])
    const o = store.getState().document.objects[0]
    expect(o?.kind === 'text' && o.fontFamily).toBe(names[1])
  })
})
