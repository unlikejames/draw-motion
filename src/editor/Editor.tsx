import { useCallback, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import graveyard from "./assets/graveyard.svg";
import { BottomBar } from "./BottomBar";
import { LeftPanel } from "./LeftPanel";
import { Toasts } from "./Toasts";
import { TopBar } from "./TopBar";
import { PreviewCanvas } from "./canvas/PreviewCanvas";
import type { LoadImages, ViewReport } from "./canvas/PreviewCanvas";
import { gridValues } from "./canvas/view";
import { ImageLibrary, ImageLibraryProvider } from "./imageLibrary";
import { FontLibrary } from "./fonts/fonts";
import { FontLibraryProvider } from "./fonts/FontContext";
import { RightPanel } from "./panels/RightPanel";
import { aiEnabled } from "../config";
import { usePlaybackFollowsMotion } from "./playback";
import { ResultStage } from "./stage/ResultStage";
import { useApplyVersion } from "./stage/useVersion";
import { NightSky } from "./sky/NightSky";
import { Haunting } from "../app/start/Haunting";
import type { Rect } from "./sky/shootingStar";
import { useEditorStoreApi } from "../store/StoreContext";
import type { Scene } from "../render/scene";
import { useKeyboard } from "./useKeyboard";
import { uiScaleStyle } from "./uiScale";

/**
 * The editor screen, laid out as in Figma frame 02 (1440 x 1024): Tools and Motion Stack at the left,
 * the top bar at the top centre, the scene in the middle, the panels at the right, the wooden bar at the bottom.
 * Every panel and bar sits 10px from the window edge. Only the scene and the dot grid's positions zoom and move.
 */
export function Editor({
  loadImages,
  library: given,
  fonts: givenFonts,
  onHome,
  children,
}: {
  loadImages?: LoadImages;
  library?: ImageLibrary;
  fonts?: FontLibrary;
  /** The logo at the top of the left panel: back to the start screen (R11.4). */
  onHome?: () => void;
  /** Drawn last inside the editor, over everything (the step tour). */
  children?: ReactNode;
}) {
  useKeyboard();
  const gridRef = useRef<HTMLDivElement>(null);
  const library = useMemo(() => given ?? new ImageLibrary(), [given]);
  const fonts = useMemo(() => givenFonts ?? new FontLibrary(), [givenFonts]);
  const store = useEditorStoreApi();
  const viewRef = useRef<ViewReport | null>(null);
  // "Edit with AI" (Figma 08): the result stage with this scene as version 1
  const [editing, setEditing] = useState<Scene | null>(null);
  // Edit with AI is hidden unless AI_ENABLED (src/config.ts)
  const ai = aiEnabled();
  usePlaybackFollowsMotion();
  const applyVersion = useApplyVersion(store);

  // The dot grid follows the workspace view: its spacing and positions zoom and move, the 2px dots do not.
  const onViewChange = useCallback((report: ViewReport) => {
    const grid = gridRef.current;
    if (!grid) return;
    viewRef.current = report;
    const g = gridValues(report.view, report.fit);
    grid.style.setProperty("--dm-grid-z", String(g.zoom));
    grid.style.setProperty("--dm-grid-px", `${g.x}px`);
    grid.style.setProperty("--dm-grid-py", `${g.y}px`);
  }, []);

  /** Everything a shooting star must not cross: the panels, the top bar, the wooden bar, and the scene with its label. */
  const getObstacles = useCallback((): Rect[] => {
    const rects: Rect[] = [
      ".dm-left",
      ".dm-right",
      ".dm-topbar",
      ".dm-bottombar",
    ].flatMap((selector) => {
      const el = document.querySelector(selector);
      if (!el) return [];
      const r = el.getBoundingClientRect();
      return [{ left: r.left, top: r.top, right: r.right, bottom: r.bottom }];
    });
    const report = viewRef.current;
    if (report) {
      const { document: scene } = store.getState();
      rects.push({
        left: report.view.x,
        top: report.view.y - 23,
        right: report.view.x + scene.width * report.view.scale,
        bottom: report.view.y + scene.height * report.view.scale,
      });
      // the other scenes side by side (their names sit just above them)
      for (const r of report.others ?? []) rects.push({ ...r, top: r.top - 23 });
    }
    return rects;
  }, [store]);

  return (
    <FontLibraryProvider library={fonts}>
      <ImageLibraryProvider library={library}>
        <div className="dm-editor" style={uiScaleStyle() as CSSProperties}>
          <div className="dm-grid" ref={gridRef} aria-hidden="true" />
          <NightSky getObstacles={getObstacles} />
          {/* the start page's ghosts drift behind the editor too, without the witch (James, 3 Dec) */}
          <Haunting witch={false} />
          <img
            className="dm-graveyard"
            src={graveyard}
            alt=""
            aria-hidden="true"
          />
          <LeftPanel onHome={onHome} />
          <TopBar onEditWithAI={ai ? () => setEditing(store.getState().document) : undefined} />
          <main className="dm-main" aria-label="Scene">
            <PreviewCanvas
              loadImages={loadImages}
              onViewChange={onViewChange}
            />
          </main>
          <RightPanel onEditWithAI={ai ? () => setEditing(store.getState().document) : undefined} />
          <BottomBar />
          <Toasts />
          {ai && editing ? (
            <ResultStage
              scene={editing}
              images={library.store}
              onUse={(scene) => {
                applyVersion(scene);
                setEditing(null);
              }}
              onClose={() => setEditing(null)}
            />
          ) : null}
          {children}
        </div>
      </ImageLibraryProvider>
    </FontLibraryProvider>
  );
}
