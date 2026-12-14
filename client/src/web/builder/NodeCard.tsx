// One node of the workflow as a card: its title and kind, its parameters, and the buttons that move or remove it.
import { createUniqueId, For, Show, type JSX } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { useFormContext } from '../../shared/ui/Form.tsx';
import styles from './Builder.module.css';
import { type CatalogueEntry, type NodeInstance, type ScopeKey, type Value } from './model.ts';
import { ParamEditor } from './ParamEditor.tsx';
import { localized } from './text.ts';

export interface NodeCardProps {
  /** Where the node sits: "Step 2". The node's own name follows it in the heading. */
  title: string;
  node: NodeInstance;
  /** What the server says this node type is; undefined when the server does not offer it any more. */
  entry: CatalogueEntry | undefined;
  /** The node's place in the document (`steps.0`): the start of the paths of its fields. */
  path: string;
  /** What each parameter may read from earlier nodes; none for the trigger. */
  keys: readonly ScopeKey[];
  /** A problem with the node itself, not one of its fields (an unknown type), already worded. */
  problem?: string | undefined;
  onParam: (name: string, value: Value | undefined) => void;
  /** Left out for the trigger, which stays first and cannot be removed. */
  onMove?: (by: -1 | 1) => void;
  onRemove?: () => void;
  /** The heading level of the card: `h3` under a section, `h4` under a branch's own heading. */
  level?: 'h3' | 'h4';
  /** Whether it can go up or down: the first of a list cannot go up. */
  canMoveUp?: boolean;
  canMoveDown?: boolean;
}

/** Moves the node, then gives focus back to the button: moving the card in the page can drop it, and a keyboard user would start over. */
function moveAndKeepFocus(
  button: HTMLButtonElement,
  allowed: boolean | undefined,
  by: -1 | 1,
  move: (by: -1 | 1) => void,
): void {
  if (!allowed) return;
  move(by);
  queueMicrotask(() => button.focus());
}

export function NodeCard(props: NodeCardProps): JSX.Element {
  const { t, locale } = useI18n();
  const form = useFormContext();
  const fallbackId = createUniqueId();
  // The form's id for the node's own path (`steps.0`): a summary link about the node itself, which has no field, lands here
  const titleId = () => form?.fieldId(props.path) ?? fallbackId;
  const name = () => (props.entry ? localized(props.entry.node.label, locale()) : props.node.type);
  // The buttons name the node they act on: "Move Step 2: Send a message up", not three buttons called "Move up"
  const subject = () => t('builder.nodeTitle', { place: props.title, name: name() });

  return (
    <section class={styles.card} aria-labelledby={titleId()}>
      <div class={styles.cardHeader}>
        <Dynamic
          component={props.level ?? 'h3'}
          id={titleId()}
          class={styles.cardTitle}
          tabIndex={-1}
          data-card-title=""
        >
          {subject()}
        </Dynamic>
        <Show when={props.onMove ?? props.onRemove}>
          <div class={styles.actions}>
            <Show when={props.onMove}>
              {(move) => (
                <>
                  {/* `aria-disabled`, not `disabled`: at the end of the list the button keeps focus, and says it does nothing */}
                  <Button
                    variant="secondary"
                    aria-disabled={props.canMoveUp ? undefined : true}
                    aria-label={t('builder.moveUp', { node: subject() })}
                    onClick={(event) =>
                      moveAndKeepFocus(event.currentTarget, props.canMoveUp, -1, move())
                    }
                  >
                    ↑
                  </Button>
                  <Button
                    variant="secondary"
                    aria-disabled={props.canMoveDown ? undefined : true}
                    aria-label={t('builder.moveDown', { node: subject() })}
                    onClick={(event) =>
                      moveAndKeepFocus(event.currentTarget, props.canMoveDown, 1, move())
                    }
                  >
                    ↓
                  </Button>
                </>
              )}
            </Show>
            <Show when={props.onRemove}>
              {(remove) => (
                <Button
                  variant="danger"
                  aria-label={t('builder.remove', { node: subject() })}
                  onClick={() => remove()()}
                >
                  ✕
                </Button>
              )}
            </Show>
          </div>
        </Show>
      </div>

      <Show when={props.entry}>
        {(entry) => (
          <p class={styles.description}>{localized(entry().node.description, locale())}</p>
        )}
      </Show>
      <Show when={props.problem}>{(problem) => <Alert tone="error">{problem()}</Alert>}</Show>

      <Show when={props.entry}>
        {(entry) => (
          <For each={Object.entries(entry().node.params)}>
            {([param, spec]) => (
              <ParamEditor
                path={`${props.path}.params.${param}`}
                param={spec}
                value={props.node.params[param]}
                keys={props.keys}
                onChange={(value) => props.onParam(param, value)}
              />
            )}
          </For>
        )}
      </Show>
    </section>
  );
}
