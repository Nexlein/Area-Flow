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
  'app.footer': 'Area-Flow, un projet AREA d’Epitech',

  'account.email': 'Adresse e-mail',
  'account.password': 'Mot de passe',
  'account.emailInvalid': 'Saisissez une adresse e-mail comme nom@exemple.fr',
  'account.emailTooLong': 'Utilisez au plus 254 caractères pour votre adresse e-mail',
  'account.fieldInvalid': 'Vérifiez ce champ et réessayez',

  'register.title': 'Créer votre compte',
  'register.intro':
    'Vos workflows restent les vôtres. Nous vous enverrons un lien pour confirmer l’adresse.',
  'register.passwordHint':
    'Entre 8 et 128 caractères. Quelques mots sans rapport font un mot de passe solide.',
  'register.passwordTooShort': 'Utilisez au moins 8 caractères pour votre mot de passe',
  'register.passwordTooLong': 'Utilisez au plus 128 caractères pour votre mot de passe',
  'register.submit': 'Créer le compte',
  'register.MAIL_UNAVAILABLE':
    'Nous n’avons pas pu envoyer l’e-mail de confirmation. Réessayez dans quelques minutes.',
  'register.sentTitle': 'Consultez votre boîte de réception',
  'register.sent':
    'Si {email} n’est pas encore confirmée, un lien de confirmation est en route. Ouvrez-le bientôt pour terminer, avant qu’il expire.',
  'register.haveAccount': 'Vous avez déjà un compte ?',
  'register.toLogin': 'Se connecter',

  'confirm.title': 'Confirmer votre e-mail',
  'confirm.intro': 'Dernière étape : confirmez cette adresse pour activer votre compte.',
  'confirm.submit': 'Confirmer mon e-mail',
  'confirm.doneTitle': 'E-mail confirmé',
  'confirm.done': 'Votre compte est prêt.',
  'confirm.toLogin': 'Se connecter',
  'confirm.invalidTitle': 'Ce lien ne fonctionne plus',
  'confirm.invalid':
    'Il est inconnu, déjà utilisé ou expiré. Pas encore confirmée ? Inscrivez-vous à nouveau avec la même adresse pour recevoir un nouveau lien.',
  'confirm.alreadyConfirmed': 'Déjà confirmée ?',
  'confirm.toRegister': 'S’inscrire à nouveau',

  'login.title': 'Connexion',
  'login.intro': 'Bon retour. Connectez-vous pour voir et lancer vos workflows.',
  'login.passwordMissing': 'Saisissez votre mot de passe',
  'login.submit': 'Se connecter',
  'login.INVALID_CREDENTIALS':
    'L’adresse e-mail ou le mot de passe est incorrect. Vérifiez les deux et réessayez.',
  'login.EMAIL_NOT_CONFIRMED':
    'Confirmez d’abord votre adresse e-mail : ouvrez le lien que nous vous avons envoyé. Perdu ? Inscrivez-vous à nouveau pour en recevoir un autre.',
  'login.noAccount': 'Nouveau sur Area-Flow ?',
  'login.toRegister': 'Créer un compte',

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

  'layouts.title': 'Mises en page',
  'layouts.intro':
    'Trois mises en page prêtes à l’emploi, chacune présentée comme un vrai écran. Faites glisser le coin inférieur droit d’un aperçu pour le voir à une autre largeur.',
  'layouts.frame': 'Aperçu de la mise en page {name}',
  'layouts.open': 'Ouvrir cette mise en page en pleine page',
  'layouts.centered.name': 'Formulaire centré',
  'layouts.centered.use':
    'Pour la connexion et le compte : une colonne étroite dans une carte, centrée quand la fenêtre a la place.',
  'layouts.centered.submit': 'Continuer',
  'layouts.list.name': 'Liste',
  'layouts.list.use':
    'Pour les workflows et les exécutions : une colonne large, le titre avec son action principale, et de la place pour une recherche au-dessus de la liste.',
  'layouts.list.action': 'Nouveau workflow',
  'layouts.list.search': 'Rechercher un workflow',
  'layouts.list.lastRun': 'Dernière exécution il y a 5 minutes',
  'layouts.list.row1': 'Publier les nouvelles issues dans le chat',
  'layouts.list.row2': 'Envoyer un résumé quotidien',
  'layouts.list.row3': 'Enregistrer les pièces jointes',
  'layouts.sidebar.name': 'Barre latérale',
  'layouts.sidebar.use':
    'Pour l’application connectée : la navigation à côté du contenu, repliée au-dessus sur un écran étroit.',
  'layouts.sidebar.navLabel': 'Sections',
  'layouts.sidebar.body':
    'Sur un écran large, la navigation reste à côté du contenu. Sur un écran étroit, ses liens passent au-dessus, et le contenu garde toute la largeur.',
  'layouts.sidebar.alert':
    'Le lien de la page ouverte est repéré dans le code, pas seulement par la couleur.',
  'layouts.nav.account': 'Compte',
  'layouts.nav.components': 'Composants',
  'layouts.nav.layouts': 'Mises en page',
  'icons.title': 'Icônes',
  'icons.intro': 'Toutes les icônes de l\'application, par le nom à donner à <Icon name="…" />.',
  'icons.all.title': 'Toutes les icônes',
  'icons.use.title': 'Dans un bouton',
  'icons.use.withText': 'Supprimer le workflow',
  'icons.use.iconOnly': 'Supprimer le workflow',
};
