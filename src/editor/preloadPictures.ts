// Every picture the editor shows (the wooden bar, the logo, the empty-paths ghost, the sky…), fetched and decoded while
// the start screen is open, so nothing pops in late when a project opens (James, 3 Dec).
const urls = Object.values(
  import.meta.glob('./assets/**/*.{svg,png,webp,jpg}', { eager: true, query: '?url', import: 'default' }),
) as string[]

/** Kept so the browser holds the decoded pictures for the life of the page. */
const held: HTMLImageElement[] = []

/** Starts loading the editor's pictures once, when the page is idle. Safe to call many times. */
export function preloadEditorPictures(): void {
  if (held.length > 0 || typeof Image === 'undefined') return
  const start = () => {
    for (const url of urls) {
      const img = new Image()
      img.decoding = 'async'
      img.src = url
      held.push(img)
      img.decode?.().catch(() => {})
    }
  }
  const idle = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback
  if (idle) idle(start, { timeout: 600 })
  else setTimeout(start, 50)
}

/** For tests: how many pictures are queued. */
export function editorPictureCount(): number {
  return urls.length
}
