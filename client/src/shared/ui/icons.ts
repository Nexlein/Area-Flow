// Every icon of the clients, stored by name as SVG paths on a 20×20 grid: the one list `Icon` draws from and the `/icons` gallery shows.
// Drawn for this project (no third-party artwork, so no licence to carry). Strokes only: colour and size come from the theme.

/** Name an icon by what it shows, not where it is used: `x-circle`, not `error`, so any screen can reuse it. */
export const icons = {
  'alert-triangle': ['M10 2.5 18 17H2z', 'M10 8v4M10 14.5v.01'],
  'arrow-down': ['M10 4v12', 'm5 11 5 5 5-5'],
  'arrow-up': ['M10 16V4', 'm5 9 5-5 5 5'],
  'check-circle': ['M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'm6.5 10.5 2.5 2.5 4.5-5'],
  'info-circle': ['M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M10 9v5M10 6.5v.01'],
  plus: ['M10 4v12M4 10h12'],
  trash: ['M3.5 5.5h13', 'M8 5.5v-2h4v2', 'm5 5.5.8 11h8.4l.8-11', 'M8.5 9v4.5M11.5 9v4.5'],
  x: ['m5 5 10 10M15 5 5 15'],
  'x-circle': ['M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'm7 7 6 6M13 7l-6 6'],
} as const satisfies Record<string, readonly string[]>;

/** A name in the list above: an unknown one fails the typecheck. */
export type IconName = keyof typeof icons;

/** Every name, in alphabetical order, for the gallery. */
export const iconNames = Object.keys(icons).sort() as IconName[];
