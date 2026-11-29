"use client";

// Admin meal library editor: add your own meal (e.g. a family recipe)
// or edit a library meal's details. Saved TheMealDB snapshots aren't
// edited here (they mirror the source), only library meals.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Meal } from "@/lib/supabase/meals";
import { lockBodyScroll } from "@/lib/scroll-lock";
import { createMeal, updateMeal } from "./actions";

const MOOD_OPTIONS = ["cozy", "light", "fast", "fancy", "spicy", "slow"] as const;

const inputCls =
  "w-full bg-pink-50 border border-pink-100 rounded-sm px-3 py-2 text-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-200";

export function MealEditor({
  meal,
  onClose,
  onSaved,
}: {
  /** null = add a new meal. */
  meal: Meal | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => lockBodyScroll(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const [name, setName] = useState(meal?.name ?? "");
  const [tagline, setTagline] = useState(meal?.tagline ?? "");
  const [glyph, setGlyph] = useState(meal?.glyph ?? "");
  const [moods, setMoods] = useState<string[]>(meal?.moods ?? []);
  const [cuisine, setCuisine] = useState(meal?.cuisine ?? "");
  const [minutes, setMinutes] = useState(meal?.time_minutes != null ? String(meal.time_minutes) : "");
  const [ingredients, setIngredients] = useState((meal?.ingredients ?? []).join(", "));
  const [detail, setDetail] = useState((meal?.ingredients_detail ?? []).join("\n"));
  const [instructions, setInstructions] = useState(meal?.instructions ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("name is required");
      return;
    }
    setSaving(true);
    setError(null);
    const input = {
      name,
      tagline,
      glyph,
      moods,
      cuisine,
      time_minutes: minutes.trim() ? Number(minutes) : null,
      ingredients: ingredients.split(","),
      ingredients_detail: detail.split("\n"),
      instructions,
    };
    try {
      const res = meal ? await updateMeal(meal.id, input) : await createMeal(input);
      if (!res.ok) {
        setError(res.message ?? "couldn’t save.");
        return;
      }
      onSaved(res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[110] bg-skynavy-900/85 backdrop-blur-sm overflow-y-auto" onClick={onClose}>
      <div className="flex min-h-full items-center justify-center p-4">
        <form
          onSubmit={save}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[520px] rounded-lg bg-white border border-pink-100 shadow-soft p-6 flex flex-col gap-3"
          aria-label={meal ? "edit meal" : "add a meal"}
        >
          <div className="flex items-baseline justify-between gap-3">
            <p className="label text-lavender-600">{meal ? "edit meal" : "add a meal"}</p>
            <button type="button" onClick={onClose} aria-label="close" className="text-pink-600 text-sm font-semibold hover:text-pink-800">
              ✕
            </button>
          </div>

          <div className="grid grid-cols-[1fr_72px] gap-2">
            <label className="flex flex-col gap-1">
              <span className="label text-pink-600">name</span>
              <input name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="grandma's congee" className={inputCls} autoFocus required maxLength={120} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="label text-pink-600">glyph</span>
              <input name="glyph" value={glyph} onChange={(e) => setGlyph(e.target.value)} placeholder="🍲" className={inputCls + " text-center"} maxLength={8} />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="label text-pink-600">tagline</span>
            <input name="tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="warm, slurpy, 15 min" className={inputCls} maxLength={200} />
          </label>

          <div className="flex flex-col gap-1">
            <span className="label text-pink-600">moods</span>
            <div className="flex flex-wrap gap-1.5">
              {MOOD_OPTIONS.map((m) => {
                const on = moods.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setMoods((cur) => (on ? cur.filter((x) => x !== m) : [...cur, m]))}
                    className={
                      "rounded-pill border px-2.5 py-0.5 text-[12px] font-semibold " +
                      (on ? "bg-pink-300 text-white border-pink-300" : "bg-white text-pink-800 border-pink-200 hover:border-pink-400")
                    }
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="label text-pink-600">cuisine</span>
              <input name="cuisine" value={cuisine} onChange={(e) => setCuisine(e.target.value)} placeholder="chinese" className={inputCls} maxLength={40} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="label text-pink-600">minutes</span>
              <input name="minutes" type="number" min={0} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="30" className={inputCls} />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="label text-pink-600">key ingredients</span>
            <input name="ingredients" value={ingredients} onChange={(e) => setIngredients(e.target.value)} placeholder="rice, ginger, scallion" className={inputCls} />
            <span className="text-[11px] text-lavender-600">comma-separated · used by the “what’s in the fridge” filter</span>
          </label>

          <label className="flex flex-col gap-1">
            <span className="label text-pink-600">ingredient list</span>
            <textarea name="ingredients_detail" value={detail} onChange={(e) => setDetail(e.target.value)} rows={4} placeholder={"1 cup jasmine rice\n8 cups water\n1 thumb ginger, sliced"} className={inputCls + " resize-y"} />
            <span className="text-[11px] text-lavender-600">one per line</span>
          </label>

          <label className="flex flex-col gap-1">
            <span className="label text-pink-600">instructions</span>
            <textarea name="instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={5} placeholder="rinse the rice, simmer low for an hour, stirring now and then…" className={inputCls + " resize-y"} />
          </label>

          {error ? <p className="text-xs text-pink-600 font-semibold" role="alert">{error}</p> : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="lift rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-4 py-2 text-sm font-semibold">
              cancel
            </button>
            <button type="submit" disabled={saving} className="lift rounded-pill bg-pink-200 text-white border border-pink-200 shadow-soft hover:border-pink-400 px-4 py-2 text-sm font-semibold disabled:opacity-60">
              {saving ? "saving…" : meal ? "save" : "add meal"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
