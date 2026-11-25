import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { Scene } from '../../render/scene'
import { FontLibrary, fontsInScene } from './fonts'

const FontContext = createContext<FontLibrary | null>(null)

export function FontLibraryProvider({ library, children }: { library: FontLibrary; children: ReactNode }) {
  return <FontContext.Provider value={library}>{children}</FontContext.Provider>
}

/** The project's fonts. Outside a provider (small tests) each component gets its own library that never fetches. */
export function useFontLibrary(): FontLibrary {
  const provided = useContext(FontContext)
  const own = useMemo(() => new FontLibrary(null), [])
  return provided ?? own
}

/** Re-renders when a font has loaded. */
export function useFontVersion(library: FontLibrary): number {
  return useSyncExternalStore(library.subscribe, library.version)
}

/** Loads every font the scene uses (R5.7: only what is chosen), so the canvas can draw it. */
export function useSceneFonts(library: FontLibrary, scene: Scene): void {
  const key = fontsInScene(scene).join('|')
  useEffect(() => {
    for (const family of key ? key.split('|') : []) void library.load(family)
  }, [library, key])
}
