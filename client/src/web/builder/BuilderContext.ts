// Shares the builder's draft with its blocks: they read it, change it through one function, and read the save errors that point at them.
import { createContext, useContext, type Accessor } from 'solid-js';
import type { About } from './catalogue.ts';
import type { Draft } from './model.ts';

/** A save error shown on a block: the rule the server reported, and the parameter it concerns when it is about one. */
export interface BlockError {
  param?: string;
  code: string;
}

export interface BuilderContextValue {
  about: About;
  draft: Accessor<Draft>;
  /** Replaces the draft with the result of one model function: `edit((draft) => insertStep(draft, 'steps', 0))`. */
  edit: (change: (draft: Draft) => Draft) => void;
  /** Says in a live region what a button did (a block moved, removed), since the screen reader cannot see it. */
  announce: (message: string) => void;
  /** The save errors of one block, `trigger`, `condition` or `document` included. */
  errorsOf: (node: string) => readonly BlockError[];
}

export const BuilderContext = createContext<BuilderContextValue>();

export function useBuilder(): BuilderContextValue {
  const context = useContext(BuilderContext);
  if (!context) throw new Error('useBuilder must be used inside the builder');
  return context;
}
