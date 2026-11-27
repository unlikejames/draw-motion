// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeCtx } from '../render/testCtx'
import { realDeps } from '../editor/export/exportJob'
import type { ExportResult } from '../export/types'
import { planExport } from '../export/plan'
import type { Scene } from '../render/scene'
import { MemoryStorage } from '../store/projectStorage'
import { TEMPLATE_IMAGES } from '../templates/images'
import { App } from './EditorApp'
import * as download from '../export/download'

beforeEach(() => {
  const { ctx } = createFakeCtx()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 })
  // jsdom cannot decode pictures: a picture "decodes" to its own size
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1200, height: 800, close: () => undefined }))
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mary-shoe')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/**
 * The demo story (product.md): Mary sells sneakers on Instagram. She picks Reel 9:16, opens the Product reveal template, swaps
 * in her shoe photo, and exports an MP4. The export is faked at the encoder (jsdom has no WebCodecs); what it is asked to draw
 * is checked.
 */
describe('demo story: Reel, Product reveal, swap the shoe, export MP4', () => {
  it('works end to end, and her work is kept', async () => {
    const drawn: Scene[] = []
    vi.spyOn(realDeps, 'detect').mockResolvedValue({ kind: 'mp4', codec: 'avc1.640028', bitrate: 1 })
    vi.spyOn(realDeps, 'mp4').mockImplementation(async (scene, o): Promise<ExportResult> => {
      drawn.push(scene)
      o.onProgress?.({ frame: 1, total: 1 })
      return { status: 'done', blob: new Blob(['mp4']), plan: planExport(scene, o) }
    })
    const saved = vi.spyOn(download, 'saveBlob').mockImplementation(() => undefined)
    const storage = new MemoryStorage()
    render(<App storage={storage} />)

    // 1. the start screen: Reel 9:16 is already chosen; she opens Product reveal
    expect((await screen.findByRole('radio', { name: /^Reel 9:16/ })).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: /^Product reveal,/ }))

    // 2. the editor shows the template; she picks the sneaker and swaps in her photo
    fireEvent.click(await screen.findByRole('button', { name: 'Select Sneaker' }))
    const picker = screen.getByLabelText('Choose a new picture for Sneaker') as HTMLInputElement
    fireEvent.change(picker, { target: { files: [new File(['jpg'], 'marys-red-sneaker.jpg', { type: 'image/jpeg' })] } })
    expect(await screen.findByRole('heading', { level: 2, name: 'Marys red sneaker' })).toBeTruthy()

    // 3. Export: the popover, then the window; MP4 at 1080 x 1920
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Export video' })).getByRole('button', { name: 'Export 1 scene' }))
    expect(screen.getByText('1080 × 1920 px')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Export MP4' }))
    // the done window v3: her video, ready for Reels
    expect(await screen.findByText(/fresh out of the cauldron\./)).toBeTruthy()
    expect([...document.querySelectorAll('.dm-done__tag')].map((t) => t.textContent)).toEqual(['Reels', 'TikTok', 'WhatsApp Status'])
    fireEvent.click(screen.getByRole('button', { name: 'Download MP4' }))
    expect(saved).toHaveBeenCalledWith(expect.any(Blob), 'draw-motion-1080x1920-30fps.mp4')

    // what was drawn: her photo, not the template's sneaker, on the reveal path, in a Reel
    const scene = drawn[0]
    expect(scene).toMatchObject({ width: 1080, height: 1920 })
    const photo = scene?.objects.find((o) => o.kind === 'image')
    expect(photo?.kind === 'image' && photo.imageId).toBe('picture-1')
    expect(photo?.kind === 'image' && photo.imageId).not.toBe(TEMPLATE_IMAGES.sneaker.id)

    // her work and her photo are kept in the browser
    await waitFor(() => expect(storage.images.has('picture-1')).toBe(true))
    await waitFor(() => expect(storage.project?.scenes[0]?.scene.objects[0]).toMatchObject({ imageId: 'picture-1', name: 'Marys red sneaker' }))
  })
})
