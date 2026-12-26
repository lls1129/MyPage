"use client";

import { useSyncExternalStore } from "react";

/** The name of this visitor's pet. (Only that, so that a door stays light.) */
function name(): string {
  try {
    const v = JSON.parse(localStorage.getItem("mw_pet") ?? "null")?.name;
    return typeof v === "string" ? v.slice(0, 40) : "";
  } catch {
    return "";
  }
}
const never = () => () => {};

export function PetName() {
  const its = useSyncExternalStore(never, name, () => "");
  return (
    <>
      <span className="mt-0.5 block font-script text-[25px] leading-tight text-pink-800 sm:text-[28px]">{its ? `${its} is waiting for you` : "a little one of your own"}</span>
      <span className="mt-1 block text-[13px] leading-snug text-ink/80 sm:text-sm">{its ? "have a look how it’s doing, and what it has found." : "choose it, name it, feed it and dress it up. it lives in your browser."}</span>
      <span className="mt-2 block text-xs font-semibold text-pink-600">{its ? "go and see →" : "meet it →"}</span>
    </>
  );
}
