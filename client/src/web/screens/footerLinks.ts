// Links of the site footer, as data: a column, a group in it or a link is one entry here, and SiteFooter draws them all.
import type { PlainMessageKey } from '../../shared/i18n/i18n.tsx';
import { APP_HOME } from './account/accountParts.tsx';
import { DS_PATH, partPath } from './designSystem/parts.ts';

export type FooterLink = {
  label: PlainMessageKey;
  /** A path of this site. */
  href: string;
  /** Who sees it: `guest` only while logged out, `member` only while logged in; everyone when left out. */
  audience?: 'guest' | 'member';
  /** Links under this one, drawn indented: the parts of what it leads to. */
  children?: readonly FooterLink[];
};

export type FooterColumn = {
  /** The column's heading. */
  title: PlainMessageKey;
  /** Its links in groups, a theme each, with a rule between one group and the next. */
  groups: readonly (readonly FooterLink[])[];
};

/** The footer's columns, left to right. A column whose links are all hidden for the current visitor is not drawn. */
export const footerColumns: readonly FooterColumn[] = [
  {
    title: 'footer.product',
    groups: [
      [
        { label: 'nav.workflows', href: APP_HOME, audience: 'member' },
        { label: 'home.start', href: '/register', audience: 'guest' },
        { label: 'login.title', href: '/login', audience: 'guest' },
      ],
    ],
  },
  {
    title: 'footer.design',
    groups: [
      [
        {
          label: 'ds.title',
          href: DS_PATH,
          children: [
            { label: 'ds.group.foundations', href: partPath('colours') },
            { label: 'ds.group.components', href: partPath('buttons') },
          ],
        },
      ],
    ],
  },
];
