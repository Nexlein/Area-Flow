// A trigger or a step: a box with its Service's mark, the Action chosen inside it, its parameters, and the buttons to move or remove it.
import { For, Show, untrack } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Icon } from '../../shared/ui/Icon.tsx';
import { SelectField } from '../../shared/ui/SelectField.tsx';
import { useBuilder } from './BuilderContext.ts';
import { localized, nodesOfKind, servicesFor, type Kind } from './catalogue.ts';
import { blockElementId, focusBlock, focusInside } from './focus.ts';
import {
  clearService,
  locate,
  moveNode,
  nodeOf,
  removeNode,
  setService,
  setType,
  slotsOf,
} from './model.ts';
import { ParamInput } from './ParamInput.tsx';
import { saveErrorKey } from './saveErrors.ts';
import { ServiceLogo } from './ServiceLogo.tsx';
import styles from './Builder.module.css';

export type BlockProps = {
  id: string;
  kind: Kind;
  /** Already translated: "Trigger", "Step 2". It names the block and its buttons. */
  title: string;
};

export function Block(props: BlockProps) {
  const builder = useBuilder();
  const { t, locale } = useI18n();
  // The id of a block never changes: the lists that hold blocks are keyed by it
  const id = untrack(() => props.id);
  const kind = () => props.kind;
  const title = () => props.title;
  const titleId = `${blockElementId(id)}-title`;

  const node = () => nodeOf(builder.draft(), id);
  const service = () =>
    builder.about.services.find((candidate) => candidate.id === node()?.service);
  const declared = () => {
    const current = service();
    return current
      ? nodesOfKind(current, kind()).find((candidate) => candidate.id === node()?.type)
      : undefined;
  };

  // Where the block sits in its own list, to disable a move that goes nowhere and to say where it landed
  const position = () => {
    const at = locate(builder.draft(), id);
    if (!at || at.place === 'trigger') return undefined;
    return {
      place: at.place,
      index: at.index,
      count: slotsOf(builder.draft(), at.place).length - 1,
    };
  };

  function move(direction: -1 | 1): void {
    // Named before the move: the title counts the block's place, which the move changes
    const name = title();
    builder.edit((draft) => moveNode(draft, id, direction));
    const now = position();
    if (now) {
      builder.announce(
        t('builder.moved', { block: name, position: now.index + 1, count: now.count }),
      );
    }
  }

  return (
    <Show when={node()}>
      <section id={blockElementId(id)} class={styles.block} aria-labelledby={titleId} tabIndex={-1}>
        <header class={styles.blockHeader}>
          <Show when={service()}>{(current) => <ServiceLogo name={current().name} />}</Show>
          <h2 id={titleId} class={styles.blockTitle}>
            {title()}
            <Show when={service()}>
              {(current) => (
                <>
                  {/* The space is in the heading, not in the span: a name is built from the heading's own text and the span's, trimmed */}{' '}
                  <span class={styles.serviceName}>· {current().name}</span>
                </>
              )}
            </Show>
          </h2>
          <Show when={position()}>
            {(at) => (
              <div class={styles.blockActions}>
                <Button variant="secondary" disabled={at().index === 0} onClick={() => move(-1)}>
                  <Icon name="arrow-up" label={t('builder.move.up', { block: title() })} />
                </Button>
                <Button
                  variant="secondary"
                  disabled={at().index === at().count - 1}
                  onClick={() => move(1)}
                >
                  <Icon name="arrow-down" label={t('builder.move.down', { block: title() })} />
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    // The block the keyboard goes back to: the one before in its list, or the container when it was first
                    const draft = builder.draft();
                    const here = at();
                    const before =
                      here.index > 0
                        ? (here.place === 'steps'
                            ? draft.steps
                            : (draft.condition?.[here.place] ?? []))[here.index - 1]?.id
                        : undefined;
                    const back = before ?? (here.place === 'steps' ? 'trigger' : 'condition');
                    builder.edit((current) => removeNode(current, id));
                    builder.announce(t('builder.removed', { block: title() }));
                    focusBlock(back);
                  }}
                >
                  <Icon name="trash" label={t('builder.remove', { block: title() })} />
                </Button>
              </div>
            )}
          </Show>
        </header>

        <For each={builder.errorsOf(id).filter((error) => error.param === undefined)}>
          {(error) => (
            <Alert tone="error">
              <p>{t(saveErrorKey(error.code))}</p>
            </Alert>
          )}
        </For>

        <Show
          when={service()}
          fallback={
            <div role="group" aria-label={t('builder.service.choose')} class={styles.services}>
              <p class={styles.prompt}>{t('builder.service.choose')}</p>
              <For each={servicesFor(builder.about, kind())}>
                {(candidate) => (
                  <Button
                    variant="secondary"
                    class={styles.serviceButton}
                    data-service-choice=""
                    onClick={() => {
                      builder.edit((draft) => setService(draft, id, candidate.id));
                      // The Action is the next thing to choose
                      focusInside(id, 'select');
                    }}
                  >
                    <ServiceLogo name={candidate.name} />
                    {candidate.name}
                  </Button>
                )}
              </For>
            </div>
          }
        >
          {(current) => (
            <div class={styles.blockBody}>
              <SelectField
                label={t(kind() === 'trigger' ? 'builder.pick.trigger' : 'builder.pick.reaction')}
                hint={
                  declared()
                    ? localized(declared()?.description ?? { en: '', fr: '' }, locale())
                    : undefined
                }
                options={[
                  { value: '', label: t('builder.pick.placeholder') },
                  ...nodesOfKind(current(), kind()).map((choice) => ({
                    value: choice.id,
                    label: localized(choice.label, locale()),
                  })),
                ]}
                value={node()?.type ?? ''}
                onChange={(event) => {
                  const type = event.currentTarget.value;
                  if (type !== '') builder.edit((draft) => setType(draft, id, type));
                }}
              />
              <Show when={declared()}>
                {(chosen) => (
                  <For each={Object.entries(chosen().params)}>
                    {([name, param]) => <ParamInput nodeId={id} name={name} param={param} />}
                  </For>
                )}
              </Show>
              <div>
                <Button
                  variant="secondary"
                  onClick={() => {
                    builder.edit((draft) => clearService(draft, id));
                    focusInside(id, '[data-service-choice]');
                  }}
                >
                  {t('builder.service.change')}
                </Button>
              </div>
            </div>
          )}
        </Show>
      </section>
    </Show>
  );
}
