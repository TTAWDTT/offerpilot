export function reveal(element: HTMLElement | null, offset = 0) {
  if (!element) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return element.animate(
    [
      { opacity: 0.72, transform: `translateX(${reduced ? 0 : offset}px)` },
      { opacity: 1, transform: 'none' }
    ],
    { duration: reduced ? 130 : 220, easing: 'cubic-bezier(.22, .75, .16, 1)' }
  );
}
