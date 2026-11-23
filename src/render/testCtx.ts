import type { Ctx2D } from './drawObject'

export type Call = [name: string, ...args: unknown[]]

export interface FakeCtx {
  ctx: Ctx2D
  /** Every method call, in order. A property write is recorded as `['set:fillStyle', value]`. */
  calls: Call[]
  /** Make a method throw, for error-path tests. */
  failOn(method: string): void
}

/** A recording stand-in for a canvas context, for tests that run without a browser. */
export function createFakeCtx(): FakeCtx {
  const calls: Call[] = []
  const failing = new Set<string>()
  const target: Record<string, unknown> = {}
  const proxy = new Proxy(target, {
    get(_t, name) {
      if (typeof name !== 'string') return undefined
      return (...args: unknown[]) => {
        if (failing.has(name)) throw new Error(`${name} failed`)
        calls.push([name, ...args])
      }
    },
    set(_t, name, value) {
      calls.push([`set:${String(name)}`, value])
      return true
    },
  })
  return {
    ctx: proxy as unknown as Ctx2D,
    calls,
    failOn: (method) => failing.add(method),
  }
}

export function callsNamed(calls: readonly Call[], name: string): Call[] {
  return calls.filter((c) => c[0] === name)
}
