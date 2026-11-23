export type RouteId = 'editor' | 'dev'

/** "/dev" is the temporary test page. Everything else is the editor. */
export function routeFor(pathname: string): RouteId {
  const clean = pathname.replace(/\/+$/, '')
  return clean === '/dev' ? 'dev' : 'editor'
}

/** The editor needs a desktop-sized window. */
export const MIN_EDITOR_WIDTH = 1280
