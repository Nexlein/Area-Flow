// French texts of the clients: typed against the English dictionary, so a missing or unknown key fails the typecheck.
import type { Messages } from './en.ts';

export const fr: Messages = {
  'ui.alert.error': 'Erreur :',
  'ui.alert.info': 'Information :',
  'ui.alert.success': 'Succès :',
  'ui.alert.warning': 'Attention :',
  'ui.field.errorPrefix': 'Erreur :',
  'ui.field.required': '(obligatoire)',
  'ui.form.errorSummary': 'Corrigez les points suivants pour continuer',
  'ui.language.label': 'Langue',

  'error.UNAUTHENTICATED': 'Votre session est terminée. Connectez-vous à nouveau.',
  'error.VALIDATION_FAILED': 'Le serveur a refusé les données envoyées. Vérifiez-les et réessayez.',
  'error.NETWORK': 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.',
  'error.WORKFLOW_INVALID':
    "Ce workflow ne peut pas encore s'exécuter. Corrigez les points listés et enregistrez à nouveau.",
  'error.WORKFLOW_NOT_FOUND': "Ce workflow n'existe pas, ou il ne vous appartient pas.",
  'error.UNKNOWN': 'Un problème est survenu de notre côté. Réessayez dans un instant.',
  'error.title': 'Impossible de charger cet écran',

  'resource.loading': 'Chargement…',
  'resource.retry': 'Réessayer',

  'app.skipLink': 'Aller au contenu',
  'app.logout': 'Se déconnecter',

  'login.title': 'Connexion',
  'login.intro': 'Le formulaire de connexion arrive avec la fonctionnalité des comptes.',
  'login.devTitle': 'Développement uniquement',
  'login.devToken': 'Jeton de session',
  'login.devHint': 'Collez un jeton accepté par le serveur pour essayer les écrans protégés.',
  'login.devSubmit': 'Utiliser ce jeton',

  'notFound.title': 'Page introuvable',
  'notFound.back': "Retour à l'accueil",

  'me.title': 'Votre compte',
  'me.email': 'Connecté en tant que {email}',

  'gallery.title': 'Composants',
  'gallery.intro': 'Les briques de chaque écran, chacune dans son état normal et en erreur.',
  'gallery.buttons.title': 'Boutons',
  'gallery.buttons.primary': 'Enregistrer les modifications',
  'gallery.buttons.secondary': 'Annuler',
  'gallery.buttons.danger': 'Déconnecter',
  'gallery.buttons.busy': 'Enregistrement',
  'gallery.alerts.title': 'Messages',
  'gallery.alerts.info': 'Les workflows vérifient les nouveaux événements toutes les cinq minutes.',
  'gallery.alerts.success': 'Workflow activé.',
  'gallery.alerts.warningTitle': 'Connexion bientôt expirée',
  'gallery.alerts.warning':
    'Cette connexion au Service expire dans 3 jours. Reconnectez-la pour que vos workflows continuent.',
  'gallery.alerts.error': 'Le Service a refusé la connexion. Reconnectez-le.',
  'gallery.form.title': 'Profil',
  'gallery.form.name': 'Nom affiché',
  'gallery.form.nameHint': 'Visible des personnes avec qui vous partagez un workflow.',
  'gallery.form.nameMissing': 'Saisissez un nom affiché',
  'gallery.form.email': 'E-mail',
  'gallery.form.digest': 'E-mail récapitulatif',
  'gallery.form.digestNever': 'Jamais',
  'gallery.form.digestDaily': 'Chaque jour',
  'gallery.form.digestWeekly': 'Chaque semaine',
  'gallery.form.notify': "M'avertir par e-mail quand une exécution échoue",
  'gallery.form.notifyHint': "Envoyé à l'adresse e-mail ci-dessus.",
  'gallery.form.save': 'Enregistrer le profil',
  'gallery.saved': 'Profil enregistré pour {name}.',

  'builder.titleNew': 'Nouveau workflow',
  'builder.titleEdit': 'Modifier le workflow',
  'builder.intro':
    "Un workflow part d'un déclencheur, exécute ses réactions dans l'ordre, et peut se séparer en deux avec une condition.",
  'builder.name': 'Nom',
  'builder.nameHint': 'Vous seul le voyez ; il sert à retrouver le workflow plus tard.',
  'builder.save': 'Enregistrer le workflow',
  'builder.saved': 'Workflow enregistré.',
  'builder.nodeTitle': '{place} : {name}',
  'builder.moveUp': 'Monter {node}',
  'builder.moveDown': 'Descendre {node}',
  'builder.remove': 'Supprimer {node}',

  'builder.trigger.title': 'Déclencheur',
  'builder.trigger.label': 'Quand ceci se produit',
  'builder.trigger.choose': 'Choisir un déclencheur',
  'builder.trigger.none': "Le serveur n'offre pas encore de déclencheur.",

  'builder.steps.title': 'Alors faire',
  'builder.steps.empty': "Aucune réaction pour l'instant. Ajoutez la première ci-dessous.",
  'builder.steps.need': "Choisissez d'abord un déclencheur : les réactions s'exécutent après lui.",
  'builder.step': 'Étape {n}',
  'builder.add.label': 'Réaction à ajouter : {list}',
  'builder.add.choose': 'Choisir une réaction',
  'builder.add.button': 'Ajouter',
  'builder.add.buttonFor': 'Ajouter à : {list}',

  'builder.condition.title': 'Condition',
  'builder.condition.intro':
    "Séparez le workflow en deux : une liste de réactions si c'est vrai, une autre sinon.",
  'builder.condition.add': 'Ajouter une condition',
  'builder.condition.remove': 'Supprimer la condition',
  'builder.condition.need':
    'Une condition compare une valeur publiée par un nœud précédent. Choisissez un déclencheur qui en publie une.',
  'builder.condition.left': 'Comparer cette valeur',
  'builder.condition.operator': 'Opérateur',
  'builder.condition.right': 'Avec',
  'builder.condition.then': "Si c'est vrai",
  'builder.condition.else': 'Sinon',
  'builder.condition.thenStep': 'Si vrai, étape {n}',
  'builder.condition.elseStep': 'Sinon, étape {n}',
  'builder.condition.emptyBranch': "Rien ne s'exécute ici : le workflow s'arrête.",

  'builder.operator.equals': 'est égal à',
  'builder.operator.not_equals': "n'est pas égal à",
  'builder.operator.contains': 'contient',
  'builder.operator.greater_than': 'est supérieur à',
  'builder.operator.less_than': 'est inférieur à',

  'builder.value.yes': 'Oui',
  'builder.value.no': 'Non',
  'builder.value.choose': 'Choisir…',
  'builder.value.fixed': 'Saisir une valeur',
  'builder.insert.label': "Insérer une donnée d'un nœud précédent",
  'builder.insert.choose': 'Choisir une donnée à insérer',
  'builder.keyOf': '{node} : {key}',
  'builder.optionalKey': '{key} (pas toujours présente)',

  'builder.error.at': '{place} : {message}',
  'builder.error.unknown': "Cette valeur n'est pas acceptée.",
  'builder.error.name_required': 'Donnez un nom au workflow.',
  'builder.error.right_required': 'Saisissez un nombre de comparaison.',
  'builder.error.trigger_required': 'Choisissez un déclencheur.',
  'builder.error.unknown_node_type': "Le serveur n'offre plus ce nœud. Choisissez-en un autre.",
  'builder.error.wrong_node_kind': 'Ce nœud ne peut pas être utilisé ici.',
  'builder.error.param_required': 'Remplissez ce champ.',
  'builder.error.unknown_param': 'Le serveur ne connaît pas ce champ.',
  'builder.error.invalid_param_type':
    'Cette valeur est du mauvais type : un nombre, un oui ou non, ou du texte était attendu.',
  'builder.error.invalid_choice': 'Choisissez une des valeurs de la liste.',
  'builder.error.key_path_malformed':
    'Une donnée est mal écrite. Insérez-la à nouveau depuis la liste.',
  'builder.error.key_path_unclosed':
    "Une donnée n'est pas refermée. Insérez-la à nouveau depuis la liste.",
  'builder.error.key_path_in_trigger':
    "Le déclencheur ne peut pas utiliser la donnée d'un autre nœud : saisissez une valeur fixe.",
  'builder.error.unknown_node': "Ceci utilise la donnée d'un nœud qui n'existe plus.",
  'builder.error.node_not_earlier':
    "Ceci utilise la donnée d'un nœud qui s'exécute plus tard ou dans l'autre branche.",
  'builder.error.unknown_key': 'Ceci utilise une donnée que son nœud ne publie pas.',
  'builder.error.key_type_mismatch': 'Ceci utilise une donnée du mauvais type pour ce champ.',
  'builder.error.operator_not_for_type':
    'Cette comparaison ne convient pas au type de la valeur. Choisissez-en une autre.',
  'builder.error.right_type_mismatch': 'La valeur de comparaison doit être du même type.',
  'builder.error.empty_condition':
    'Mettez au moins une réaction dans une branche, ou supprimez la condition.',
  'builder.error.no_reaction': 'Ajoutez au moins une réaction.',
  'builder.error.duplicate_node_id':
    'Deux nœuds ont le même identifiant. Supprimez-en un et ajoutez-le à nouveau.',
  'builder.error.invalid_node_id':
    'Le déclencheur a un mauvais identifiant. Choisissez à nouveau le déclencheur.',
};
