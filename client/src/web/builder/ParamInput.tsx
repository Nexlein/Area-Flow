// One parameter of a block, as the control its declaration asks for: choices, text with values from earlier blocks, a number or a yes/no.
import { Show, untrack } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { SelectField } from '../../shared/ui/SelectField.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import { Toggle } from '../../shared/ui/Toggle.tsx';
import { useBuilder } from './BuilderContext.ts';
import { findNode, localized, type CatalogueParam } from './catalogue.ts';
import { keysBefore, nodeOf, setParam, type ParamValue } from './model.ts';
import { NumberField } from './NumberField.tsx';
import { saveErrorKey } from './saveErrors.ts';

export function ParamInput(props: { nodeId: string; name: string; param: CatalogueParam }) {
  const builder = useBuilder();
  const { t, locale } = useI18n();
  // A block and its parameter names never change under a ParamInput: the lists are keyed by them
  const nodeId = untrack(() => props.nodeId);
  const name = untrack(() => props.name);
  const value = () => nodeOf(builder.draft(), nodeId)?.params[name];
  const set = (next: ParamValue) => builder.edit((draft) => setParam(draft, nodeId, name, next));

  const label = () => localized(props.param.label, locale());
  const hint = () => {
    const description = localized(props.param.description, locale());
    const fallback = props.param.default;
    return fallback === undefined
      ? description
      : `${description} ${t('builder.default', { value: String(fallback) })}`;
  };
  const error = () => {
    const found = builder.errorsOf(nodeId).find((e) => e.param === name);
    return found ? t(saveErrorKey(found.code)) : undefined;
  };

  // Values a text may use: the published keys of the blocks before this one
  const keys = () => keysBefore(builder.draft(), builder.about, nodeId);
  const blockName = (id: string) => {
    const type = nodeOf(builder.draft(), id)?.type;
    const declared = type ? findNode(builder.about, type) : undefined;
    return declared ? localized(declared.label, locale()) : id;
  };

  return (
    <>
      <Show when={props.param.choices}>
        {(choices) => (
          <SelectField
            label={label()}
            hint={hint()}
            error={error()}
            required={props.param.required}
            options={[
              { value: '', label: t('builder.pick.placeholder') },
              ...choices().map((choice) => ({
                value: String(choice.value),
                label: localized(choice.label, locale()),
              })),
            ]}
            value={String(value() ?? '')}
            onChange={(event) => {
              const picked = choices().find(
                (choice) => String(choice.value) === event.currentTarget.value,
              );
              set(picked ? picked.value : '');
            }}
          />
        )}
      </Show>
      <Show when={!props.param.choices && props.param.type === 'string'}>
        <TextField
          label={label()}
          hint={hint()}
          error={error()}
          required={props.param.required}
          value={String(value() ?? '')}
          onInput={(event) => set(event.currentTarget.value)}
        />
        <Show when={keys().length > 0}>
          <SelectField
            label={t('builder.insert', { field: label() })}
            options={[
              { value: '', label: t('builder.pick.placeholder') },
              ...keys().map((key) => ({
                value: `${key.node}.${key.key}`,
                label: t('builder.insert.option', {
                  block: blockName(key.node),
                  key: localized(key.label, locale()),
                }),
              })),
            ]}
            value=""
            onChange={(event) => {
              const picked = event.currentTarget.value;
              if (picked === '') return;
              // The value is written as the server reads it; the text is data, never evaluated
              set(`${String(value() ?? '')}{{ ${picked} }}`);
              // Back to the prompt, ready for the next value
              event.currentTarget.value = '';
            }}
          />
        </Show>
      </Show>
      <Show when={!props.param.choices && props.param.type === 'number'}>
        <NumberField
          label={label()}
          hint={hint()}
          error={error()}
          required={props.param.required}
          value={value()}
          onValue={set}
        />
      </Show>
      <Show when={!props.param.choices && props.param.type === 'boolean'}>
        <Toggle label={label()} hint={hint()} checked={value() === true} onChange={set} />
      </Show>
    </>
  );
}
