// Every test starts with the intro guide and the editor tour already seen, so they do not cover the screen under test.
// The guide tests clear these keys themselves.
import { beforeEach } from 'vitest'
import { GUIDE_KEY } from './app/guide/guideMemory'

beforeEach(() => {
  if (typeof window === 'undefined' || !window.localStorage) return
  for (const key of Object.values(GUIDE_KEY)) window.localStorage.setItem(key, '1')
})
