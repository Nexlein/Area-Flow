// The "+" between two blocks: adds a step there, or asks "step or condition?" where a condition may go.
import { createSignal, Show } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Icon } from '../../shared/ui/Icon.tsx';
import { useBuilder } from './BuilderContext.ts';
import { addCondition, canAddCondition, insertStep, type Place } from './model.ts';
import { focusBlock } from './focus.ts';
import styles from './Builder.module.css';

export type AddSlotProps = {
  place: Place;
  /** Where in the list the new block goes: 0 puts it first. */
  index: number;
  /** Already translated name of the branch, for the button's name: set inside a branch only. */
  branch?: string;
};

export function AddSlot(props: AddSlotProps) {
  const builder = useBuilder();
  const { t } = useI18n();
  const [asking, setAsking] = createSignal(false);

  // The condition is offered only where the model allows it: once, at the end of the chain
  const place = () => props.place;
  const index = () => props.index;
  const offersCondition = () => canAddCondition(builder.draft(), place(), index());
  const label = () =>
    props.branch === undefined
      ? t('builder.add', { position: index() + 1 })
      : t('builder.add.branch', { branch: props.branch, position: index() + 1 });

  function addStep(): void {
    const id = `node_${builder.draft().nextNumber}`;
    // Read now: the callback runs inside the model, outside any tracked scope
    const [at, where] = [place(), index()];
    builder.edit((draft) => insertStep(draft, at, where));
    setAsking(false);
    // The new block is empty and waits for its Service: the keyboard follows it there
    focusBlock(id);
  }

  function addTheCondition(): void {
    builder.edit(addCondition);
    setAsking(false);
    focusBlock('condition');
  }

  return (
    <div class={styles.slot}>
      <Button
        variant="secondary"
        class={styles.plus}
        aria-label={label()}
        aria-expanded={offersCondition() ? asking() : undefined}
        onClick={() => (offersCondition() ? setAsking(!asking()) : addStep())}
      >
        <Icon name="plus" />
      </Button>
      <Show when={asking()}>
        <div class={styles.choices} role="group" aria-label={label()}>
          <Button variant="secondary" onClick={addStep}>
            {t('builder.add.step')}
          </Button>
          <Button variant="secondary" onClick={addTheCondition}>
            {t('builder.add.condition')}
          </Button>
        </div>
      </Show>
    </div>
  );
}
