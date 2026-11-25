import { makePath } from '../engine/testHelpers'
import type { Scene } from '../render/scene'

/** A small scene for tests: `count` paths (p1, p2, ...), two objects on the first. */
export function makeTestScene(count = 3): Scene {
  const paths = Array.from({ length: count }, (_, k) => makePath({ id: `p${k + 1}` }))
  return {
    width: 1080,
    height: 1920,
    background: '#EFE9E1',
    paths,
    objects: [
      { id: 'a', pathId: 'p1', kind: 'shape', shape: 'star', size: 100, fill: '#F97316' },
      { id: 'b', pathId: 'p1', kind: 'text', text: 'SALE', fontSize: 80, fontWeight: 800, fill: '#1C1917' },
    ],
  }
}

/** A pure edit used in tests: sets the scene background. */
export const withBackground =
  (background: Scene['background']) =>
  (scene: Scene): Scene =>
    scene.background === background ? scene : { ...scene, background }
