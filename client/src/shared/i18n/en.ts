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
  'error.WORKFLOW_INVALID': 'This workflow cannot run yet. Fix the points listed and save again.',
  'error.WORKFLOW_NOT_FOUND': 'This workflow does not exist, or it is not yours.',
  'error.UNKNOWN': 'Something went wrong on our side. Try again in a moment.',
  'error.title': 'Could not load this screen',

  'resource.loading': 'Loading…',
  'resource.retry': 'Try again',

  'app.skipLink': 'Skip to the content',
  'app.logout': 'Log out',

  'login.title': 'Log in',
  'login.intro': 'The sign-in form comes with the accounts feature.',
  'login.devTitle': 'Development only',
  'login.devToken': 'Session token',
  'login.devHint': 'Paste a token the server accepts to try the protected screens.',
  'login.devSubmit': 'Use this token',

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

  'builder.titleNew': 'New workflow',
  'builder.titleEdit': 'Edit workflow',
  'builder.intro':
    'A workflow starts from a trigger, runs its reactions in order, and can split in two with one condition.',
  'builder.name': 'Name',
  'builder.nameHint': 'Only you see it; it helps you find the workflow later.',
  'builder.save': 'Save workflow',
  'builder.saved': 'Workflow saved.',
  'builder.nodeTitle': '{place}: {name}',
  'builder.moveUp': 'Move {node} up',
  'builder.moveDown': 'Move {node} down',
  'builder.remove': 'Remove {node}',

  'builder.trigger.title': 'Trigger',
  'builder.trigger.label': 'When this happens',
  'builder.trigger.choose': 'Choose a trigger',
  'builder.trigger.none': 'The server offers no trigger yet.',

  'builder.steps.title': 'Then do',
  'builder.steps.empty': 'No reaction yet. Add the first one below.',
  'builder.steps.need': 'Choose a trigger first: reactions run after it.',
  'builder.step': 'Step {n}',
  'builder.add.label': 'Reaction to add: {list}',
  'builder.add.choose': 'Choose a reaction',
  'builder.add.button': 'Add',
  'builder.add.buttonFor': 'Add to {list}',

  'builder.condition.title': 'Condition',
  'builder.condition.intro':
    'Split the workflow in two: one list of reactions if it is true, another if not.',
  'builder.condition.add': 'Add a condition',
  'builder.condition.remove': 'Remove the condition',
  'builder.condition.need':
    'A condition compares a value an earlier node publishes. Choose a trigger that publishes one.',
  'builder.condition.left': 'Compare this value',
  'builder.condition.operator': 'Operator',
  'builder.condition.right': 'With',
  'builder.condition.then': 'If it is true',
  'builder.condition.else': 'Otherwise',
  'builder.condition.thenStep': 'If true, step {n}',
  'builder.condition.elseStep': 'Otherwise, step {n}',
  'builder.condition.emptyBranch': 'Nothing runs here: the workflow ends.',

  'builder.operator.equals': 'is equal to',
  'builder.operator.not_equals': 'is not equal to',
  'builder.operator.contains': 'contains',
  'builder.operator.greater_than': 'is greater than',
  'builder.operator.less_than': 'is less than',

  'builder.value.yes': 'Yes',
  'builder.value.no': 'No',
  'builder.value.choose': 'Choose…',
  'builder.value.fixed': 'Enter a value',
  'builder.insert.label': 'Insert data from an earlier node',
  'builder.insert.choose': 'Choose a value to insert',
  'builder.keyOf': '{node}: {key}',
  'builder.optionalKey': '{key} (not always present)',

  // One text per code of a save error (docs/architecture/workflow-model.md); `unknown` words any other code
  'builder.error.at': '{place}: {message}',
  'builder.error.unknown': 'This value is not accepted.',
  'builder.error.name_required': 'Give the workflow a name.',
  'builder.error.right_required': 'Enter a number to compare with.',
  'builder.error.trigger_required': 'Choose a trigger.',
  'builder.error.unknown_node_type':
    'The server does not offer this node any more. Choose another.',
  'builder.error.wrong_node_kind': 'This node cannot be used here.',
  'builder.error.param_required': 'Fill in this field.',
  'builder.error.unknown_param': 'The server does not know this field.',
  'builder.error.invalid_param_type':
    'This value has the wrong kind: a number, a yes or no, or text was expected.',
  'builder.error.invalid_choice': 'Choose one of the values in the list.',
  'builder.error.key_path_malformed':
    'A piece of data is written wrongly. Insert it again from the list.',
  'builder.error.key_path_unclosed':
    'A piece of data is not closed. Insert it again from the list.',
  'builder.error.key_path_in_trigger':
    'The trigger cannot use data from another node: enter a fixed value.',
  'builder.error.unknown_node': 'This uses data from a node that does not exist any more.',
  'builder.error.node_not_earlier':
    'This uses data from a node that runs later or in the other branch.',
  'builder.error.unknown_key': 'This uses data that its node does not publish.',
  'builder.error.key_type_mismatch': 'This uses data of the wrong kind for this field.',
  'builder.error.operator_not_for_type':
    'This comparison does not fit the kind of value. Choose another.',
  'builder.error.right_type_mismatch': 'The value to compare with must be of the same kind.',
  'builder.error.empty_condition':
    'Put at least one reaction in a branch, or remove the condition.',
  'builder.error.no_reaction': 'Add at least one reaction.',
  'builder.error.duplicate_node_id':
    'Two nodes share the same identifier. Remove one and add it again.',
  'builder.error.invalid_node_id': 'The trigger has a wrong identifier. Choose the trigger again.',
} as const;

/** A dictionary of the clients: every key of the English one, with its text in that language. */
export type Messages = { readonly [Key in keyof typeof en]: string };
