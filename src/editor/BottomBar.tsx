import { useCallback, useRef, useState } from "react";
import type { RefObject } from "react";
import { useEditorStoreApi } from "../store/StoreContext";
import { hasMotion, useIsPlaying } from "./playback";
import { playFromStart } from "./playhead";
import { useEditor } from "../store/StoreContext";
import { Tooltip } from "../ui/Tooltip";
import { PauseIcon } from "./icons";
import { figma } from "./figma";
import { NewSceneWindow } from "./NewSceneWindow";
import { useReelSpin } from "./useReelSpin";

/**
 * One wooden web reel (Figma "Wood web reel", 72 x 72), in two layers: the wood (hollow, ring and twig) stays still,
 * and only the spider web inside it turns while the scene plays.
 */
function WebReel({
  left,
  spinRef,
}: {
  left: number;
  spinRef: RefObject<HTMLSpanElement>;
}) {
  return (
    <span className="dm-reel" style={{ left }} aria-hidden="true">
      <span className="dm-reel__hollow">
        <img src={figma.reel.hollow} alt="" width={52} height={52} />
      </span>
      <span className="dm-reel__spin" ref={spinRef}>
        <span className="dm-reel__web">
          <img src={figma.reel.web} alt="" />
        </span>
        <span className="dm-reel__web-small">
          <img src={figma.reel.webSmall} alt="" />
        </span>
      </span>
      <span className="dm-reel__ring">
        <img src={figma.reel.ring} alt="" />
      </span>
      <span className="dm-reel__twig">
        <img src={figma.reel.twig} alt="" />
      </span>
    </span>
  );
}

/**
 * The wooden bottom bar (Figma 50:1793, 476 x 100): the log with two web reels, "Create new scene"
 * (opens the New scene window), Play from start (the round arrow, Figma 608:13859, James 3 Dec) and the round Play button.
 */
export function BottomBar() {
  const store = useEditorStoreApi();
  // idle (Play, still webs) until an object rides a path
  const playing = useIsPlaying();
  const motion = useEditor((s) => hasMotion(s.document));
  const leftWeb = useRef<HTMLSpanElement>(null);
  const rightWeb = useRef<HTMLSpanElement>(null);
  useReelSpin(playing, [leftWeb, rightWeb]);
  const [newScene, setNewScene] = useState(false);
  const newSceneButton = useRef<HTMLButtonElement>(null);
  const closeNewScene = useCallback(() => {
    setNewScene(false);
    newSceneButton.current?.focus();
  }, []);
  return (
    <>
      {/* no scene tabs: the scenes sit side by side on the canvas (Figma 324:6125) */}
      {newScene ? <NewSceneWindow onClose={closeNewScene} /> : null}
      <footer className="dm-bottombar" aria-label="Playback">
        <span className="dm-bottombar__rim" aria-hidden="true" />
        <span
          className="dm-bottombar__twig"
          style={{
            left: 168,
            top: 0,
            width: 14,
            height: 14,
            position: "absolute",
          }}
          aria-hidden="true"
        >
          <img src={figma.bar.twig1} alt="" width={21} height={21} />
        </span>
        <span
          className="dm-bottombar__twig"
          style={{
            left: 296,
            top: 86,
            width: 16,
            height: 15,
            position: "absolute",
          }}
          aria-hidden="true"
        >
          <img src={figma.bar.twig2} alt="" width={23} height={22} />
        </span>
        <span className="dm-bottombar__log" aria-hidden="true">
          <img src={figma.bar.log} alt="" />
        </span>
        <WebReel left={16} spinRef={leftWeb} />
        <WebReel left={388} spinRef={rightWeb} />
        <div className="dm-bottombar__panel">
          <button
            type="button"
            ref={newSceneButton}
            className="dm-pill dm-new-scene"
            aria-haspopup="dialog"
            aria-expanded={newScene}
            onClick={() => setNewScene(true)}
          >
            <img className="dm-pill__icon" src={figma.bar.filmstrip} alt="" width={24} height={24} />
            <span className="dm-pill__label">Create new scene</span>
          </button>
          {/* Play from start (James, 3 Dec): back to the beginning and playing; cream like Create new scene, so Play stays
              the one indigo button. Nothing to play: it rests disabled. */}
          <span className="dm-bottombar__slot">
            <button
              type="button"
              className="dm-restart"
              aria-label="Play from start"
              aria-describedby="dm-tip-play-from-start"
              aria-keyshortcuts="Home Backslash"
              disabled={!motion}
              onClick={playFromStart}
            >
              <img src={figma.bar.restart} alt="" width={24} height={24} />
            </button>
            <Tooltip className="dm-bottombar__tip" id="dm-tip-play-from-start" text="Play from start" keys={["Home", "\\"]} />
          </span>
          <button
            type="button"
            className="dm-play"
            aria-label={playing ? "Pause" : "Play"}
            title={playing ? "Pause (Space)" : "Play (Space)"}
            onClick={() => store.getState().setPlaying(!playing)}
          >
            {playing ? (
              <PauseIcon />
            ) : (
              <img src={figma.bar.play} alt="" width={24} height={24} />
            )}
          </button>
        </div>
      </footer>
    </>
  );
}
