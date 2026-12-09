// A list of reactions, in order: the steps of the workflow, or one branch of its condition, with the row that adds one.
import { createSignal, For, Show } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { SelectField } from '../../shared/ui/SelectField.tsx';
import styles from './Builder.module.css';
import {
  addNode,
  findNode,
  keysBefore,
  moveNode,
  pathOf,
  reactionsOf,
  removeNode,
  setParam,
  type About,
  type Draft,
  type List,
} from './model.ts';
import { NodeCard } from './NodeCard.tsx';
import { localized } from './text.ts';

export interface NodeListProps {
  list: List;
  draft: Draft;
  about: About;
  /** Applies a change to the draft, given the catalogue to read: the builder owns the state. */
  edit: (change: (draft: Draft, about: About) => Draft) => void;
  /** The problems of the last save about a node itself, by path (`steps.0.type`), already worded. */
  problems: Readonly<Record<string, string>>;
  /** The name of the add list, so an error about the whole list (no reaction at all) points to it. */
  addName?: string;
  /** What to say while the list is empty. */
  empty: 'builder.steps.empty' | 'builder.condition.emptyBranch';
  /** "Step 2", "If true, step 1": how a node of this list is named. */
  titleOf: (number: number) => string;
}

export function NodeList(props: NodeListProps) {
  const { t, locale } = useI18n();
  const [picked, setPicked] = createSignal('');
  const nodes = () =>
    props.list === 'steps' ? props.draft.steps : (props.draft.condition?.[props.list] ?? []);

  return (
    <>
      <Show when={nodes().length > 0} fallback={<p class={styles.empty}>{t(props.empty)}</p>}>
        <ol class={styles.list}>
          <For each={nodes()}>
            {(node, index) => (
              <li>
                <NodeCard
                  title={props.titleOf(index() + 1)}
                  node={node}
                  entry={findNode(props.about, node.type)}
                  path={pathOf({ list: props.list, index: index() })}
                  keys={keysBefore(props.draft, props.about, { list: props.list, index: index() })}
                  problem={props.problems[`${pathOf({ list: props.list, index: index() })}.type`]}
                  canMoveUp={index() > 0}
                  canMoveDown={index() < nodes().length - 1}
                  // Each handler reads the node's place first: the change itself runs later, outside what Solid tracks
                  onMove={(by) => {
                    const [list, at] = [props.list, index()];
                    props.edit((draft) => moveNode(draft, list, at, by));
                  }}
                  onRemove={() => {
                    const [list, at] = [props.list, index()];
                    props.edit((draft) => removeNode(draft, list, at));
                  }}
                  onParam={(name, value) => {
                    const ref = { list: props.list, index: index() };
                    props.edit((draft) => setParam(draft, ref, name, value));
                  }}
                />
              </li>
            )}
          </For>
        </ol>
      </Show>

      <div class={styles.add}>
        <SelectField
          name={props.addName}
          label={t('builder.add.label')}
          options={[
            { value: '', label: t('builder.add.choose') },
            ...reactionsOf(props.about).map(({ service, node }) => ({
              value: node.id,
              label: `${service.name}: ${localized(node.label, locale())}`,
            })),
          ]}
          value={picked()}
          onChange={(event) => setPicked(event.currentTarget.value)}
        />
        <Button
          variant="secondary"
          onClick={() => {
            const typeId = picked();
            if (typeId === '') return;
            const list = props.list;
            props.edit((draft, about) => addNode(draft, about, list, typeId));
            setPicked('');
          }}
        >
          {t('builder.add.button')}
        </Button>
      </div>
    </>
  );
}
