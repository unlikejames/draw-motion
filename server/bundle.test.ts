import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/**
 * The deployed function is `api/setup.js`, made by `npm run build:api` (`npm run check` runs it first). On 29 Nov the
 * function failed on Vercel with ERR_MODULE_NOT_FOUND because Node ESM needs extensions on relative imports. These tests run
 * the bundle in plain Node, the way Vercel does, so a function that cannot load fails the check.
 */
describe('the built function api/setup.js', () => {
  it('has no relative imports left, so Node can load it from anywhere', () => {
    const text = readFileSync(path.join(root, 'api/setup.js'), 'utf8')
    expect(text).not.toMatch(/^\s*(?:import|export)[^'"\n]*from\s*['"]\.{1,2}\//m)
    expect(text).not.toMatch(/\bimport\(\s*['"]\.{1,2}\//)
  })

  it('loads in plain Node and answers a request (the stand-in with no key)', () => {
    const script = `
      const m = await import(${JSON.stringify(path.join(root, 'api/setup.js'))})
      if (typeof m.POST !== 'function') throw new Error('no POST export')
      const res = await m.POST(new Request('http://x/api/setup', { method: 'POST', body: JSON.stringify({ prompt: 'sneakers 20% off', size: 'reel', hasPhoto: false }) }))
      const body = await res.json()
      console.log(JSON.stringify({ status: res.status, objects: body.plan?.objects?.length ?? 0 }))
    `
    const env = { ...process.env }
    delete env.GEMINI_API_KEY
    delete env.SETUP_PROVIDER
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], { env, cwd: '/', encoding: 'utf8', timeout: 20_000 })
    const answer = JSON.parse(out.trim().split('\n').pop() ?? '{}') as { status: number; objects: number }
    expect(answer.status).toBe(200)
    expect(answer.objects).toBeGreaterThan(0)
  })
})
