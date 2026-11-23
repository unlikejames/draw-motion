import { useEditor, useEditorStoreApi } from '../store/StoreContext'
import reel from './assets/web-reel.svg'
import { FilmIcon, PauseIcon, PlayIcon } from './icons'
import { COMING_SOON } from './TopBar'

function WebReel() {
  return (
    <span className="dm-reel" aria-hidden="true">
      <img src={reel} alt="" />
    </span>
  )
}

/** The wooden bottom bar: "Create new scene" (not available yet) and the Play and Pause button. */
export function BottomBar() {
  const store = useEditorStoreApi()
  const playing = useEditor((s) => s.playing)
  return (
    <footer className="dm-bottombar" aria-label="Playback">
      <div className="dm-bottombar__wood">
        <WebReel />
        <button type="button" className="dm-new-scene" aria-disabled="true" title={COMING_SOON}>
          <FilmIcon />
          Create new scene
        </button>
        <button
          type="button"
          className="dm-play"
          aria-label={playing ? 'Pause' : 'Play'}
          title={playing ? 'Pause (Space)' : 'Play (Space)'}
          onClick={() => store.getState().setPlaying(!playing)}
        >
          {playing ? <PauseIcon size={22} /> : <PlayIcon size={22} />}
        </button>
        <WebReel />
      </div>
    </footer>
  )
}
