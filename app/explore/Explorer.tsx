"use client";

import { canUndoDelete, deleteQuestion } from "@/lib/deleted";
import { optimizedSrc } from "@/lib/image-url";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Pin, PinBody, PinPicture, PinType } from "@/lib/supabase/pins";
import {
  createPin,
  updatePinNote,
  updatePinType,
  movePin,
  deletePin,
  clearPinsForBody,
  linkPinPhotos,
  setExplorePinMode,
  setPinDisplayMode,
  setCardPhotoMode,
} from "./admin-actions";
import type {
  ExplorePinMode,
  PinDisplayMode,
  CardPhotoMode,
} from "@/lib/supabase/settings";
import { getPinFeed, type PinFeed } from "./feed-actions";
import { FeedCard } from "./FeedCard";
import { photosForPins } from "../admin/picker-actions";
import { Lightbox } from "../photos/Lightbox";
import { PlaceName } from "./PlaceName";
import { useWikiThumbs, wikiThumbKey } from "./useWikiThumbs";
import { TYPE_LABELS, TYPE_GLYPHS } from "./pin-style";
import type { GlobePin } from "./GlobeScene";
import { FlatMap } from "./FlatMap";
import { latLonOf, pinPositionAt, positionOf, type PinPosition } from "@/lib/pin-position";

// Only for the admin, so visitors don't have to download it.
const PhotoPicker = dynamic(() => import("../components/PhotoPicker").then((m) => m.PhotoPicker));
const MoveBar = dynamic(() => import("./MoveBar").then((m) => m.MoveBar));
const RecentlyDeletedLink = dynamic(() => import("../components/DeletedNotice").then((m) => m.RecentlyDeletedLink));

// three.js lives in its own chunk; the dark gradient behind it shows
// while it loads. A flat map takes over where that can't work.
const GlobeScene = dynamic(
  () => (canDraw3D() ? import("./GlobeScene").then((m) => m.default).catch(() => FlatMap) : Promise.resolve(FlatMap)),
  { ssr: false }
);

/** Some browsers have 3D switched off, such as an iPhone in Lockdown Mode. */
function canDraw3D(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
}

const TYPES: PinType[] = ["travel", "diary", "astronomy"];

const DRAFT_PREFIX = "draft-";
const isDraftId = (id: string) => id.startsWith(DRAFT_PREFIX);

function formatCoords(lat: number, lon: number): string {
  return (
    `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"} · ` +
    `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "E" : "W"}`
  );
}




export function Explorer({
  initialPins,
  isAdmin,
  initialPinMode,
  initialPinDisplay,
  initialCardPhoto,
  pictures,
  deletedCount,
  initialPinId = null,
}: {
  /** Deep link (/explore?pin=<id>, e.g. from search): open on that pin. */
  initialPinId?: string | null;
  initialPins: Pin[];
  isAdmin: boolean;
  initialPinMode: ExplorePinMode;
  initialPinDisplay: PinDisplayMode;
  initialCardPhoto: CardPhotoMode;
  /** What is on the pins, by id. Hidden pictures aren't in it. */
  pictures: Record<string, PinPicture>;
  deletedCount: number;
}) {
  const router = useRouter();
  const [body, setBody] = useState<PinBody>(
    () => initialPins.find((p) => p.id === initialPinId)?.body ?? "earth"
  );
  const [selectedId, setSelectedId] = useState<string | null>(initialPinId);
  const [pins, setPins] = useState<Pin[]>(initialPins);
  const [draft, setDraft] = useState<Pin | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [feed, setFeed] = useState<PinFeed | null>(null);
  const [feedLoading, setFeedLoading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [pinMode, setPinMode] = useState<ExplorePinMode>(initialPinMode);
  const [pinDisplay, setPinDisplay] = useState<PinDisplayMode>(initialPinDisplay);
  const [cardPhoto, setCardPhoto] = useState<CardPhotoMode>(initialCardPhoto);
  /** The pin that gets a new spot with the next tap on the globe. */
  const [movingId, setMovingId] = useState<string | null>(null);
  /** The last move, to take it back. */
  const [moved, setMoved] = useState<{ id: string; from: PinPosition } | null>(null);
  /** The globe turns to this one once. */
  const [focusPin, setFocusPin] = useState(() => initialPins.find((p) => p.id === initialPinId) ?? null);

  useEffect(() => setPinMode(initialPinMode), [initialPinMode]);
  useEffect(() => setPinDisplay(initialPinDisplay), [initialPinDisplay]);
  useEffect(() => setCardPhoto(initialCardPhoto), [initialCardPhoto]);

  // Drag detection: distinguish "the user dragged the globe" from "the user
  // tapped a spot". OrbitControls' onStart fires on pointerdown (not on
  // actual movement), so it can't tell us — we measure pointer travel from
  // pointerdown to pointerup on the canvas wrapper instead.
  const downPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragJustEndedRef = useRef(false);
  const dragClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const DRAG_THRESHOLD_PX = 5;

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    downPosRef.current = { x: e.clientX, y: e.clientY };
  }
  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const down = downPosRef.current;
    downPosRef.current = null;
    if (!down) return;
    const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (dist > DRAG_THRESHOLD_PX) {
      dragJustEndedRef.current = true;
      if (dragClearTimerRef.current) clearTimeout(dragClearTimerRef.current);
      // Stay armed long enough for the click event that follows pointerup.
      dragClearTimerRef.current = setTimeout(() => {
        dragJustEndedRef.current = false;
      }, 80);
    }
  }
  function handlePointerLeave() {
    downPosRef.current = null;
  }

  function handleTogglePinMode() {
    const next: ExplorePinMode = pinMode === "popup" ? "inline" : "popup";
    setPinMode(next);
    startTransition(async () => {
      const r = await setExplorePinMode(next);
      if (!r.ok) {
        setError(r.error ?? "Could not save pin mode.");
        setPinMode(pinMode);
      } else {
        router.refresh();
      }
    });
  }

  function handleTogglePinDisplay() {
    const next: PinDisplayMode = pinDisplay === "card" ? "dot" : "card";
    setPinDisplay(next);
    startTransition(async () => {
      const r = await setPinDisplayMode(next);
      if (!r.ok) {
        setError(r.error ?? "Could not save display mode.");
        setPinDisplay(pinDisplay);
      } else {
        router.refresh();
      }
    });
  }

  function handleToggleCardPhoto() {
    const next: CardPhotoMode = cardPhoto === "always" ? "on-select" : "always";
    setCardPhoto(next);
    startTransition(async () => {
      const r = await setCardPhotoMode(next);
      if (!r.ok) {
        setError(r.error ?? "Could not save photo mode.");
        setCardPhoto(cardPhoto);
      } else {
        router.refresh();
      }
    });
  }

  // Sync server-side state.
  useEffect(() => setPins(initialPins), [initialPins]);

  // Combined list (server pins + local draft) filtered by body.
  const allForBody = useMemo(() => {
    const base = pins.filter((p) => p.body === body);
    if (draft && draft.body === body) return [draft, ...base];
    return base;
  }, [pins, draft, body]);

  const selected = allForBody.find((p) => p.id === selectedId) ?? null;
  const picturesOf = (pin: Pin) => pin.photo_ids.map((id) => pictures[id]).filter((p): p is PinPicture => Boolean(p));

  // Always-photo mode: Earth pins with no linked photo fall back to the
  // nearest Wikipedia article image (fetched lazily, cached per device).
  // Moon pins keep their type glyph — Wikipedia has no lunar geodata.
  const wikiThumbPoints = useMemo(
    () =>
      allForBody
        .filter((p) => p.body === "earth" && picturesOf(p).length === 0 && !isDraftId(p.id))
        .map((p) => latLonOf(positionOf(p))),
    [allForBody, pictures]
  );
  const wikiThumbs = useWikiThumbs(
    wikiThumbPoints,
    pinDisplay === "card" && cardPhoto === "always" && body === "earth"
  );
  const selectedIsDraft = Boolean(selected && isDraftId(selected.id));

  const counts = {
    earth: pins.filter((p) => p.body === "earth").length,
    moon: pins.filter((p) => p.body === "moon").length,
  };

  const selectedPictures = selected ? picturesOf(selected) : [];
  const selectedPhotos = selectedPictures.flatMap((p) => p.photo ?? []); // what the viewer can show

  // Fetch the feed only for committed pins.
  useEffect(() => {
    if (!selected || selectedIsDraft) {
      setFeed(null);
      return;
    }
    let cancelled = false;
    setFeedLoading(true);
    getPinFeed(selected).then((f) => {
      if (cancelled) return;
      setFeed(f);
      setFeedLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selected?.id, selected?.type, selected?.body, selectedIsDraft, selected && positionOf(selected).join()]);

  function discardDraftIfAny() {
    if (draft) setDraft(null);
  }

  function handleBodyClick(point: [number, number, number]) {
    if (dragJustEndedRef.current) return;
    if (!isAdmin) return;
    if (movingId) {
      moveTo(movingId, point);
      return;
    }
    setMoved(null);

    // In popup mode, an open popup gets dismissed by the first off-pin tap
    // — same idiom as a modal. The next tap then drops a new draft.
    if (pinMode === "popup" && (selected || draft)) {
      discardDraftIfAny();
      setSelectedId(null);
      setError(null);
      return;
    }

    discardDraftIfAny();
    const id = `${DRAFT_PREFIX}${crypto.randomUUID()}`;
    const newDraft: Pin = {
      id,
      body,
      type: "travel",
      position_x: point[0],
      position_y: point[1],
      position_z: point[2],
      note: "",
      photo_ids: [],
      created_at: new Date().toISOString(),
    };
    setDraft(newDraft);
    setSelectedId(id);
    setError(null);
  }

  function handleSelectPin(id: string) {
    if (dragJustEndedRef.current) return;
    if (id !== draft?.id) discardDraftIfAny();
    setSelectedId(selectedId === id ? null : id);
    setMoved(null);
  }

  function handleSwitchBody(next: PinBody) {
    setBody(next);
    setSelectedId(null);
    setMovingId(null);
    setMoved(null);
    discardDraftIfAny();
  }

  function moveTo(id: string, to: PinPosition) {
    const pin = pins.find((p) => p.id === id);
    if (!pin) return;
    const from = positionOf(pin);
    const place = ([position_x, position_y, position_z]: PinPosition) =>
      setPins((prev) => prev.map((p) => (p.id === id ? { ...p, position_x, position_y, position_z } : p)));
    place(to);
    setMovingId(null);
    setMoved({ id, from });
    startTransition(async () => {
      const r = await movePin(id, to).catch(() => ({ ok: false as const, error: "couldn’t reach the server." }));
      if (r.ok) return router.refresh();
      place(from);
      setMoved(null);
      setError(r.error);
    });
  }

  /** To a spot that may be out of sight: the globe turns there too. */
  function moveInSight(id: string, to: PinPosition) {
    const pin = pins.find((p) => p.id === id);
    const [position_x, position_y, position_z] = to;
    if (pin) setFocusPin({ ...pin, position_x, position_y, position_z });
    moveTo(id, to);
  }

  // Commit the draft to the server. Optionally apply pending updates
  // (type / note / photo_ids) before the server rounds-trip so the new
  // committed row already has them.
  async function commitDraft(updates: {
    type?: PinType;
    note?: string;
    photoIds?: string[];
  } = {}): Promise<string | null> {
    if (!draft) return null;
    const result = await createPin({
      body: draft.body,
      type: updates.type ?? draft.type,
      position: [draft.position_x, draft.position_y, draft.position_z],
    });
    if (!result.ok) {
      setError(result.error);
      return null;
    }
    const newId = result.id;
    // Apply note + photo_ids in parallel — both are no-ops if empty.
    const tasks: Promise<unknown>[] = [];
    if (updates.note && updates.note.length > 0)
      tasks.push(updatePinNote(newId, updates.note));
    if (updates.photoIds && updates.photoIds.length > 0)
      tasks.push(linkPinPhotos(newId, updates.photoIds));
    await Promise.all(tasks);

    // Optimistically place the committed pin in local state.
    setPins((prev) => [
      {
        id: newId,
        body: draft.body,
        type: updates.type ?? draft.type,
        position_x: draft.position_x,
        position_y: draft.position_y,
        position_z: draft.position_z,
        note: updates.note ?? "",
        photo_ids: updates.photoIds ?? [],
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
    setDraft(null);
    setSelectedId(newId);
    router.refresh();
    return newId;
  }

  function handleSetType(type: PinType) {
    if (!selected) return;
    if (selectedIsDraft) {
      // Just update the local draft — DON'T commit yet. Admin clicks "save"
      // (or types a note / links a photo) when they're ready.
      setDraft((d) => (d ? { ...d, type } : d));
    } else {
      setPins((prev) =>
        prev.map((p) => (p.id === selected.id ? { ...p, type } : p))
      );
      startTransition(async () => {
        const r = await updatePinType(selected.id, type);
        if (!r.ok) setError(r.error ?? "Update failed.");
        else router.refresh();
      });
    }
  }

  function handleNoteSave(note: string) {
    if (!selected) return;
    const trimmed = note.trim();
    if (selectedIsDraft) {
      // Empty note doesn't commit a draft — stay as-is so an idle click
      // can still be discarded.
      if (trimmed.length === 0) return;
      startTransition(async () => {
        await commitDraft({ note });
      });
    } else {
      setPins((prev) =>
        prev.map((p) => (p.id === selected.id ? { ...p, note } : p))
      );
      startTransition(async () => {
        const r = await updatePinNote(selected.id, note);
        if (!r.ok) setError(r.error ?? "Update failed.");
        else router.refresh();
      });
    }
  }

  function handleDeleteSelected() {
    if (!selected) return;
    if (selectedIsDraft) {
      // Drafts aren't on the server — just discard locally.
      setDraft(null);
      setSelectedId(null);
      return;
    }
    const id = selected.id;
    remove("this pin", (p) => p.id === id, () => deletePin(id));
  }

  function handleClearAll() {
    const what = counts[body] === 1 ? "the only pin" : `ALL ${counts[body]} pins`;
    remove(`${what} on ${body === "moon" ? "the moon" : "earth"}`, (p) => p.body === body, () => clearPinsForBody(body));
  }

  function remove(what: string, which: (p: Pin) => boolean, action: () => ReturnType<typeof deletePin>) {
    if (!confirm(deleteQuestion(what, pins.some(canUndoDelete)))) return;
    setPins((prev) => prev.filter((p) => !which(p)));
    setSelectedId(null);
    setMoved(null);
    discardDraftIfAny();
    startTransition(async () => {
      const [r, { announceDeleted }] = await Promise.all([
        action().catch(() => ({ ok: false as const, error: "couldn’t reach the server." })),
        import("../components/DeletedNotice"),
      ]);
      if (!r.ok) {
        setPins(pins); // they are still there
        setError(r.error);
        return;
      }
      const n = r.ids.length;
      announceDeleted(r.undoable ? { kind: "pin", ids: r.ids, what: `${n} pin${n === 1 ? "" : "s"}` } : null);
      router.refresh();
    });
  }

  function handleSaveDraft() {
    if (!selected || !selectedIsDraft) return;
    startTransition(async () => {
      await commitDraft();
    });
  }

  function handleClosePin() {
    if (selectedIsDraft) discardDraftIfAny();
    setSelectedId(null);
    setMovingId(null);
    setError(null);
  }

  // Drag sensitivity slider — base value persisted to localStorage. Actual
  // OrbitControls.rotateSpeed is base * distance-compensation (smaller when
  // zoomed in), wired up via DistanceCompensatedControls below.
  const [dragSpeed, setDragSpeed] = useState(0.4);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem("explore:dragSpeed");
    if (saved) {
      const n = parseFloat(saved);
      if (!Number.isNaN(n) && n >= 0.05 && n <= 1.5) setDragSpeed(n);
    }
  }, []);
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("explore:dragSpeed", dragSpeed.toString());
  }, [dragSpeed]);

  // Fullscreen mode — overlays the viewport with the canvas + a close button.
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    if (!fullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [fullscreen]);
  // Escape ends moving a pin first, then fullscreen.
  useEffect(() => {
    if (!fullscreen && !movingId) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (movingId) setMovingId(null);
      else setFullscreen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [fullscreen, movingId]);

  // OrbitControls instance for runtime rotateSpeed updates.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const controlsRef = useRef<any>(null);

  async function handleSavePhotoLinks(photoIds: string[]) {
    if (!selected) return { ok: false, error: "No pin selected." };
    if (selectedIsDraft) {
      // Commit draft first with the linked photos.
      const newId = await commitDraft({ photoIds });
      return newId ? { ok: true } : { ok: false, error: "Could not save pin." };
    }
    // Update existing pin.
    setPins((prev) =>
      prev.map((p) => (p.id === selected.id ? { ...p, photo_ids: photoIds } : p))
    );
    const r = await linkPinPhotos(selected.id, photoIds);
    if (r.ok) router.refresh();
    return r;
  }

  const globePins: GlobePin[] = allForBody.map((pin) => {
    // Resolve a thumbnail URL for cards: in always-photo mode, every
    // pin gets the first picture on it as the cover; in on-select mode,
    // only the currently selected pin shows one.
    const showAlways = cardPhoto === "always";
    const cover = picturesOf(pin)[0];
    let photoThumbUrl: string | null = null;
    if (pinDisplay === "card" && cover) {
      if (showAlways || pin.id === selected?.id) photoThumbUrl = cover.src;
    } else if (
      pinDisplay === "card" &&
      showAlways &&
      pin.body === "earth" &&
      !isDraftId(pin.id)
    ) {
      const { lat, lon } = latLonOf(positionOf(pin));
      photoThumbUrl = wikiThumbs[wikiThumbKey(lat, lon)] || null;
    }
    return { pin, selected: pin.id === selectedId, isDraft: isDraftId(pin.id), thumbUrl: photoThumbUrl };
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <BodyButton
          active={body === "earth"}
          count={counts.earth}
          onClick={() => handleSwitchBody("earth")}
        >
          🌍 earth
        </BodyButton>
        <BodyButton
          active={body === "moon"}
          count={counts.moon}
          onClick={() => handleSwitchBody("moon")}
        >
          🌙 moon
        </BodyButton>
        <span className="flex-1" />
        {/* Drag-speed slider (everyone sees it — it's a personal preference) */}
        <label
          className="inline-flex items-center gap-1.5 rounded-pill bg-white border border-pink-100 px-2.5 py-1 text-[11px] font-semibold text-pink-800"
          title="drag sensitivity"
        >
          <span className="text-pink-600">speed</span>
          <input
            type="range"
            min={0.1}
            max={1.0}
            step={0.05}
            value={dragSpeed}
            onChange={(e) => setDragSpeed(parseFloat(e.target.value))}
            className="w-20 sm:w-20 accent-pink-200 cursor-pointer"
            aria-label="drag sensitivity"
          />
        </label>

        <button
          type="button"
          onClick={() => setFullscreen(true)}
          title="enter fullscreen"
          className="lift inline-flex items-center rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-3 py-1.5 text-xs font-semibold"
        >
          ⤢ fullscreen
        </button>

        {isAdmin ? (
          <>
            <ToggleBtn active={pinMode === "popup"} disabled={pending} onClick={handleTogglePinMode} title="panel below ↔ popup at pin">
              {pinMode === "popup" ? "✓ popups" : "popups"}
            </ToggleBtn>
            <ToggleBtn active={pinDisplay === "card"} disabled={pending} onClick={handleTogglePinDisplay} title="dots ↔ thumbnail cards on the globe">
              {pinDisplay === "card" ? "✓ cards" : "cards"}
            </ToggleBtn>
            {pinDisplay === "card" ? (
              <ToggleBtn active={cardPhoto === "always"} disabled={pending} onClick={handleToggleCardPhoto} title="show linked photos only when selected ↔ always">
                {cardPhoto === "always" ? "✓ always-photo" : "always-photo"}
              </ToggleBtn>
            ) : null}
            {counts[body] > 0 ? (
              <button
                type="button"
                onClick={handleClearAll}
                disabled={pending}
                className="lift rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
              >
                ✕ clear pins on {body}
              </button>
            ) : null}
            {deletedCount ? <RecentlyDeletedLink count={deletedCount} /> : null}
          </>
        ) : null}
      </div>

      <div
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onPointerCancel={handlePointerLeave}
        className={
          fullscreen
            ? "fixed inset-0 z-[120] overflow-hidden"
            : "relative aspect-[4/3] rounded-lg overflow-hidden border-2 border-white shadow-soft"
        }
        style={{
          background:
            "radial-gradient(ellipse at center, #1a1530 0%, #050510 100%)",
          cursor: "grab",
        }}
      >
        <span className="absolute top-3 left-4 z-10 font-script text-cream/70 text-base pointer-events-none">
          ✦
        </span>
        {fullscreen ? (
          <button
            type="button"
            onClick={() => setFullscreen(false)}
            aria-label="exit fullscreen"
            title="exit fullscreen"
            className="absolute top-3 right-4 z-20 rounded-pill px-3 py-1.5 text-xs font-semibold bg-cream/15 text-cream border border-cream/25 hover:bg-cream/30"
          >
            ✕ exit
          </button>
        ) : (
          <span className="absolute top-3 right-4 z-10 font-script text-cream/70 text-lg pointer-events-none">
            ✿
          </span>
        )}

        <GlobeScene
          body={body}
          onBodyClick={handleBodyClick}
          pins={globePins}
          // While one is being moved, the others are out of the way.
          display={movingId ? "dot" : pinDisplay}
          onSelectPin={movingId ? null : handleSelectPin}
          popup={
            pinMode === "popup" && selected && !movingId
              ? {
                  pin: selected,
                  content: (
                    <PinPanel
                      pin={selected}
                      body={body}
                      isAdmin={isAdmin}
                      isDraft={selectedIsDraft}
                      pending={pending}
                      pictures={selectedPictures}
                      onSetType={handleSetType}
                      onSaveNote={handleNoteSave}
                      onSaveDraft={handleSaveDraft}
                      onMove={() => setMovingId(selected.id)}
                      onDelete={handleDeleteSelected}
                      onOpenPicker={() => setPickerOpen(true)}
                      onClose={handleClosePin}
                      onOpenPhoto={(id) => setLightboxIndex(selectedPhotos.findIndex((p) => p.id === id))}
                      compact
                    />
                  ),
                }
              : null
          }
          controlsRef={controlsRef}
          autoRotate={!selected}
          dragSpeed={dragSpeed}
          focusPin={focusPin}
        />
        {movingId ? (
          <MoveBar
            body={body}
            onChoose={({ lat, lon }) => moveInSight(movingId, pinPositionAt(lat, lon))}
            onCancel={() => setMovingId(null)}
          />
        ) : moved ? (
          <p
            role="status"
            className="absolute left-1/2 -translate-x-1/2 top-2 z-[110] flex items-center gap-2 whitespace-nowrap rounded-pill bg-white text-pink-800 border border-pink-200 shadow-soft px-3 py-1.5 text-[12px] font-semibold"
          >
            pin moved
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                moveInSight(moved.id, moved.from);
                setMoved(null);
              }}
              className="rounded-pill bg-pink-50 border border-pink-100 hover:border-pink-300 px-2.5 py-0.5 text-[11px] disabled:opacity-50"
            >
              ↺ undo
            </button>
          </p>
        ) : null}
      </div>

      <p className="text-center text-xs text-lavender-600 font-semibold">
        drag to rotate · scroll to zoom ·{" "}
        {isAdmin
          ? "tap the surface to drop a draft pin · type a note or pick a photo to keep it"
          : "tap any pin to see its note"}
      </p>

      {pinMode === "inline" ? (
        <PinPanel
          pin={selected}
          body={body}
          isAdmin={isAdmin}
          isDraft={selectedIsDraft}
          pending={pending}
          pictures={selectedPictures}
          onSetType={handleSetType}
          onSaveNote={handleNoteSave}
          onSaveDraft={handleSaveDraft}
          onMove={() => setMovingId(selectedId)}
          onDelete={handleDeleteSelected}
          onOpenPicker={() => setPickerOpen(true)}
          onClose={handleClosePin}
          onOpenPhoto={(id) => setLightboxIndex(selectedPhotos.findIndex((p) => p.id === id))}
        />
      ) : !selected && isAdmin ? (
        <p className="rounded-lg bg-white border border-pink-100 shadow-soft p-4 text-center text-xs text-lavender-600">
          ✿ popup mode · tap the surface to drop a draft pin
        </p>
      ) : null}

      {/* Feed card (Wikipedia / Wikivoyage / lunar features / sky) sits
          below the globe in BOTH modes. Popup mode used to skip it, and
          since popup is the live setting, visitors never saw feeds. */}
      {selected && !selectedIsDraft ? (
        feedLoading ? (
          <div className="rounded-md px-4 py-3 bg-pink-50/60 border border-pink-100 text-xs text-lavender-600 font-semibold text-center">
            ✦ loading feed…
          </div>
        ) : (
          <FeedCard feed={feed} pictures={selectedPictures} />
        )
      ) : null}

      {error ? (
        <p className="text-xs text-pink-600 font-semibold text-center">
          {error}
        </p>
      ) : null}

      {pickerOpen && selected ? (
        <PhotoPicker
          title="link photos to pin"
          action={(count) => `save ${count}`}
          load={photosForPins}
          initialSelected={selected.photo_ids}
          onClose={() => setPickerOpen(false)}
          onSave={handleSavePhotoLinks}
        />
      ) : null}

      {lightboxIndex !== null && selectedPhotos.length > 0 ? (
        <Lightbox
          photos={selectedPhotos}
          index={Math.min(Math.max(lightboxIndex, 0), selectedPhotos.length - 1)}
          isAdmin={false}
          onClose={() => setLightboxIndex(null)}
          onChange={setLightboxIndex}
          albumLink={{ href: "/photos", label: "view in album" }}
        />
      ) : null}
    </div>
  );
}

function BodyButton({
  active,
  count,
  onClick,
  children,
}: {
  active: boolean;
  count: number;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        "lift inline-flex items-center gap-1.5 rounded-pill px-4 py-1.5 text-sm font-semibold border transition-colors " +
        (active
          ? "bg-pink-200 text-white border-pink-200 shadow-soft"
          : "bg-white text-pink-800 border-pink-100 hover:border-pink-200")
      }
    >
      {children}
      <span
        className={
          "text-[11px] rounded-full px-1.5 " +
          (active ? "bg-white/20 text-white" : "bg-pink-50 text-pink-600")
        }
      >
        {count}
      </span>
    </button>
  );
}


function ToggleBtn({
  active,
  disabled,
  onClick,
  title,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      title={title}
      className={
        "lift inline-flex items-center rounded-pill px-3 py-1.5 text-xs font-semibold border transition-colors disabled:opacity-50 " +
        (active
          ? "bg-lavender-100 text-lavender-800 border-lavender-200"
          : "bg-white text-lavender-600 border-pink-100 hover:border-pink-200")
      }
    >
      {children}
    </button>
  );
}



function PinPanel({
  pin,
  body,
  isAdmin,
  isDraft,
  pending,
  pictures,
  compact = false,
  onSetType,
  onSaveNote,
  onSaveDraft,
  onMove,
  onDelete,
  onOpenPicker,
  onClose,
  onOpenPhoto,
}: {
  pin: Pin | null;
  body: PinBody;
  isAdmin: boolean;
  isDraft: boolean;
  pending: boolean;
  pictures: PinPicture[];
  compact?: boolean;
  onSetType: (t: PinType) => void;
  onSaveNote: (note: string) => void;
  onSaveDraft: () => void;
  onMove: () => void;
  onDelete: () => void;
  onOpenPicker: () => void;
  onClose: () => void;
  onOpenPhoto: (id: string) => void;
}) {
  const noteRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (noteRef.current) noteRef.current.value = pin?.note ?? "";
  }, [pin?.id, pin?.note]);

  if (!pin) {
    if (compact) return null;
    return (
      <div className="rounded-lg bg-white border border-pink-100 shadow-soft p-6 text-center text-sm text-lavender-600">
        ✿ no pin selected ·{" "}
        {isAdmin
          ? "tap anywhere on the surface to drop a draft"
          : "tap any pin on the globe"}
      </div>
    );
  }

  const { lat, lon } = latLonOf(positionOf(pin));
  const coords = formatCoords(lat, lon);

  // The compact layout is roughly half the height of the inline one — chip
  // row collapses to glyph-only buttons, coords + region merge into a single
  // small line, the textarea starts at one row, and the linked-photos row
  // is hidden entirely when there are none (admin gets a tiny "+ photos"
  // link instead of a full empty section).
  const photosLabel =
    pictures.length === 0 ? "+ photos" : `edit (${pictures.length})`;

  return (
    <div
      className={
        "relative rounded-lg shadow-soft flex flex-col border " +
        (compact ? "p-3 gap-2 " : "p-5 gap-4 ") +
        (isDraft
          ? "bg-pink-50/95 border-pink-200 border-dashed"
          : "bg-white border-pink-100")
      }
    >
      {/* Floating close button — for everyone, top-right corner */}
      <button
        type="button"
        onClick={onClose}
        aria-label="close"
        title="close"
        className={
          "absolute -top-2 -right-2 rounded-full bg-white text-lavender-600 hover:text-pink-600 border border-pink-100 shadow-soft flex items-center justify-center transition-colors " +
          (compact ? "w-6 h-6 text-xs" : "w-7 h-7 text-sm")
        }
      >
        ✕
      </button>

      {/* Top row: type chips + admin action buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 pr-4">
        <div className="flex items-center gap-1">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => isAdmin && onSetType(t)}
              disabled={!isAdmin || pending}
              title={TYPE_LABELS[t]}
              aria-label={TYPE_LABELS[t]}
              className={
                "rounded-pill border transition-colors whitespace-nowrap " +
                (compact ? "w-7 h-7 text-sm " : "px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold ") +
                "flex items-center justify-center " +
                (pin.type === t
                  ? typeChipClasses(t, true)
                  : typeChipClasses(t, false))
              }
            >
              {compact ? TYPE_GLYPHS[t] : TYPE_LABELS[t]}
            </button>
          ))}
        </div>
        {isAdmin ? (
          <div className="flex items-center gap-1">
            {isDraft ? (
              <button
                type="button"
                onClick={onSaveDraft}
                disabled={pending}
                title="save pin as-is"
                className="lift inline-flex items-center rounded-pill bg-pink-200 text-white border border-pink-200 shadow-soft hover:border-pink-400 px-2.5 py-1 text-[11px] font-semibold disabled:opacity-60"
              >
                ✓ save
              </button>
            ) : (
              <button
                type="button"
                onClick={onMove}
                disabled={pending}
                aria-label="move pin"
                title="move pin"
                className={
                  "rounded-full text-sm font-semibold bg-pink-50 text-pink-600 hover:bg-pink-100 transition-colors disabled:opacity-50 flex items-center justify-center " +
                  (compact ? "w-7 h-7 text-xs" : "w-8 h-8 sm:w-9 sm:h-9")
                }
              >
                ✥
              </button>
            )}
            <button
              type="button"
              onClick={onDelete}
              disabled={pending}
              aria-label={isDraft ? "discard draft" : "delete pin"}
              title={isDraft ? "discard draft" : "delete pin"}
              className={
                "rounded-full text-sm font-semibold bg-pink-100 text-pink-600 hover:bg-pink-200 transition-colors disabled:opacity-50 flex items-center justify-center " +
                (compact ? "w-7 h-7 text-xs" : "w-8 h-8 sm:w-9 sm:h-9")
              }
            >
              {isDraft ? "✕" : "🗑"}
            </button>
          </div>
        ) : null}
      </div>

      {/* Coords + region row */}
      <div className="flex items-baseline gap-2 flex-wrap">
        <span
          className={
            "inline-block rounded-pill bg-pink-100 text-pink-800 font-mono font-semibold " +
            (compact ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-xs")
          }
        >
          {coords}
        </span>
        <span
          className={
            "text-lavender-600 font-semibold " +
            (compact ? "text-[10px]" : "text-xs")
          }
        >
          <PlaceName body={body} lat={lat} lon={lon} />
        </span>
      </div>

      {/* Note */}
      {isAdmin ? (
        <textarea
          ref={noteRef}
          defaultValue={pin.note}
          onBlur={(e) => {
            if (e.target.value !== pin.note) onSaveNote(e.target.value);
          }}
          rows={compact ? 1 : 2}
          placeholder={compact ? "note…" : "leave yourself a little memory…"}
          className={
            // (Smaller than 16 px, and an iPhone zooms in on it.)
            "w-full bg-pink-50 border border-pink-100 rounded-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-200 resize-y text-[16px] " +
            (compact ? "px-2 py-1 sm:text-xs" : "px-3 py-2 sm:text-sm")
          }
        />
      ) : pin.note ? (
        <p
          className={
            "font-serif text-ink/85 leading-relaxed bg-pink-50 border border-pink-100 rounded-sm " +
            (compact ? "text-xs px-2 py-1" : "text-[15px] px-3 py-2")
          }
        >
          {pin.note}
        </p>
      ) : null}

      {/* Linked photos */}
      {pictures.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <p
              className={
                "uppercase tracking-wider font-semibold text-pink-600 " +
                (compact ? "text-[9px]" : "text-[11px]")
              }
            >
              photos
            </p>
            {isAdmin ? (
              <button
                type="button"
                onClick={onOpenPicker}
                disabled={pending}
                className={
                  "font-semibold text-pink-600 hover:text-pink-800 disabled:opacity-50 " +
                  (compact ? "text-[10px]" : "text-xs")
                }
              >
                {photosLabel}
              </button>
            ) : null}
          </div>
          <ul
            className={
              "grid gap-1.5 " +
              (compact ? "grid-cols-5" : "grid-cols-4 sm:grid-cols-6 gap-2")
            }
          >
            {pictures.slice(0, compact ? 5 : 18).map((p) => {
              const look = {
                "aria-label": `open ${p.name || "photo"}`,
                className:
                  "block w-full aspect-square rounded-sm overflow-hidden border border-pink-100 hover:border-pink-200 cursor-pointer",
                // eslint-disable-next-line @next/next/no-img-element
                children: <img src={optimizedSrc(p.src, 256)} alt="" loading="lazy" className="w-full h-full object-cover" />,
              };
              return (
                <li key={p.id}>
                  {p.photo ? <button type="button" onClick={() => onOpenPhoto(p.id)} {...look} /> : <Link href={p.href} {...look} />}
                </li>
              );
            })}
          </ul>
        </div>
      ) : isAdmin ? (
        <button
          type="button"
          onClick={onOpenPicker}
          disabled={pending}
          className={
            "self-start font-semibold text-pink-600 hover:text-pink-800 disabled:opacity-50 " +
            (compact ? "text-[10px]" : "text-xs")
          }
        >
          + link photos
        </button>
      ) : null}
    </div>
  );
}

function typeChipClasses(t: PinType, active: boolean): string {
  if (!active)
    return "bg-pink-50 text-pink-400 border-transparent hover:bg-pink-100 disabled:hover:bg-pink-50";
  switch (t) {
    case "travel":
      return "bg-pink-100 text-pink-800 border-pink-400";
    case "diary":
      return "bg-lavender-100 text-lavender-800 border-lavender-400";
    case "astronomy":
      return "bg-amber-100 text-amber-800 border-amber-400";
  }
}

