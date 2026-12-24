import { optimizedSrc } from "@/lib/image-url";

/** The round picture of whoever this site belongs to; a flower without one. */
export function BioPicture({ url, className }: { url: string | null; className: string }) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={optimizedSrc(url, 384)} alt="" className={`rounded-full object-cover bg-pink-100 shrink-0 ${className}`} />
    );
  }
  return (
    <div
      aria-hidden
      className={`rounded-full bg-pink-100 shrink-0 flex items-center justify-center font-script text-pink-800 ${className}`}
    >
      ✿
    </div>
  );
}
