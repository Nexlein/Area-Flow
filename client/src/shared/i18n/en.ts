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
  'app.footer': 'Area-Flow, an Epitech AREA project',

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

  'layouts.title': 'Layouts',
  'layouts.intro':
    'Three ready-made page layouts, each previewed as a real screen. Drag the bottom-right corner of a preview to see it at another width.',
  'layouts.frame': 'Preview of the {name} layout',
  'layouts.open': 'Open this layout in a full page',
  'layouts.centered.name': 'Centred form',
  'layouts.centered.use':
    'For login and account screens: one narrow column in a card, centred when the window has room.',
  'layouts.centered.submit': 'Continue',
  'layouts.list.name': 'List',
  'layouts.list.use':
    'For workflows and runs: a wide column, the title with its one main action, and room for a search above the list.',
  'layouts.list.action': 'New workflow',
  'layouts.list.search': 'Search workflows',
  'layouts.list.lastRun': 'Last run 5 minutes ago',
  'layouts.list.row1': 'Post new issues to chat',
  'layouts.list.row2': 'Send a daily summary',
  'layouts.list.row3': 'Save attachments to storage',
  'layouts.sidebar.name': 'Sidebar',
  'layouts.sidebar.use':
    'For the logged-in app: side navigation next to the content, wrapped above it on a narrow screen.',
  'layouts.sidebar.navLabel': 'Sections',
  'layouts.sidebar.body':
    'On a wide screen the navigation stays beside the content. On a narrow one its links wrap above it, so the content keeps the full width.',
  'layouts.sidebar.alert':
    'The link of the page you are on is marked in the markup, not only by colour.',
  'layouts.nav.account': 'Account',
  'layouts.nav.components': 'Components',
  'layouts.nav.layouts': 'Layouts',
  'icons.title': 'Icons',
  'icons.intro': 'Every icon of the app, by the name you give to <Icon name="…" />.',
  'icons.all.title': 'All icons',
  'icons.use.title': 'In a button',
  'icons.use.withText': 'Delete workflow',
  'icons.use.iconOnly': 'Delete workflow',
} as const;

/** A dictionary of the clients: every key of the English one, with its text in that language. */
export type Messages = { readonly [Key in keyof typeof en]: string };
