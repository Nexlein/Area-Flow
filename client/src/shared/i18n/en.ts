// English texts of the clients: the reference dictionary, whose keys and placeholders every other language provides.
// Keys are `area.name`: `ui` for the shared components, then one area per screen. `{name}` marks a placeholder.
export const en = {
  'ui.alert.error': 'Error:',
  'ui.alert.info': 'Information:',
  'ui.alert.success': 'Success:',
  'ui.alert.warning': 'Warning:',
  'ui.field.errorPrefix': 'Error:',
  'ui.field.required': '(required)',
  'ui.form.errorSummary': 'Fix the following to continue',
  'ui.language.label': 'Language',

  'gallery.title': 'Components',
  'gallery.intro':
    'The building blocks every screen is made of, each in its normal and error state.',
  'gallery.buttons.title': 'Buttons',
  'gallery.buttons.primary': 'Save changes',
  'gallery.buttons.secondary': 'Cancel',
  'gallery.buttons.danger': 'Disconnect',
  'gallery.buttons.busy': 'Saving',
  'gallery.alerts.title': 'Messages',
  'gallery.alerts.info': 'Workflows check for new events every five minutes.',
  'gallery.alerts.success': 'Workflow turned on.',
  'gallery.alerts.warningTitle': 'Connection expiring',
  'gallery.alerts.warning':
    'This Service connection expires in 3 days. Connect it again to keep your workflows running.',
  'gallery.alerts.error': 'The Service refused the connection. Connect it again.',
  'gallery.form.title': 'Profile',
  'gallery.form.name': 'Display name',
  'gallery.form.nameHint': 'Shown to the people you share a workflow with.',
  'gallery.form.nameMissing': 'Enter a display name',
  'gallery.form.email': 'Email',
  'gallery.form.digest': 'Summary email',
  'gallery.form.digestNever': 'Never',
  'gallery.form.digestDaily': 'Every day',
  'gallery.form.digestWeekly': 'Every week',
  'gallery.form.notify': 'Email me when a run fails',
  'gallery.form.notifyHint': 'Sent to the email address above.',
  'gallery.form.save': 'Save profile',
  'gallery.saved': 'Profile saved for {name}.',
} as const;

/** A dictionary of the clients: every key of the English one, with its text in that language. */
export type Messages = { readonly [Key in keyof typeof en]: string };
