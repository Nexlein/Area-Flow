// One parameter of a node, as the control its declaration asks for: a list for fixed choices, a field for text and
// numbers, a yes/no list; text and numbers can also take a value an earlier node publishes.
import { createEffect, Match, Show, Switch } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { SelectField, type SelectOption } from '../../shared/ui/SelectField.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import { asKeyPath, keyPathText, type AboutNode, type ScopeKey, type Value } from './model.ts';
import { localized } from './text.ts';

type Param = AboutNode['params'][string];

export interface ParamEditorProps {
  /** Where the parameter is in the document (`steps.0.params.text`): the name of its field, so a save error finds it. */
  path: string;
  param: Param;
  value: Value | undefined;
  /** The values it may read from earlier nodes; none for the trigger, which takes fixed values only. */
  keys: readonly ScopeKey[];
  onChange: (value: Value | undefined) => void;
}

/** The number a number field holds; none when it is empty or half typed (`-`, `1e`). */
function numberIn(input: HTMLInputElement): number | undefined {
  const number = input.value === '' ? NaN : Number(input.value);
  return Number.isFinite(number) ? number : undefined;
}

/**
 * Ties a number field to the number it holds, without a `value` binding: `1.5`, Backspace leaves `1.` in the field,
 * which is the number 1, and writing that 1 back would drop the point under the cursor. So the field is written only
 * when the model holds another number than it does, i.e. the value changed for another reason than typing.
 */
export function createNumberField(
  value: () => Value | undefined,
  change: (value: number | undefined) => void,
): { ref: (input: HTMLInputElement) => void; onInput: (input: HTMLInputElement) => void } {
  let field: HTMLInputElement | undefined;
  createEffect(() => {
    const current = value();
    const wanted = typeof current === 'number' ? current : undefined;
    if (field && numberIn(field) !== wanted)
      field.value = wanted === undefined ? '' : String(wanted);
  });
  return {
    ref: (input) => {
      field = input;
    },
    onInput: (input) => change(numberIn(input)),
  };
}

/** The key of a node as one option: `node: key`, with a note when the node may not publish it. */
export function keyOptions(
  keys: readonly ScopeKey[],
  t: ReturnType<typeof useI18n>['t'],
  locale: ReturnType<typeof useI18n>['locale'],
): SelectOption[] {
  return keys.map((key) => {
    const name = localized(key.label, locale());
    return {
      value: `${key.node}.${key.key}`,
      label: t('builder.keyOf', {
        node: localized(key.nodeLabel, locale()),
        key: key.optional ? t('builder.optionalKey', { key: name }) : name,
      }),
    };
  });
}

/** A number parameter typed as a fixed value. */
function NumberParam(props: {
  name?: string;
  label: string;
  hint?: string;
  required?: boolean;
  value: Value | undefined;
  onChange: (value: number | undefined) => void;
}) {
  const field = createNumberField(
    () => props.value,
    (number) => props.onChange(number),
  );
  return (
    <TextField
      ref={field.ref}
      name={props.name}
      type="number"
      label={props.label}
      hint={props.hint}
      required={props.required}
      onInput={(event) => field.onInput(event.currentTarget)}
    />
  );
}

export function ParamEditor(props: ParamEditorProps) {
  const { t, locale } = useI18n();
  const label = () => localized(props.param.label, locale());
  const hint = () => localized(props.param.description, locale());
  const ofType = (type: Param['type']) => props.keys.filter((key) => key.type === type);

  // The value of a select that holds a constant or a key: the key as `node.key`
  const keyValue = (): string => {
    const key = asKeyPath(props.value);
    return key ? `${key.node}.${key.key}` : '';
  };
  const fromKey = (picked: string, keys: readonly ScopeKey[]): Value | undefined => {
    const key = keys.find((candidate) => `${candidate.node}.${candidate.key}` === picked);
    return key ? keyPathText(key.node, key.key) : undefined;
  };
  // The empty option of a list: a getter, so its text follows a language switch
  const choose: SelectOption = {
    value: '',
    get label() {
      return t('builder.value.choose');
    },
  };
  const insert: SelectOption = {
    value: '',
    get label() {
      return t('builder.insert.choose');
    },
  };

  return (
    <Switch>
      {/* Fixed choices: the list is the only way to a valid value */}
      <Match when={props.param.choices}>
        {(choices) => (
          <SelectField
            name={props.path}
            label={label()}
            hint={hint()}
            required={props.param.required}
            options={[
              ...(props.value === undefined || !props.param.required ? [choose] : []),
              ...choices().map((choice) => ({
                value: String(choice.value),
                label: localized(choice.label, locale()),
              })),
            ]}
            value={props.value === undefined ? '' : String(props.value)}
            onChange={(event) =>
              props.onChange(
                choices().find((choice) => String(choice.value) === event.currentTarget.value)
                  ?.value,
              )
            }
          />
        )}
      </Match>

      <Match when={props.param.type === 'string'}>
        <TextField
          name={props.path}
          label={label()}
          hint={hint()}
          required={props.param.required}
          value={props.value === undefined ? '' : String(props.value)}
          onInput={(event) =>
            props.onChange(event.currentTarget.value === '' ? undefined : event.currentTarget.value)
          }
        />
        {/* Appends the key path to the text: an exact spot in the text would need the field's cursor */}
        <Show when={props.keys.length > 0}>
          <SelectField
            label={t('builder.insert.label')}
            options={[insert, ...keyOptions(props.keys, t, locale)]}
            value=""
            onChange={(event) => {
              const key = fromKey(event.currentTarget.value, props.keys);
              if (key !== undefined) {
                props.onChange(`${typeof props.value === 'string' ? props.value : ''}${key}`);
              }
              // The list goes back to its prompt, ready to insert another
              event.currentTarget.value = '';
            }}
          />
        </Show>
      </Match>

      <Match when={props.param.type === 'number'}>
        <Show
          when={ofType('number').length > 0}
          fallback={
            <NumberParam
              name={props.path}
              label={label()}
              hint={hint()}
              required={props.param.required}
              value={props.value}
              onChange={props.onChange}
            />
          }
        >
          {/* A number parameter takes one fixed number or exactly one key path: the list says which */}
          <SelectField
            name={props.path}
            label={label()}
            hint={hint()}
            required={props.param.required}
            options={[
              { value: '', label: t('builder.value.fixed') },
              ...keyOptions(ofType('number'), t, locale),
            ]}
            value={keyValue()}
            onChange={(event) =>
              props.onChange(fromKey(event.currentTarget.value, ofType('number')))
            }
          />
          <Show when={keyValue() === ''}>
            <NumberParam
              label={t('builder.value.fixed')}
              value={props.value}
              onChange={props.onChange}
            />
          </Show>
        </Show>
      </Match>

      <Match when={props.param.type === 'boolean'}>
        <SelectField
          name={props.path}
          label={label()}
          hint={hint()}
          required={props.param.required}
          options={[
            choose,
            { value: 'true', label: t('builder.value.yes') },
            { value: 'false', label: t('builder.value.no') },
            ...keyOptions(ofType('boolean'), t, locale),
          ]}
          value={typeof props.value === 'boolean' ? String(props.value) : keyValue()}
          onChange={(event) => {
            const picked = event.currentTarget.value;
            if (picked === 'true') props.onChange(true);
            else if (picked === 'false') props.onChange(false);
            else props.onChange(fromKey(picked, ofType('boolean')));
          }}
        />
      </Match>
    </Switch>
  );
}
