import Link from "next/link";
import { Creature } from "./yours/Creature";
import { PetName } from "./PetName";

/** The way to the virtual pet, wherever pets or games are. */
export function PetDoor({ className = "" }: { className?: string }) {
  return (
    <Link href="/pets/yours" data-pet-door className={`group lift flex items-center gap-4 rounded-lg border-2 border-pink-100 bg-white p-4 shadow-soft hover:border-pink-200 sm:gap-6 sm:px-6 ${className}`}>
      <svg viewBox="-128 -172 256 182" aria-hidden className="h-24 shrink-0 sm:h-28" fill="none">
        <g transform="translate(-62 0) scale(.86)">
          <Creature looks={{ kind: "bunny", fur: "milk", mark: "plain", has: { head: "sprout" } }} face="happy" />
        </g>
        <g transform="translate(58 0) scale(.86)">
          <Creature looks={{ kind: "cat", fur: "honey", mark: "plain", has: { neck: "bell" } }} />
        </g>
      </svg>
      <span className="min-w-0">
        <span className="label block text-[10px] text-lavender-600 sm:text-[11px]">a virtual pet</span>
        <PetName />
      </span>
    </Link>
  );
}
