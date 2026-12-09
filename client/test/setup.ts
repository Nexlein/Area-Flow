// Vitest setup of the client: accessibility matchers on `expect`, and a clean page and storage after every test.
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@solidjs/testing-library';
import { afterEach, vi } from 'vitest';
import { session } from '../src/shared/session/session.ts';

// jsdom has no scrolling; the router calls it after each navigation
window.scrollTo = () => undefined;

afterEach(() => {
  cleanup();
  // The session signal outlives a test, unlike the storage it mirrors
  session.end();
  localStorage.clear();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
  document.documentElement.removeAttribute('lang');
  document.title = '';
});
