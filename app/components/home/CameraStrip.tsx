import Link from "next/link";
import { PhotoBooth } from "../drawings";

/** The way to the camera, with what it can do. */
export function CameraStrip() {
  return (
    <Link href="/camera" data-testid="camera-strip" className="lift group flex items-center gap-5 rounded-lg border border-pink-100 bg-white p-5 shadow-soft hover:border-pink-200 sm:gap-8 sm:p-6">
      <span className="w-[104px] shrink-0 sm:w-[132px]">
        <PhotoBooth />
      </span>
      <span className="min-w-0">
        <span className="label block text-pink-600">camera ✦</span>
        <span className="mt-1 block font-script text-[28px] leading-tight text-pink-800 sm:text-[32px]">say cheese</span>
        <span className="mt-1 block text-sm text-ink/80">cat ears for a selfie, a starry sky over a castle, a postcard from where you are.</span>
        <span className="mt-2 block text-xs font-semibold text-pink-600 group-hover:text-pink-800">open the camera →</span>
      </span>
    </Link>
  );
}
