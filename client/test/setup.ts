// Vitest setup of the client: accessibility matchers on `expect`, and a clean page and storage after every test.
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@solidjs/testing-library';
import { afterEach, vi } from 'vitest';
import { session } from '../src/shared/session/session.ts';

// jsdom has no scrolling; the router calls it after each navigation
window.scrollTo = () => undefined;

// jsdom has <dialog> but neither opens nor closes it: the `open` attribute is what the accessibility tree reads.
// Not the browser's focus trap or inert page, which the browser tests by itself.
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
  this.removeAttribute('open');
  this.dispatchEvent(new Event('close'));
};

afterEach(() => {
  cleanup();
  // The session signal outlives a test, unlike the storage it mirrors
  session.end();
  localStorage.clear();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
  document.documentElement.removeAttribute('lang');
  document.documentElement.removeAttribute('data-theme');
  document.title = '';
});
