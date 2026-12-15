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

  // Shown for a failed server call: one text per error `code` (api/errors.ts), so every screen words it the same way
  'error.UNAUTHENTICATED': 'Your session has ended. Log in again.',
  'error.VALIDATION_FAILED': 'The server refused the data you sent. Check it and try again.',
  'error.NETWORK': 'The server cannot be reached. Check your connection and try again.',
  'error.UNKNOWN': 'Something went wrong on our side. Try again in a moment.',
  'error.title': 'Could not load this screen',

  'resource.loading': 'Loading…',
  'resource.retry': 'Try again',

  'app.skipLink': 'Skip to the content',
  'app.logout': 'Log out',
  'app.nav': 'Main',
  'app.services': 'Services',

  // Shared by the account screens
  'account.email': 'Email address',
  'account.password': 'Password',
  'account.emailInvalid': 'Enter an email address like name@example.com',
  'account.emailTooLong': 'Use at most 254 characters for your email address',
  'account.fieldInvalid': 'Check this field and try again',

  'register.title': 'Create your account',
  'register.intro': 'Your workflows stay yours. We will email you a link to confirm the address.',
  'register.passwordHint': 'Between 8 and 128 characters. A few unrelated words make a strong one.',
  'register.passwordTooShort': 'Use at least 8 characters for your password',
  'register.passwordTooLong': 'Use at most 128 characters for your password',
  'register.submit': 'Create account',
  'register.MAIL_UNAVAILABLE':
    'We could not send the confirmation email. Try again in a few minutes.',
  'register.sentTitle': 'Check your inbox',
  'register.sent':
    'If {email} is not confirmed yet, a confirmation link is on its way. Open it soon to finish, before it expires.',
  'register.haveAccount': 'Already have an account?',
  'register.toLogin': 'Log in',

  'confirm.title': 'Confirm your email',
  'confirm.intro': 'One step left: confirm this address to activate your account.',
  'confirm.submit': 'Confirm my email',
  'confirm.doneTitle': 'Email confirmed',
  'confirm.done': 'Your account is ready.',
  'confirm.toLogin': 'Log in',
  'confirm.invalidTitle': 'This link no longer works',
  'confirm.invalid':
    'It is unknown, already used or expired. Not confirmed yet? Register again with the same address to get a new link.',
  'confirm.alreadyConfirmed': 'Already confirmed?',
  'confirm.toRegister': 'Register again',

  'login.title': 'Log in',
  'login.intro': 'Welcome back. Log in to see and run your workflows.',
  'login.passwordMissing': 'Enter your password',
  'login.submit': 'Log in',
  'login.INVALID_CREDENTIALS': 'The email address or password is wrong. Check both and try again.',
  'login.EMAIL_NOT_CONFIRMED':
    'Confirm your email address first: open the link we emailed you. Lost it? Register again for a new one.',
  'login.noAccount': 'New to Area-Flow?',
  'login.toRegister': 'Create an account',

  'notFound.title': 'Page not found',
  'notFound.back': 'Back to the home page',

  'me.title': 'Your account',
  'me.email': 'Signed in as {email}',

  'services.title': 'Services',
  'services.intro':
    'Connect your account on a Service once: your workflows then act there while you are away.',
  'services.actions': 'Actions: what can start a workflow',
  'services.reactions': 'REActions: what a workflow can do',
  'services.none': 'None',
  'services.noAccount': 'No account needed',
  'services.notConnected': 'Not connected',
  'services.connectedSince': 'Connected since {date}',
  'services.connect': 'Connect',
  'services.connectNamed': 'Connect {name}',
  'services.disconnect': 'Disconnect',
  'services.disconnectNamed': 'Disconnect {name}',
  'services.confirmDisconnect':
    'Disconnect {name}? Workflows that use {name} stop until you connect it again.',
  'services.cancel': 'Cancel',
  // The outcome of a connection, shown once the provider has sent the user back
  'services.connected': '{name} is connected.',
  'services.failedTitle': 'Not connected',
  'services.ACCESS_DENIED':
    'You cancelled the connection to {name}. Connect it again whenever you like.',
  'services.STATE_INVALID':
    'This connection link expired or was already used. Connect {name} again.',
  'services.CONNECTION_FAILED': '{name} refused the connection. Try again in a moment.',

  'serviceCallback.title': 'Connecting your account',
  'serviceCallback.working': 'Finishing the connection…',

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

  'icons.title': 'Icons',
  'icons.intro': 'Every icon of the app, by the name you give to <Icon name="…" />.',
  'icons.all.title': 'All icons',
  'icons.use.title': 'In a button',
  'icons.use.withText': 'Delete workflow',
  'icons.use.iconOnly': 'Delete workflow',
} as const;

/** A dictionary of the clients: every key of the English one, with its text in that language. */
export type Messages = { readonly [Key in keyof typeof en]: string };
