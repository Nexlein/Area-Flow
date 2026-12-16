// Shares the builder's draft between its two pages (the stack and a block's own page): they read it, change it through one function, and read the save errors that point at blocks.
import { createContext, useContext, type Accessor } from 'solid-js';
import type { About } from './catalogue.ts';
import type { Draft } from './model.ts';

/** A save error shown on a block: the rule the server reported, and the parameter it concerns when it is about one. */
export interface BlockError {
  param?: string;
  code: string;
}

/** What the stack page needs to save: the state of the form around the blocks. */
export interface BuilderForm {
  /** True once a save was tried with no name: the name field then says so. */
  nameMissing: Accessor<boolean>;
  saved: Accessor<boolean>;
  busy: Accessor<boolean>;
  /** The text of a failure that belongs to no block (the network, a refusal the client has no place for). */
  failureText: Accessor<string | undefined>;
  submit: () => Promise<void>;
}

export interface BuilderContextValue {
  about: About;
  /** True when the draft is a stored workflow opened again. */
  editing: boolean;
  draft: Accessor<Draft>;
  /** Replaces the draft with the result of one model function: `edit((draft) => insertStep(draft, 'steps', 0))`. */
  edit: (change: (draft: Draft) => Draft) => void;
  /** Says in a live region what a button did (a block moved, removed), since the screen reader cannot see it. */
  announce: (message: string) => void;
  /** The save errors of one block, `trigger`, `condition` or `document` included. */
  errorsOf: (node: string) => readonly BlockError[];
  /** The address of the stack page, and of the page of the block with this id. */
  stackPath: string;
  blockPath: (id: string) => string;
  form: BuilderForm;
}

export const BuilderContext = createContext<BuilderContextValue>();

export function useBuilder(): BuilderContextValue {
  const context = useContext(BuilderContext);
  if (!context) throw new Error('useBuilder must be used inside the builder');
  return context;
}
