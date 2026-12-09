// Root component of the web client: the translations and the router around every screen. The route table is in routes.tsx.
import { Router } from '@solidjs/router';
import { I18nProvider } from '../shared/i18n/i18n.tsx';
import { routes } from './routes.tsx';
import { Shell } from './Shell.tsx';

export function App() {
  return (
    <I18nProvider>
      <Router root={Shell}>{routes}</Router>
    </I18nProvider>
  );
}
