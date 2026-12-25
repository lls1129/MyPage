"use client";

import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Pin, PinBody, PinType } from "@/lib/supabase/pins";
import type { Photo } from "@/lib/supabase/photos";
import {
  createPin,
  updatePinNote,
  updatePinType,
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
import { TYPE_LABELS, TYPE_GLYPHS } from "./pin-style";
import type { GlobePin } from "./GlobeScene";
import { FlatMap } from "./FlatMap";
import { latLonOf } from "@/lib/pin-position";

// Only the admin links photos, so visitors don't have to download it.
const PhotoPicker = dynamic(() => import("../components/PhotoPicker").then((m) => m.PhotoPicker));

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

function approxRegion(lat: number, lon: number, body: PinBody): string {
  if (body === "moon") {
    if (lat > 30) return "Northern highlands";
    if (lat < -30) return "Southern highlands";
    if (lon > -90 && lon < 90) return "Near side · mare region";
    return "Far side";
  }
  const a = Math.abs(lat);
  if (a > 66) return lat > 0 ? "Arctic region" : "Antarctic region";
  if (lon > -170 && lon < -50 && lat > -55)
    return a > 23 ? "Americas" : "Equatorial Americas";
  if (lon > -20 && lon < 50 && lat > -35) return "Africa or Europe";
  if (lon > 50 && lon < 145 && lat > -10) return "Asia";
  if (lon > 110 && lon < 155 && lat < -10) return "Australia or Oceania";
  return "Open ocean";
}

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
  linkedPhotoLookup,
  initialPinId = null,
}: {
  /** Deep link (/explore?pin=<id>, e.g. from search): open on that pin. */
  initialPinId?: string | null;
  initialPins: Pin[];
  isAdmin: boolean;
  initialPinMode: ExplorePinMode;
  initialPinDisplay: PinDisplayMode;
  initialCardPhoto: CardPhotoMode;
  linkedPhotoLookup: Record<string, Photo>;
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

  // Always-photo mode: Earth pins with no linked photo fall back to the
  // nearest Wikipedia article image (fetched lazily, cached per device).
  // Moon pins keep their type glyph — Wikipedia has no lunar geodata.
  const wikiThumbPoints = useMemo(
    () =>
      allForBody
        .filter((p) => p.body === "earth" && p.photo_ids.length === 0 && !isDraftId(p.id))
        .map((p) =>
          latLonOf([p.position_x, p.position_y, p.position_z])
        ),
    [allForBody]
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

  // Resolve linked photo objects for the panel from the page-level lookup —
  // public-readable, no server roundtrip per selection. Drafts have no
  // committed photos so they get an empty list.
  const selectedPhotoIds = selected?.photo_ids ?? [];
  const linkedPhotos = useMemo<Photo[]>(() => {
    if (!selected || selectedIsDraft) return [];
    return selectedPhotoIds
      .map((id) => linkedPhotoLookup[id])
      .filter((p): p is Photo => Boolean(p));
  }, [selected, selectedIsDraft, selectedPhotoIds, linkedPhotoLookup]);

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
  }, [selected?.id, selected?.type, selected?.body, selectedIsDraft]);

  function discardDraftIfAny() {
    if (draft) setDraft(null);
  }

  function handleBodyClick(point: [number, number, number]) {
    if (dragJustEndedRef.current) return;
    if (!isAdmin) return;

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
  }

  function handleSwitchBody(next: PinBody) {
    setBody(next);
    setSelectedId(null);
    discardDraftIfAny();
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
    if (!confirm("Delete this pin?")) return;
    const id = selected.id;
    setPins((prev) => prev.filter((p) => p.id !== id));
    setSelectedId(null);
    startTransition(async () => {
      const r = await deletePin(id);
      if (!r.ok) setError(r.error ?? "Delete failed.");
      else router.refresh();
    });
  }

  function handleClearAll() {
    if (!confirm(`Delete ALL ${counts[body]} pin${counts[body] === 1 ? "" : "s"} on ${body}?`))
      return;
    setPins((prev) => prev.filter((p) => p.body !== body));
    setSelectedId(null);
    discardDraftIfAny();
    startTransition(async () => {
      const r = await clearPinsForBody(body);
      if (!r.ok) setError(r.error ?? "Clear failed.");
      else router.refresh();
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
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setFullscreen(false);
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [fullscreen]);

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
    // pin with a linked photo gets its first photo as the cover; in
    // on-select mode, only the currently selected pin shows one
    // (matching pre-existing behavior).
    const showAlways = cardPhoto === "always";
    let photoThumbUrl: string | null = null;
    if (pinDisplay === "card" && pin.photo_ids.length > 0) {
      if (showAlways) {
        photoThumbUrl = (linkedPhotoLookup[pin.photo_ids[0]]?.rendered_url || linkedPhotoLookup[pin.photo_ids[0]]?.image_url) ?? null;
      } else if (pin.id === selected?.id) {
        photoThumbUrl = (linkedPhotos[0]?.rendered_url || linkedPhotos[0]?.image_url) ?? null;
      }
    } else if (
      pinDisplay === "card" &&
      showAlways &&
      pin.body === "earth" &&
      !isDraftId(pin.id)
    ) {
      const { lat, lon } = latLonOf([
        pin.position_x,
        pin.position_y,
        pin.position_z,
      ]);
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
          display={pinDisplay}
          onSelectPin={handleSelectPin}
          popup={
            pinMode === "popup" && selected
              ? {
                  pin: selected,
                  content: (
                    <PinPanel
                      pin={selected}
                      body={body}
                      isAdmin={isAdmin}
                      isDraft={selectedIsDraft}
                      pending={pending}
                      linkedPhotos={linkedPhotos}
                      onSetType={handleSetType}
                      onSaveNote={handleNoteSave}
                      onSaveDraft={handleSaveDraft}
                      onDelete={handleDeleteSelected}
                      onOpenPicker={() => setPickerOpen(true)}
                      onClose={handleClosePin}
                      onOpenLightbox={(i) => setLightboxIndex(i)}
                      compact
                    />
                  ),
                }
              : null
          }
          controlsRef={controlsRef}
          autoRotate={!selected}
          dragSpeed={dragSpeed}
          focusPin={initialPinId ? initialPins.find((p) => p.id === initialPinId) ?? null : null}
        />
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
          linkedPhotos={linkedPhotos}
          onSetType={handleSetType}
          onSaveNote={handleNoteSave}
          onSaveDraft={handleSaveDraft}
          onDelete={handleDeleteSelected}
          onOpenPicker={() => setPickerOpen(true)}
          onClose={handleClosePin}
          onOpenLightbox={(i) => setLightboxIndex(i)}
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
          <FeedCard feed={feed} linkedPhotos={linkedPhotos} />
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
          initialSelected={selectedPhotoIds}
          onClose={() => setPickerOpen(false)}
          onSave={handleSavePhotoLinks}
        />
      ) : null}

      {lightboxIndex !== null && linkedPhotos.length > 0 ? (
        <Lightbox
          photos={linkedPhotos}
          index={Math.min(lightboxIndex, linkedPhotos.length - 1)}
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
  linkedPhotos,
  compact = false,
  onSetType,
  onSaveNote,
  onSaveDraft,
  onDelete,
  onOpenPicker,
  onClose,
  onOpenLightbox,
}: {
  pin: Pin | null;
  body: PinBody;
  isAdmin: boolean;
  isDraft: boolean;
  pending: boolean;
  linkedPhotos: Photo[];
  compact?: boolean;
  onSetType: (t: PinType) => void;
  onSaveNote: (note: string) => void;
  onSaveDraft: () => void;
  onDelete: () => void;
  onOpenPicker: () => void;
  onClose: () => void;
  onOpenLightbox: (index: number) => void;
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

  const { lat, lon } = latLonOf([pin.position_x, pin.position_y, pin.position_z]);
  const region = approxRegion(lat, lon, body);
  const coords = formatCoords(lat, lon);

  // The compact layout is roughly half the height of the inline one — chip
  // row collapses to glyph-only buttons, coords + region merge into a single
  // small line, the textarea starts at one row, and the linked-photos row
  // is hidden entirely when there are none (admin gets a tiny "+ photos"
  // link instead of a full empty section).
  const photosLabel =
    linkedPhotos.length === 0 ? "+ photos" : `edit (${linkedPhotos.length})`;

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
      <div className="flex items-center justify-between gap-2 pr-4">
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
                "rounded-pill border transition-colors " +
                (compact ? "w-7 h-7 text-sm " : "px-3 py-1.5 text-xs font-semibold ") +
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
            ) : null}
            <button
              type="button"
              onClick={onDelete}
              disabled={pending}
              aria-label={isDraft ? "discard draft" : "delete pin"}
              title={isDraft ? "discard draft" : "delete pin"}
              className={
                "rounded-full text-sm font-semibold bg-pink-100 text-pink-600 hover:bg-pink-200 transition-colors disabled:opacity-50 flex items-center justify-center " +
                (compact ? "w-7 h-7 text-xs" : "w-9 h-9")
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
          {region}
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
            "w-full bg-pink-50 border border-pink-100 rounded-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-200 resize-y " +
            (compact ? "px-2 py-1 text-xs" : "px-3 py-2 text-sm")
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
      {linkedPhotos.length > 0 ? (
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
            {linkedPhotos.slice(0, compact ? 5 : 18).map((p, i) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onOpenLightbox(i)}
                  aria-label={`open ${p.caption || "photo"}`}
                  className="block w-full aspect-square rounded-sm overflow-hidden border border-pink-100 hover:border-pink-200 cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={optimizedSrc(p.rendered_url || p.image_url, 256)}
                    alt={p.caption || ""}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </button>
              </li>
            ))}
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

