// Leaves the app for another site, such as a provider's consent page: a module of its own, so tests replace it (jsdom cannot navigate).

/** Opens `url` in place of the app, only over https: an address from elsewhere never runs a script (`javascript:`) here. */
export function leaveTo(url: string): void {
  if (new URL(url).protocol !== 'https:') throw new Error('Only an https address can be opened');
  window.location.assign(url);
}
