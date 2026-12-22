// The parts of the design-system site, in sidebar order: the one list the sidebar, the overview and the route table read.
import type { PlainMessageKey } from '../../../shared/i18n/i18n.tsx';

export type PartSlug =
  | 'colours'
  | 'typography'
  | 'shape'
  | 'elevation'
  | 'spacing'
  | 'buttons'
  | 'surfaces'
  | 'cards'
  | 'forms'
  | 'navigation'
  | 'services';

export type PartGroup = {
  /** The group's name in the sidebar and on the overview. */
  title: PlainMessageKey;
  slugs: readonly PartSlug[];
};

/** Foundations are the tokens, Components what is built from them: read top to bottom, each part only uses what comes before. */
export const groups: readonly PartGroup[] = [
  {
    title: 'ds.group.foundations',
    slugs: ['colours', 'typography', 'shape', 'elevation', 'spacing'],
  },
  {
    title: 'ds.group.components',
    slugs: ['buttons', 'surfaces', 'cards', 'forms', 'navigation', 'services'],
  },
];

export const DS_PATH = '/design-system';

export function partPath(slug: PartSlug): string {
  return `${DS_PATH}/${slug}`;
}

export function partTitle(slug: PartSlug): PlainMessageKey {
  return `ds.${slug}.title`;
}

export function partLead(slug: PartSlug): PlainMessageKey {
  return `ds.${slug}.lead`;
}
