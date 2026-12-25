/** A strip of tape at the top of something that's stuck on the page.
 *  (Its stripes are a plain colour from globals.css: with a `color-mix()` in
 *  there, Firefox draws hairlines.) */
export const Tape = () => (
  <span
    aria-hidden
    className="absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 rotate-2 bg-pink-100/85 shadow-[0_1px_3px_rgba(153,53,86,0.15)] [background-image:repeating-linear-gradient(135deg,transparent_0_6px,var(--mw-stripe,rgb(255_255_255/0.6))_6px_9px)]"
  />
);
