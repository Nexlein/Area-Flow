// Root component of the web client: the translations around every screen; it shows the component gallery until F1's router (#109) lands.
import { I18nProvider } from '../shared/i18n/i18n.tsx';
import { ComponentGallery } from './screens/ComponentGallery.tsx';

export function App() {
  return (
    <I18nProvider>
      <ComponentGallery />
    </I18nProvider>
  );
}
