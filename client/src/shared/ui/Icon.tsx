// Icon of the clients: a drawing picked by name, in the text colour and the theme's icon size, hidden from screen readers unless it carries a label.
import { For } from 'solid-js';
import { icons, type IconName } from './icons.ts';
import styles from './Icon.module.css';

export type IconProps = {
  name: IconName;
  /** Already translated. Give one only when the icon is the whole content of a control (an icon-only button): it becomes the name read aloud. Next to a text, leave it out. */
  label?: string;
};

export function Icon(props: IconProps) {
  return (
    <svg
      class={styles.icon}
      viewBox="0 0 20 20"
      // Decorative by default: a screen reader would otherwise read a shape that repeats the text beside it
      role={props.label ? 'img' : undefined}
      aria-label={props.label}
      aria-hidden={props.label ? undefined : true}
    >
      <For each={icons[props.name]}>{(d) => <path d={d} />}</For>
    </svg>
  );
}
