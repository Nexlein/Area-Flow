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

  'icons.title': 'Icônes',
  'icons.intro': 'Toutes les icônes de l\'application, par le nom à donner à <Icon name="…" />.',
  'icons.all.title': 'Toutes les icônes',
  'icons.use.title': 'Dans un bouton',
  'icons.use.withText': 'Supprimer le workflow',
  'icons.use.iconOnly': 'Supprimer le workflow',
};
