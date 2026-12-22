// A Service shown by its logo alone: the front page's ball, as a picture of its own, in the sizes the screens use.
import { BALL_RADIUS, ServiceBallFace } from './ServiceBall.tsx';
import styles from './ServiceLogo.module.css';

export type ServiceLogoProps = {
  service: { id: string; name: string };
  /** `small` in a line of text ("Services used"), `medium` on a card, `large` on the account slides. */
  size: 'small' | 'medium' | 'large';
  /**
   * Read as the Service's name, where the logo is the only thing saying which Service it is. Leave it out where a
   * text beside it already names the Service: the logo is then decoration.
   */
  named?: boolean;
};

export function ServiceLogo(props: ServiceLogoProps) {
  // The rim of the disc reaches 3 units past its radius
  const box = BALL_RADIUS + 3;
  return (
    <svg
      class={styles.logo}
      data-size={props.size}
      data-ball=""
      viewBox={`${-box} ${-box} ${2 * box} ${2 * box}`}
      role={props.named ? 'img' : undefined}
      aria-label={props.named ? props.service.name : undefined}
      aria-hidden={props.named ? undefined : 'true'}
    >
      {/* The name on hover too, for someone who does not know the logo */}
      {props.named && <title>{props.service.name}</title>}
      <ServiceBallFace service={props.service} />
    </svg>
  );
}
