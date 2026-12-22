// Surface of the design system: the rounded area a panel is made of: white on the page, sunken inside a panel, the sky of a hero, or the night of the footer.
import { splitProps, type JSX, type ParentProps } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import styles from './Surface.module.css';

export type SurfaceProps = ParentProps<
  Omit<JSX.HTMLAttributes<HTMLElement>, 'style'> & {
    /**
     * `surface`: a white panel on the page, the default. `sunken`: a well inside a panel, rounded less.
     * `sky`: the front page's hero; what sits on it is glass or ink, and its text is `--color-text`.
     * `night`: the footer's dark panel, the same in both themes; its text is `--color-on-night`.
     */
    tone?: 'surface' | 'sunken' | 'sky' | 'night';
    /** The element it renders: `section` or `aside` when it is a part of the page with a heading, `footer` for the site's. */
    as?: 'div' | 'section' | 'aside' | 'footer';
  }
>;

export function Surface(props: SurfaceProps) {
  const [local, rest] = splitProps(props, ['tone', 'as', 'class', 'children']);

  return (
    <Dynamic
      component={local.as ?? 'div'}
      {...rest}
      class={[styles.surface, local.class].filter(Boolean).join(' ')}
      // A data attribute, not a class: a test or a devtools user reads the tone by name
      data-tone={local.tone ?? 'surface'}
    >
      {local.children}
    </Dynamic>
  );
}
