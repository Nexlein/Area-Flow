// Whether the person asked their system for less motion: for animations CSS cannot stop, such as SVG's and timers.

/** base.css already stills CSS animations under this setting; SMIL animations and JavaScript timers must ask themselves. */
export function prefersReducedMotion(): boolean {
  // matchMedia is missing in some test environments: no preference then
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
