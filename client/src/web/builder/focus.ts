// Moves the keyboard to a block once the screen has drawn it: after a "+" or a removal, focus would otherwise fall back to the page.

/** The element id of a block's section; `condition` is the condition block. */
export function blockElementId(id: string): string {
  return `block-${id}`;
}

/** Focuses the block with this id on the next turn, when the draft change has reached the DOM. */
export function focusBlock(id: string): void {
  queueMicrotask(() => document.getElementById(blockElementId(id))?.focus());
}

/** Focuses the first control inside a block (its Service buttons or its Action select), to carry on filling it in. */
export function focusInside(id: string, selector: string): void {
  queueMicrotask(() =>
    document.getElementById(blockElementId(id))?.querySelector<HTMLElement>(selector)?.focus(),
  );
}
