import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { addedLines, checkDiff, checkLine } from './secrets-check.mjs'

// fake keys are put together at run time, so this file never holds one the check would block
const fakeKeyId = 'AKIA' + 'IOSFODNN7EXAMPLE'
const fakeSecret = 'wJalrXUtnFEMI/K7MDENG/' + 'bPxRfiCYEXAMPLEKEY'
const other = (provider: string, name: string) => `${provider}.${name}`

describe('secrets check (Spec 5, R6)', () => {
  it('blocks AWS access key ids and secrets', () => {
    expect(checkLine(`const id = '${fakeKeyId}'`)).toEqual([{ kind: 'secret', detail: 'looks like an AWS access key id' }])
    expect(checkLine(`AWS_SECRET_ACCESS_KEY=${fakeSecret}`)[0]?.kind).toBe('secret')
    expect(checkLine(`secretAccessKey: "${fakeSecret}"`)[0]?.kind).toBe('secret')
    expect(checkLine(`aws_secret_access_key = ${fakeSecret}`)[0]?.kind).toBe('secret')
  })

  it('lets the names of the variables through', () => {
    expect(checkLine('credentials from AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY (or the role)')).toEqual([])
    expect(checkLine("const secret = process.env.AWS_SECRET_ACCESS_KEY")).toEqual([])
  })

  it('flags model ids other than Nova 2 Lite and Gemini 3.5 Flash Lite', () => {
    expect(checkLine("modelId: 'eu.amazon.nova-2-lite-v1:0'")).toEqual([])
    expect(checkLine('amazon.nova-2-lite-v1:0')).toEqual([])
    expect(checkLine(`modelId: '${other('eu.amazon', 'nova-pro-v1:0')}'`)).toEqual([
      { kind: 'model', detail: `model id "${other('eu.amazon', 'nova-pro-v1:0')}" is not Gemini 3.5 Flash (or Flash Lite) or Amazon Nova 2 Lite` },
    ])
    expect(checkLine(`'${other('anthropic', 'claude' + '-3-haiku')}'`)[0]?.kind).toBe('model')
    expect(checkLine(`model: '${'gpt' + '-4o-mini'}'`)[0]?.kind).toBe('model')
  })

  it('allows Gemini 3.5 Flash (live) and Flash Lite, flags other Gemini models', () => {
    expect(checkLine("export const GEMINI_MODEL_ID = 'gemini-3.5-flash-lite'")).toEqual([])
    expect(checkLine('models/gemini-3.5-flash-lite:generateContent')).toEqual([])
    expect(checkLine('The live model is gemini-3.5-flash-lite.')).toEqual([])
    expect(checkLine(`'${'gemini' + '-3.6-flash'}'`)[0]?.kind).toBe('model')
    expect(checkLine(`'${'gemini' + '-3.5-flash'}'`)).toEqual([]) // Flash is the live model since 29 Nov
    expect(checkLine(`'${'gemini' + '-3.5-pro'}'`)[0]?.kind).toBe('model')
  })

  it('blocks Google API keys, not the variable name', () => {
    const fakeGoogle = 'AIza' + 'SyD-EXAMPLE_ONLY_notARealKey0123456'
    expect(fakeGoogle).toHaveLength(39)
    expect(checkLine(`GEMINI_API_KEY=${fakeGoogle}`)).toEqual([{ kind: 'secret', detail: 'looks like a Google API key' }])
    expect(checkLine(`headers: { 'x-goog-api-key': '${fakeGoogle}' }`)[0]?.kind).toBe('secret')
    expect(checkLine("headers: { 'x-goog-api-key': key }")).toEqual([])
    expect(checkLine('GEMINI_API_KEY: process.env.GEMINI_API_KEY')).toEqual([])
  })

  it('[PBT] any AIza key of the right length in any line is blocked', () => {
    const key = fc.stringMatching(/^[0-9A-Za-z_-]{35}$/).map((s) => 'AIza' + s)
    fc.assert(
      fc.property(key, fc.constantFrom(' ', "'", '"', '=', ''), (k, edge) => {
        expect(checkLine(`key${edge === '' ? '=' : edge}${k}${edge}`).some((p) => p.kind === 'secret')).toBe(true)
      }),
    )
  })

  it('code that only looks like a provider name is not a model id', () => {
    expect(checkLine('if (import.meta.url === here) main()')).toEqual([])
    expect(checkLine('const amazon = { meta: 1 }; amazon.meta')).toEqual([])
  })

  it('reads the added lines of a staged diff with their file and line', () => {
    const diff = [
      'diff --git a/api/setup.ts b/api/setup.ts',
      '--- a/api/setup.ts',
      '+++ b/api/setup.ts',
      '@@ -10,2 +10,3 @@',
      ' kept',
      '-gone',
      `+const k = '${fakeKeyId}'`,
      '+fine',
    ].join('\n')
    expect(addedLines(diff)).toEqual([
      { file: 'api/setup.ts', line: 11, text: `const k = '${fakeKeyId}'` },
      { file: 'api/setup.ts', line: 12, text: 'fine' },
    ])
    expect(checkDiff(diff)).toEqual([{ kind: 'secret', detail: 'looks like an AWS access key id', file: 'api/setup.ts', line: 11 }])
  })

  it('[PBT] any AKIA key in any line is blocked', () => {
    const key = fc.stringMatching(/^[0-9A-Z]{16}$/).map((s) => 'AKIA' + s)
    fc.assert(
      fc.property(fc.string({ maxLength: 20 }).map((s) => s.replace(/[0-9A-Za-z_]$/, ' ')), key, fc.constantFrom('', ' ', "'", '"'), (before, k, after) => {
        expect(checkLine(`${before} ${k}${after}`).some((p) => p.kind === 'secret')).toBe(true)
      }),
    )
  })
})
