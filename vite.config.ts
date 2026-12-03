/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * In development, `/api/setup` is served by the same `server/setup.ts` the host runs (Spec 5), so the start screen's
 * "Describe it" box works with `npm run dev`. Loaded through Vite, so edits to the file apply without a restart.
 */
function devSetupApi(): Plugin {
  return {
    name: 'dm-dev-setup-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/setup', async (req, res) => {
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk as Buffer)
        const headers = new Headers()
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
        // dev only: a page opened with ?apiwait=ms holds the answer to a change (a request with a context) that long, so
        // the stage's "making" state (Figma 07) and then the wave as it arrives can be looked at
        const wait = Number(new URL(req.headers.referer ?? 'http://x/').searchParams.get('apiwait') ?? 0)
        if (wait > 0 && Buffer.concat(chunks).includes('"context"')) await new Promise((r) => setTimeout(r, Math.min(wait, 120000)))
        const mod = (await server.ssrLoadModule('/server/setup.ts')) as {
          POST: (r: Request) => Promise<Response>
          GET: () => Response
        }
        const answer =
          req.method === 'POST'
            ? await mod.POST(new Request('http://localhost/api/setup', { method: 'POST', headers, body: Buffer.concat(chunks) }))
            : mod.GET()
        res.statusCode = answer.status
        answer.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(await answer.text())
      })
    },
  }
}

/**
 * Dev only: `/export-check.html` saves its frame pairs here (POST /__dev/export-check/<name>.png). Only that one folder, only
 * plain PNG names, only on `npm run dev`.
 */
function devExportCheckSave(): Plugin {
  return {
    name: 'dm-dev-export-check-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/export-check/', async (req, res) => {
        const name = decodeURIComponent((req.url ?? '').replace(/^\//, '').split('?')[0] ?? '')
        if (req.method !== 'POST' || !/^[\w-]{1,60}\.png$/.test(name)) {
          res.statusCode = 400
          res.end('bad request')
          return
        }
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk as Buffer)
        const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'docs/design/ai-results/export-check')
        await mkdir(dir, { recursive: true })
        await writeFile(path.join(dir, name), Buffer.concat(chunks))
        res.end('saved')
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), devSetupApi(), devExportCheckSave()],
  test: {
    environment: 'node',
    // Property tests that render a whole panel on every run can be slow on a busy machine.
    testTimeout: 30000,
    // Lets tests read the shared stylesheet as text (?raw).
    css: { include: [/(ui|editor|motion|welcome)\.css/] },
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts', 'server/**/*.test.ts'],
    // the guides start as already seen in every test (src/testSetup.ts)
    setupFiles: ['src/testSetup.ts'],
  },
})
