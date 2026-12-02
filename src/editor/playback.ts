import { useEffect, useRef } from 'react'
import type { Scene } from '../render/scene'
import { useEditor, useEditorStoreApi } from '../store/StoreContext'

/** True when at least one object rides a path of the scene: only then is there anything to play. */
export function hasMotion(scene: Pick<Scene, 'paths' | 'objects'>): boolean {
  return scene.objects.some((o) => scene.paths.some((p) => p.id === o.pathId))
}

/** Playing, as the bar, the webs, the clock and the canvas see it: the Play state, and something to animate. An empty scene is idle. */
export function useIsPlaying(): boolean {
  return useEditor((s) => s.playing && hasMotion(s.document))
}

/**
 * Playback follows the scene's motion: when the first object lands on a path it starts by itself (as a template does), and when
 * the last one goes it stops, so the bar is idle again. Pausing by hand with objects on the paths is left alone.
 */
export function usePlaybackFollowsMotion(): void {
  const store = useEditorStoreApi()
  const motion = useEditor((s) => hasMotion(s.document))
  // only when it changes (not on the first render), so a project that was opened paused stays paused
  const before = useRef(motion)
  useEffect(() => {
    if (before.current === motion) return
    before.current = motion
    store.getState().setPlaying(motion)
  }, [motion, store])
}
