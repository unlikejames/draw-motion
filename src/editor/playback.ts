import { useEffect, useRef } from 'react'
import type { Scene } from '../render/scene'
import { useEditor, useEditorStoreApi } from '../store/StoreContext'

/** True when at least one object rides a path of the scene: only then is there anything to play. */
export function hasMotion(scene: Pick<Scene, 'paths' | 'objects'>): boolean {
  return scene.objects.some((o) => {
    const path = scene.paths.find((p) => p.id === o.pathId)
    if (!path) return false
    // an object on the spot only counts when something about it changes over time (James, 2026-12-02)
    return !path.spot || changesOverTime(o)
  })
}

/** True when an object on the spot animates: a loop, or a way in or out, or a size or opacity change. */
function changesOverTime(o: Scene['objects'][number]): boolean {
  if (o.spot) return true
  if (o.kind === 'group' && o.children.some((c) => c.spot)) return true
  const look = o.look
  if (!look) return false
  const moved = (v: number | undefined) => v !== undefined && v !== 1
  return (look.enter !== undefined && look.enter !== 'none') || (look.exit !== undefined && look.exit !== 'none') || moved(look.scaleFrom) || moved(look.scaleTo) || moved(look.opacityFrom) || moved(look.opacityTo) || (look.startAt ?? 0) > 0 || look.endAt !== undefined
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
