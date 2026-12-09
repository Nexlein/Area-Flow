// Renders a piece of UI the way the app does: inside the translations provider, so components can read their texts.
import { render } from '@solidjs/testing-library';
import type { JSX } from 'solid-js';
import { I18nProvider } from '../../src/shared/i18n/i18n.tsx';

export function renderWithI18n(ui: () => JSX.Element): ReturnType<typeof render> {
  return render(() => <I18nProvider>{ui()}</I18nProvider>);
}
