// The bar for several photos and the note after deleting lie along the
// bottom edge of the screen. They say how high they are, so that the small
// things down there ("back to top", the note about pictures) can move out of
// their way:  bottom: calc(1rem + var(--mw-bottom, 0px))

const bars = new Set<HTMLElement>();
let observer: ResizeObserver | null = null;

function measure() {
  const height = Math.max(0, ...[...bars].map((bar) => bar.offsetHeight));
  document.documentElement.style.setProperty("--mw-bottom", height ? `${height + 8}px` : "0px");
}

/** For the bar itself: `<div ref={atTheBottom}>`. */
export function atTheBottom(bar: HTMLElement | null) {
  if (!bar) return;
  observer ??= new ResizeObserver(measure);
  bars.add(bar);
  observer.observe(bar);
  measure();
  return () => {
    observer?.unobserve(bar);
    bars.delete(bar);
    measure();
  };
}
