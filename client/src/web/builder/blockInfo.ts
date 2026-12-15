// What both pages say of a block from the draft alone: whether it is a trigger or a reaction, and its name ("Trigger", "Step 2", "If true · Step 1").
import type { Locale, Translate } from '../../shared/i18n/i18n.tsx';
import { findNode, localized, type About, type Kind } from './catalogue.ts';
import { locate, nodeOf, type Draft } from './model.ts';

/** `trigger` is the one id a trigger has; every other block of the stack is a reaction. */
export function kindOf(id: string): Kind {
  return id === 'trigger' ? 'trigger' : 'reaction';
}

/** What a block does, in the user's words (its Action's label), or its id when it has none chosen. */
export function actionLabel(draft: Draft, about: About, id: string, locale: Locale): string {
  const type = nodeOf(draft, id)?.type;
  const declared = type ? findNode(about, type) : undefined;
  return declared ? localized(declared.label, locale) : id;
}

/** The block's name, which counts its place: it changes when the block moves. */
export function titleOf(draft: Draft, id: string, t: Translate): string {
  if (id === 'trigger') return t('builder.trigger');
  if (id === 'condition') return t('builder.condition');
  const at = locate(draft, id);
  if (!at || at.place === 'trigger') return id;
  const step = t('builder.step', { n: at.index + 1 });
  return at.place === 'steps' ? step : `${t(`builder.branch.${at.place}`)} · ${step}`;
}
