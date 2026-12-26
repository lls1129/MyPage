"use client";

import { canUndoDelete, deleteQuestion } from "@/lib/deleted";
import { useEffect, useEffectEvent, useMemo, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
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
import { useWikiThumbs, wikiThumbKey } from "./useWikiThumbs";
import { PinPanel } from "./PinPanel";
import type { GlobePin } from "./GlobeScene";
import { FlatMap } from "./FlatMap";
import { latLonOf, pinPositionAt, positionOf, type PinPosition } from "@/lib/pin-position";
import { darkBars } from "@/lib/theme-client";
import { Icon } from "../components/Icon";

// Only for the admin, so visitors don't have to download it.
const PhotoPicker = dynamic(() => import("../components/PhotoPicker").then((m) => m.PhotoPicker));
const MoveBar = dynamic(() => import("./MoveBar").then((m) => m.MoveBar));
const RecentlyDeletedLink = dynamic(() => import("../components/DeletedNotice").then((m) => m.RecentlyDeletedLink));

// three.js lives in its own chunk; the dark gradient behind it shows
// while it loads. A flat map takes over where that can't work.
const GlobeScene = dynamic(
  () => (canDraw3D() ? import("./GlobeScene").then((m) => m.default).catch(() => FlatMap) : Promise.resolve(FlatMap)),
  { ssr: false, loading: Waiting }
);

/** Where the globe will be, until it has been downloaded. */
function Waiting() {
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <div className="aspect-square h-[78%] max-w-[82%] animate-pulse rounded-full bg-[radial-gradient(circle_at_32%_30%,#4b5fb0_0%,#26306e_45%,#12123a_78%)] shadow-[0_0_60px_12px_rgba(150,120,230,0.35)] motion-reduce:animate-none" />
      <p className="absolute font-script text-xl text-cream/80">one moment, it’s on its way ✦</p>
    </div>
  );
}

/** Some browsers have 3D switched off, such as an iPhone in Lockdown Mode. */
function canDraw3D(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
}

const DRAFT_PREFIX = "draft-";
const isDraftId = (id: string) => id.startsWith(DRAFT_PREFIX);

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
    if (movingId) {
      moveTo(movingId, point);
      return;
    }
    setMoved(null);

    // In popup mode, an open popup gets dismissed by the first off-pin tap
    // — same idiom as a modal. The admin's next tap then drops a new draft.
    if (pinMode === "popup" && (selected || draft)) {
      discardDraftIfAny();
      setSelectedId(null);
      setError(null);
      return;
    }
    if (!isAdmin) return;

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

  function handleSelectPin(id: string | null) {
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
    const asBefore = darkBars();
    return () => {
      document.body.style.overflow = prev;
      asBefore();
    };
  }, [fullscreen]);
  // Escape goes back one step: it ends moving a pin, leaves the note (which
  // saves it), closes the pin, and ends fullscreen, in this order.
  const goBack = useEffectEvent(() => {
    if (pickerOpen || lightboxIndex !== null) return; // those do it themselves
    const typing = document.activeElement;
    if (movingId) setMovingId(null);
    else if (typing instanceof HTMLTextAreaElement) typing.blur();
    else if (selected) handleClosePin();
    else setFullscreen(false);
  });
  const canGoBack = fullscreen || Boolean(movingId) || Boolean(selected);
  useEffect(() => {
    if (!canGoBack) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") goBack();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [canGoBack]);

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
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <BodyButton active={body === "earth"} count={counts.earth} onClick={() => handleSwitchBody("earth")}>
          <Icon name="earth" /> earth
        </BodyButton>
        <BodyButton active={body === "moon"} count={counts.moon} onClick={() => handleSwitchBody("moon")}>
          <Icon name="moon" /> moon
        </BodyButton>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => setFullscreen(true)}
          title="enter fullscreen"
          aria-label="fullscreen"
          className="lift inline-flex h-9 items-center gap-1.5 rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-3 text-xs font-semibold"
        >
          <span aria-hidden className="text-sm leading-none">⤢</span>
          <span className="max-sm:hidden">fullscreen</span>
        </button>
      </div>

      <div
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onPointerCancel={handlePointerLeave}
        data-testid="globe"
        className={
          "bg-[radial-gradient(ellipse_at_center,#1a1530_0%,#0a0818_100%)] overflow-hidden " +
          (fullscreen
            ? "fixed inset-0 z-[120]"
            : // (`w-full`: Safari and Firefox would keep to the 4:3 and leave a gap beside it.)
              "relative w-full aspect-[4/5] sm:aspect-[4/3] max-h-[84svh] rounded-lg border-2 border-[var(--mw-surface,#fff)] shadow-soft")
        }
      >
        {fullscreen ? (
          <button
            type="button"
            onClick={() => setFullscreen(false)}
            aria-label="exit fullscreen"
            title="exit fullscreen"
            className="theme-keep absolute top-[max(0.75rem,env(safe-area-inset-top))] right-4 z-[115] h-9 rounded-pill px-3.5 text-xs font-semibold bg-skynavy-900/55 text-cream border border-white/25 backdrop-blur-sm hover:bg-skynavy-500"
          >
            ✕ exit
          </button>
        ) : (
          <>
            <span aria-hidden className="absolute top-3 left-4 z-10 text-cream/60 text-base pointer-events-none">
              ✦
            </span>
            <span aria-hidden className="absolute top-3 right-4 z-10 text-cream/60 text-lg pointer-events-none">
              ✿
            </span>
          </>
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

      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 px-1 text-xs font-semibold text-lavender-600 sm:justify-between">
        <p className="text-balance max-sm:text-center">
          drag to turn · <span className="pointer-coarse:hidden">scroll</span>
          <span className="hidden pointer-coarse:inline">pinch</span> to come closer ·{" "}
          {isAdmin ? "tap the ground to drop a pin, then type a note or pick a photo to keep it" : "tap a pin to read its note"}
        </p>
        <label className="inline-flex items-center gap-2" title="how fast the globe turns under your finger">
          turning speed
          <input
            type="range"
            min={0.1}
            max={1.0}
            step={0.05}
            value={dragSpeed}
            onChange={(e) => setDragSpeed(parseFloat(e.target.value))}
            className="w-24"
          />
        </label>
      </div>

      {isAdmin ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-pink-100 bg-white/60 px-3.5 py-2.5">
          <span className="text-[11px] font-semibold text-ink/60">for everyone:</span>
          <ToggleBtn active={pinMode === "popup"} disabled={pending} onClick={handleTogglePinMode} title="notes open on the globe ↔ below it">
            {pinMode === "popup" ? "✓ popups" : "popups"}
          </ToggleBtn>
          <ToggleBtn active={pinDisplay === "card"} disabled={pending} onClick={handleTogglePinDisplay} title="pins with a picture ↔ small dots">
            {pinDisplay === "card" ? "✓ cards" : "cards"}
          </ToggleBtn>
          {pinDisplay === "card" ? (
            <ToggleBtn active={cardPhoto === "always"} disabled={pending} onClick={handleToggleCardPhoto} title="pictures on all pins ↔ only on the chosen one">
              {cardPhoto === "always" ? "✓ always-photo" : "always-photo"}
            </ToggleBtn>
          ) : null}
          <span className="flex-1" />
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
        </div>
      ) : null}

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
