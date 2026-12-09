// Language picker of the clients: each language listed in its own name and marked with its `lang`, so it is read correctly.
import { isLocale, localeNames, useI18n } from '../i18n/i18n.tsx';
import { SelectField } from './SelectField.tsx';

const options = Object.entries(localeNames).map(([value, label]) => ({
  value,
  label,
  lang: value,
}));

export function LanguageSwitcher() {
  const { t, locale, setLocale } = useI18n();

  return (
    <SelectField
      label={t('ui.language.label')}
      value={locale()}
      options={options}
      onChange={(event) => {
        const next = event.currentTarget.value;
        if (isLocale(next)) setLocale(next);
      }}
    />
  );
}
