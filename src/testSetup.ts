// Every test starts with the intro guide and the editor tour already seen, so they do not cover the screen under test.
// The guide tests clear these keys themselves.
import { beforeEach } from 'vitest'
import { setLoadingFloor } from './ai/useSlow'
import { GUIDE_KEY } from './app/guide/guideMemory'

beforeEach(() => {
  // an answer shows at once in tests; the 10 s floor has its own tests
  setLoadingFloor(0)
  if (typeof window === 'undefined' || !window.localStorage) return
  for (const key of Object.values(GUIDE_KEY)) window.localStorage.setItem(key, '1')
})
