import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FORMAT_SIZES } from "../render/scene";
import type { FormatId } from "../render/scene";
import { clampSceneSide } from "../store/documentEdits";
import { nextSceneName } from "../store/editorStore";
import { useEditor, useEditorStoreApi } from "../store/StoreContext";
import {
  TEMPLATES,
  buildTemplate,
  templateImageIds,
} from "../templates/templates";
import type { TemplateId } from "../templates/templates";
import { TEMPLATE_IMAGES } from "../templates/images";
import closeIcon from "./assets/figma/modal-close.svg";
import pauseIcon from "./assets/figma/modal-pause.svg";
import playIcon from "./assets/figma/modal-play.svg";
import { useImageLibrary, useLibraryVersion } from "./imageLibrary";
import { ScenePreview, prefersReducedMotion } from "./ScenePreview";
import { TILE, TemplateTile } from "./TemplateTile";
import { loadTemplateImages } from "./templateImages";

type Choice = FormatId | "custom";
const FORMAT_TABS: readonly { id: FormatId; label: string }[] = [
  { id: "reel", label: "Reel 9:16" },
  { id: "post", label: "Post 4:5" },
  { id: "wide", label: "Wide 16:9" },
];
/** The gallery tiles (Figma 305:704): the start screen's 188 tile drawn at 136. The live preview (90:1191): 280 x 157. */
const TILE_SCALE = 136 / TILE;
const LIVE = { width: 280, height: 157 };

/** The line under the size switch (Figma 305:598): what the size is for, and its pixels. */
export function sizeHint(choice: Choice, px: { width: number; height: number }): string {
  const what: Record<Choice, string> = {
    reel: "Best for TikTok, Reels and Status",
    post: "Best for Instagram and Facebook feeds",
    wide: "Best for YouTube and websites",
    custom: "Your own size",
  };
  return `${what[choice]} · ${px.width} × ${px.height}`;
}
/** The longest scene name (the store keeps 40). */
export const MAX_SCENE_NAME = 40;

/** A custom side typed in (16-4096), or the last good one. */
function SideInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (raw: string) => {
    setDraft(null);
    const n = clampSceneSide(Number(raw.trim()));
    if (raw.trim() !== "" && n !== null) onChange(n);
  };
  return (
    <input
      className="dm-newscene__side"
      inputMode="numeric"
      aria-label={`Custom ${label}`}
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={(e) => commit(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit(e.currentTarget.value);
      }}
    />
  );
}

/**
 * The New scene window (Figma 05 "New scene modal v3 — Dark" 90:1120): the formats and "+ Custom size", the templates, and on
 * the right a live preview of the chosen one with its name, a line about it and its size, the Scene name, Cancel and Create
 * scene (R8.2). Create scene adds the scene after the current one and puts it on the canvas (R8.3). Escape, the x or Cancel
 * closes it without a change.
 */
export function NewSceneWindow({ onClose }: { onClose: () => void }) {
  const store = useEditorStoreApi();
  const library = useImageLibrary();
  const version = useLibraryVersion(library);
  const current = useEditor((s) => s.document);
  const slots = useEditor((s) => s.scenes);
  const [format, setFormat] = useState<Choice>(() => {
    const id = (Object.keys(FORMAT_SIZES) as FormatId[]).find(
      (f) =>
        FORMAT_SIZES[f].width === current.width &&
        FORMAT_SIZES[f].height === current.height,
    );
    return id ?? "custom";
  });
  const [custom, setCustom] = useState({
    width: current.width,
    height: current.height,
  });
  // Figma 05 (90:1120) opens with Product reveal chosen and playing
  const [template, setTemplate] = useState<TemplateId>("product-reveal");
  const [name, setName] = useState(() => nextSceneName(slots));
  const [paused, setPaused] = useState(prefersReducedMotion());
  const dialog = useRef<HTMLDivElement>(null);
  const size = format === "custom" ? custom : format;
  const info =
    TEMPLATES.find((t) => t.id === template) ??
    (TEMPLATES[0] as (typeof TEMPLATES)[number]);
  const scenes = useMemo(
    () => new Map(TEMPLATES.map((t) => [t.id, buildTemplate(t.id, size)])),
    [size],
  );
  const chosen = scenes.get(template) ?? buildTemplate(template, size);
  const px = format === "custom" ? custom : FORMAT_SIZES[format];

  const markLoaded = () => {
    for (const i of Object.values(TEMPLATE_IMAGES)) library.setUrl(i.id, i.url);
  };
  // the template pictures, so the previews can draw them; setting the address again tells the canvas to draw again
  useEffect(() => {
    void loadTemplateImages(library.store).then(() => markLoaded());
  }, [library]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    // focus the window itself, not a control, so no focus ring shows until someone presses Tab (:focus-visible)
    dialog.current?.focus();
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const create = () => {
    const scene = buildTemplate(template, size);
    const ids = templateImageIds(scene);
    store
      .getState()
      .addScene(
        scene,
        name.trim().slice(0, MAX_SCENE_NAME) ||
          nextSceneName(store.getState().scenes),
      );
    if (ids.length)
      void loadTemplateImages(library.store, ids).then(() => markLoaded());
    onClose();
  };

  const root =
    (typeof document !== "undefined" && document.querySelector(".dm-editor")) ||
    document.body;
  return createPortal(
    <div
      className="dm-dim"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="dm-newscene dm-window"
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dm-newscene-title"
      >
        <header className="dm-newscene__head">
          <h2 id="dm-newscene-title" className="dm-newscene__title">
            New scene
          </h2>
          <button
            type="button"
            className="dm-newscene__close"
            aria-label="Close"
            onClick={onClose}
          >
            <img src={closeIcon} alt="" width={16} height={16} />
          </button>
        </header>
        <div className="dm-newscene__line" aria-hidden="true" />
        <div className="dm-newscene__body">
          <div className="dm-newscene__gallery">
            <div className="dm-newscene__controls">
              <div
                className="dm-newscene__formats"
                role="radiogroup"
                aria-label="Format"
              >
                {FORMAT_TABS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={format === f.id}
                    className={
                      format === f.id
                        ? "dm-newscene__format dm-newscene__format--on"
                        : "dm-newscene__format"
                    }
                    onClick={() => setFormat(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {format === "custom" ? (
                <div
                  className="dm-newscene__custom"
                  role="group"
                  aria-label="Custom size"
                >
                  <SideInput
                    label="width"
                    value={custom.width}
                    onChange={(width) => setCustom((c) => ({ ...c, width }))}
                  />
                  <span aria-hidden="true">×</span>
                  <SideInput
                    label="height"
                    value={custom.height}
                    onChange={(height) => setCustom((c) => ({ ...c, height }))}
                  />
                  <span>px</span>
                </div>
              ) : (
                <button
                  type="button"
                  className="dm-newscene__customsize"
                  onClick={() => setFormat("custom")}
                >
                  + Custom size
                </button>
              )}
            </div>
            <p className="dm-newscene__hint" aria-live="polite">
              {sizeHint(format, px)}
            </p>
            <p className="dm-newscene__label">Templates</p>
            <ul
              className="dm-newscene__grid"
              role="radiogroup"
              aria-label="Templates"
            >
              {TEMPLATES.map((t) => (
                <li key={t.id} className="dm-newscene__card">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={template === t.id}
                    aria-label={t.name}
                    className="dm-newscene__pick"
                    onClick={() => setTemplate(t.id)}
                    onDoubleClick={create}
                  >
                    <TemplateTile
                      size={px}
                      scene={
                        t.id === "blank"
                          ? null
                          : (scenes.get(t.id) ?? buildTemplate(t.id, size))
                      }
                      images={library.store}
                      version={version}
                      playing={false}
                      scale={TILE_SCALE}
                      tone="glass"
                      state={template === t.id ? "picked" : "idle"}
                    />
                    <span className="dm-newscene__name">{t.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <aside
            className="dm-newscene__detail"
            aria-label={`${info.name} preview`}
          >
            <div
              className="dm-newscene__live"
              style={{ background: info.card }}
            >
              {template === "blank" ? null : (
                <ScenePreview
                  scene={chosen}
                  width={LIVE.width}
                  height={LIVE.height}
                  images={library.store}
                  version={version}
                  playing={!paused}
                />
              )}
              {template === "blank" ? null : (
                <button
                  type="button"
                  className="dm-newscene__playpause"
                  aria-label={paused ? "Play the preview" : "Pause the preview"}
                  onClick={() => setPaused((p) => !p)}
                >
                  <img
                    src={paused ? playIcon : pauseIcon}
                    alt=""
                    width={36}
                    height={36}
                  />
                </button>
              )}
            </div>
            <div className="dm-newscene__info">
              <p className="dm-newscene__infoname">{info.name}</p>
              <p className="dm-newscene__about">{info.about}</p>
            </div>
            <p className="dm-newscene__size">
              <span>Size</span>
              <strong>
                {px.width} × {px.height} px
              </strong>
            </p>
            <label className="dm-newscene__field">
              <span className="dm-newscene__fieldlabel">Scene name</span>
              <input
                className="dm-newscene__input"
                value={name}
                maxLength={MAX_SCENE_NAME}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && create()}
              />
            </label>
            <div className="dm-newscene__actions">
              <button
                type="button"
                className="dm-newscene__cancel"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="button"
                className="dm-newscene__create"
                onClick={create}
              >
                Create scene
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>,
    root,
  );
}
