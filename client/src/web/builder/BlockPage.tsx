// The page of one block, opened from its card: the Service and Action, their parameters with values from earlier blocks, and the buttons to move or remove it.
// The condition has its own fields (`ConditionPage`); a block the draft no longer holds (a reload, a removal) sends the user back to the stack.
import { A, Navigate, useParams } from '@solidjs/router';
import { For, Show } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Icon } from '../../shared/ui/Icon.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { SelectField } from '../../shared/ui/SelectField.tsx';
import { kindOf, titleOf } from './blockInfo.ts';
import { useBuilder } from './BuilderContext.ts';
import { localized, nodesOfKind } from './catalogue.ts';
import { ConditionPage } from './ConditionPage.tsx';
import { blockElementId, focusInside } from './focus.ts';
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

export function BlockPage() {
  const builder = useBuilder();
  const params = useParams<{ blockId: string }>();
  const exists = (id: string) =>
    id === 'condition'
      ? builder.draft().condition !== null
      : nodeOf(builder.draft(), id) !== undefined;

  return (
    // Keyed by the id: moving from one block's page to another's builds the page again
    <Show when={params.blockId} keyed>
      {(id) => (
        <Show when={exists(id)} fallback={<Navigate href={builder.stackPath} />}>
          {id === 'condition' ? <ConditionPage /> : <BlockFields id={id} />}
        </Show>
      )}
    </Show>
  );
}

function BlockFields(props: { id: string }) {
  const builder = useBuilder();
  const { t, locale } = useI18n();
  // The page is built again for another block: the id never changes under it
  // eslint-disable-next-line solid/reactivity
  const id = props.id;
  const kind = kindOf(id);

  const node = () => nodeOf(builder.draft(), id);
  const title = () => titleOf(builder.draft(), id, t);
  const service = () =>
    builder.about.services.find((candidate) => candidate.id === node()?.service);
  const declared = () => {
    const current = service();
    return current
      ? nodesOfKind(current, kind).find((candidate) => candidate.id === node()?.type)
      : undefined;
  };

  // Where the block sits in its own list, to disable a move that goes nowhere and to say where it landed
  const position = () => {
    const at = locate(builder.draft(), id);
    if (!at || at.place === 'trigger') return undefined;
    return { index: at.index, count: slotsOf(builder.draft(), at.place).length - 1 };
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
    <Page title={service() ? `${title()} · ${service()?.name}` : title()} width="narrow">
      <p>
        <A href={builder.stackPath}>{t('builder.back')}</A>
      </p>

      <For each={builder.errorsOf(id).filter((error) => error.param === undefined)}>
        {(error) => (
          <Alert tone="error">
            <p>{t(saveErrorKey(error.code))}</p>
          </Alert>
        )}
      </For>

      {/* The id is the block's element id: the focus moves into the page by it, as it did into the card */}
      <div id={blockElementId(id)} class={styles.blockBody}>
        <Show
          when={service()}
          fallback={
            <div role="group" aria-label={t('builder.service.choose')} class={styles.services}>
              <p class={styles.prompt}>{t('builder.service.choose')}</p>
              <For each={builder.about.services.filter((s) => nodesOfKind(s, kind).length > 0)}>
                {(candidate) => (
                  <Button
                    variant="secondary"
                    class={styles.serviceButton}
                    data-service-choice=""
                    // The button is named by the Service alone; its description is read after the name
                    aria-label={candidate.name}
                    aria-describedby={`service-choice-${candidate.id}`}
                    onClick={() => {
                      builder.edit((draft) => setService(draft, id, candidate.id));
                      // The Action is the next thing to choose
                      focusInside(id, 'select');
                    }}
                  >
                    <ServiceLogo id={candidate.id} name={candidate.name} />
                    <span class={styles.serviceText}>
                      <span>{candidate.name}</span>
                      <span id={`service-choice-${candidate.id}`} class={styles.serviceHint}>
                        {localized(candidate.description, locale())}
                      </span>
                    </span>
                  </Button>
                )}
              </For>
            </div>
          }
        >
          {(current) => (
            <>
              <SelectField
                label={t(kind === 'trigger' ? 'builder.pick.trigger' : 'builder.pick.reaction')}
                hint={
                  declared()
                    ? localized(declared()?.description ?? { en: '', fr: '' }, locale())
                    : undefined
                }
                options={[
                  { value: '', label: t('builder.pick.placeholder') },
                  ...nodesOfKind(current(), kind).map((choice) => ({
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
            </>
          )}
        </Show>
      </div>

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
                // Named before the removal: afterwards the block has no place to count. The page then finds its block gone and returns to the stack
                const name = title();
                builder.edit((current) => removeNode(current, id));
                builder.announce(t('builder.removed', { block: name }));
              }}
            >
              <Icon name="trash" label={t('builder.remove', { block: title() })} />
            </Button>
          </div>
        )}
      </Show>
    </Page>
  );
}
