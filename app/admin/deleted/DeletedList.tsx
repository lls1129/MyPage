"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { requestRenderRepair } from "@/lib/compose/jobs";
import type { DeletedKind } from "@/lib/deleted";
import { optimizedSrc } from "@/lib/image-url";
import { photoDateLabel } from "@/lib/photo-date";
import type { DeletedItem } from "@/lib/supabase/deleted";
import { deleteForever, restoreDeleted } from "./actions";

const GROUPS: { kind: DeletedKind; title: string; one: string; many: string }[] = [
  { kind: "photo", title: "photos", one: "photo", many: "photos" },
  { kind: "astrophoto", title: "astrophotos", one: "astrophoto", many: "astrophotos" },
  { kind: "post", title: "blog posts", one: "post", many: "posts" },
  { kind: "pet", title: "pets", one: "pet", many: "pets" },
  { kind: "pin", title: "pins", one: "pin", many: "pins" },
];

export function DeletedList({ items }: { items: DeletedItem[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  function run(fn: () => Promise<{ ok: true; note?: string } | { ok: false; error: string }>) {
    start(async () => {
      setError(null);
      setNote(null);
      try {
        const r = await fn();
        if (!r.ok) {
          setError(r.error);
          return;
        }
        setNote(r.note ?? null);
        requestRenderRepair();
        router.refresh();
      } catch {
        setError("couldn’t reach the server.");
      }
    });
  }

  const told = note ? (
    <p role="status" className="rounded-md border border-lavender-200 bg-lavender-50 px-3 py-2 text-sm text-lavender-800">
      {note}
    </p>
  ) : null;
  if (items.length === 0) {
    return (
      <>
        {told ? <div className="mt-6">{told}</div> : null}
        <div className="mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-8 text-center">
          <p className="font-script text-pink-600 text-3xl">nothing here ✿</p>
          <p className="text-sm text-ink/80 mt-3">nothing has been deleted lately.</p>
        </div>
      </>
    );
  }

  return (
    <div className="mt-6 flex flex-col gap-8">
      {error ? <p className="text-xs text-pink-600 font-semibold">{error}</p> : null}
      {told}
      {GROUPS.map((g) => {
        const group = items.filter((i) => i.kind === g.kind);
        if (group.length === 0) return null;
        const ids = group.map((i) => i.id);
        const count = `${group.length} ${group.length === 1 ? g.one : g.many}`;
        return (
          <section key={g.kind} className="flex flex-col gap-3" data-testid={`deleted-${g.kind}`}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="label text-lavender-600 mr-1">
                {g.title} · {group.length}
              </h2>
              {group.length > 1 ? (
                <>
                  <Btn disabled={pending} onClick={() => run(() => restoreDeleted(g.kind, ids))}>
                    ↺ bring all back
                  </Btn>
                  <Btn
                    danger
                    disabled={pending}
                    onClick={() => {
                      if (confirm(`Delete ${count} forever? This can’t be undone.`)) run(() => deleteForever(g.kind, ids));
                    }}
                  >
                    ✕ delete all forever
                  </Btn>
                </>
              ) : null}
            </div>
            <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {group.map((item) => (
                <li
                  key={item.id}
                  data-deleted-id={item.id}
                  className="rounded-md bg-white border border-pink-100 shadow-soft overflow-hidden flex flex-col"
                >
                  <div className="aspect-square bg-pink-50 flex items-center justify-center">
                    {item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={optimizedSrc(item.image, 384)} alt="" loading="lazy" className="w-full h-full object-cover" />
                    ) : (
                      <span aria-hidden className="font-script text-pink-200 text-5xl">✿</span>
                    )}
                  </div>
                  <div className="p-2.5 flex flex-col gap-1.5 flex-1">
                    <p className="font-script text-pink-800 text-lg leading-tight line-clamp-2">{item.name}</p>
                    <p className="text-[11px] text-lavender-600 font-semibold mb-auto">
                      deleted {photoDateLabel(item.removed_at, "short")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <Btn
                        label={`bring back ${item.name}`}
                        disabled={pending}
                        onClick={() => run(() => restoreDeleted(item.kind, [item.id]))}
                      >
                        ↺ bring back
                      </Btn>
                      <Btn
                        danger
                        label={`delete ${item.name} forever`}
                        disabled={pending}
                        onClick={() => {
                          if (confirm(`Delete “${item.name}” forever? This can’t be undone.`))
                            run(() => deleteForever(item.kind, [item.id]));
                        }}
                      >
                        ✕ forever
                      </Btn>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Btn({
  children,
  label,
  onClick,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  label?: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={
        "rounded-pill px-2.5 py-1 text-[11px] font-semibold border transition-colors disabled:opacity-50 disabled:cursor-wait " +
        (danger
          ? "bg-white text-pink-800 border-pink-200 hover:border-pink-400"
          : "bg-pink-50 text-pink-800 border-pink-100 hover:border-pink-300")
      }
    >
      {children}
    </button>
  );
}
