// Number field of the builder: keeps what the user types (`1.` on the way to `1.5`) while the draft holds the number itself.
import { createSignal } from 'solid-js';
import { TextField } from '../../shared/ui/TextField.tsx';
import type { ParamValue } from './model.ts';

export type NumberFieldProps = {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  required?: boolean | undefined;
  /** What the draft holds now: read once, then the field owns the text until it is rebuilt. */
  value: ParamValue | undefined;
  /** A number once the text is one, the text as typed otherwise (the save check refuses it), `''` when emptied. */
  onValue: (value: ParamValue) => void;
};

export function NumberField(props: NumberFieldProps) {
  // Not reactive on purpose: a re-render from the draft must not rewrite what the user is typing
  // eslint-disable-next-line solid/reactivity
  const [text, setText] = createSignal(props.value === undefined ? '' : String(props.value));

  return (
    <TextField
      label={props.label}
      hint={props.hint}
      error={props.error}
      required={props.required}
      inputmode="decimal"
      value={text()}
      onInput={(event) => {
        const typed = event.currentTarget.value;
        setText(typed);
        const parsed = Number(typed);
        props.onValue(typed.trim() !== '' && Number.isFinite(parsed) ? parsed : typed);
      }}
    />
  );
}
