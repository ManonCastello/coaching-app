# Fitlog web — deuxième lot visuel, 15 décembre 2026

Branche de prévisualisation `codex/web-experience` ; aucune fusion dans main.
Manon a demandé d’étendre la refonte à l’ensemble du web et autorisé les réglages
photos de cette seule prévisualisation.

## Écrans repris

- Navigation commune : barre latérale sur ordinateur, barre flottante mobile,
  accès au profil et bascule coach/suivi personnel. Progrès et guide disponibles
  aussi en intuitif. Navigation adaptée aux formulaires et dossiers ouverts.
- Accueil élève : titres, cartes et boutons proches du vocabulaire visuel iPhone.
- Journal : formulaires en lignes regroupées alimentation/mouvement/sommeil,
  portion estimée, séance, activité supplémentaire ; sommeil au dixième.
  Les transactions, le gel après validation et les priorités Santé manuelles
  sont conservés. Une estimation n’est pas transformée en journée sans comptage.
- Bilans : nouveau journal chronologique avec liens par identifiant Firestore ;
  sélecteur d’historique dans le formulaire, bouton doré, mêmes photos privées,
  champs, évaluations et sauvegardes. Une sélection inconnue refuse l’ouverture.
- Repas : catalogue et repères du prototype iPhone, tuiles, recherche, favoris
  en mémoire, panier, ajout d’une portion puis ajustements de 0,5 ; chaque repas
  conserve sa composition en mémoire lors du changement de repas.
  Jauges et pourcentages en intuitif, aucun chiffre de calorie/macro affiché.
- Repères : distributions calorie et macro du profil ; aucune cible inventée
  si la répartition ou les valeurs sont manquantes. Les aliments personnalisés
  historiques sont acceptés, mais leurs nutriments inconnus restent inconnus.
  Le coach doit enregistrer une répartition totalisant 100 %.
- Guide : assiette visuelle, portions et FAQ de fonctionnement, recherche.
- Progrès : graphique de mensurations sélectionnable, vraies dates de bilan,
  valeurs lisibles, derniers relevés au lieu des 90 plus anciens ; photos privées.
- Consultations : liste dédiée, recherche et accès aux fiches existantes ; même
  formulaire et opérations d’enregistrement, présentation commune.
- Profil et connexion : présentation harmonisée ; chiffres nutritionnels masqués
  dans le profil intuitif, lien de confidentialité désormais relié à un écran de
  contact réel. Cet écran n’est pas une politique juridique exhaustive.

## Limites explicites

Ce lot harmonise les écrans existants et ajoute les parcours de lecture utiles.
Il ne déploie pas de nouveau serveur, de règles, de programme sportif, de FAQ
personnalisée éditable par coach ou d’ebook payant. La FAQ est générale.
La composition des repas et les favoris restent en mémoire de l’écran ; aucun
remplissage automatique du journal n’est annoncé. La notice dans l’écran le dit.
La politique de confidentialité complète et les fonctions d’export/suppression
préparées dans l’autre chantier ne sont pas publiées par ce lot.

Les valeurs alimentaires proviennent du catalogue local iPhone existant et ne
sont pas de nouvelles équivalences universelles. Les portions domestiques sont
présentées comme approximatives.

## Contrôles

- Compilation production finale réussie : /private/tmp/fitlog-web-full-design-final-build-20261215.log.
- 76 tests réussis, 22 suites : /private/tmp/fitlog-web-full-design-final-tests-20261215.log.
- Tests : navigation, intuitif, portions, budgets, aliments personnalisés,
  calendrier, ouverture/enregistrement des anciens bilans, calculs et reprise des
  validations existantes. Aucune donnée réelle utilisée dans ces essais.
- Démonstration complète des vrais composants à http://127.0.0.1:4182/ avec
  Firebase/Auth/Functions remplacés par des adaptateurs strictement fictifs.
- Contrôle visuel ordinateur et 390 px : navigation personnelle, journal,
  repas, historique/formulaire de bilan, FAQ, courbes. Largeur de contenu égale
  à 390 px pour les écrans mobiles inspectés.

## Photos de la prévisualisation

Les deux paramètres publics sont ajoutés uniquement pour `codex/web-experience` :
REACT_APP_PRIVATE_PHOTOS=true et le bucket privé photos Fitlog existant.
Le CORS est préparé pour une seule origine stable, GET/HEAD, sans joker.
L’exécution s’est arrêtée avant toute mutation du bucket car la session Google
est expirée. Une reconnexion reste nécessaire pour terminer ce point autorisé.

## Publication

L’envoi public du second lot a été bloqué par le contrôle automatique, qui exige
un accord explicite supplémentaire pour ce périmètre élargi. Le premier lot
reste seul sur la prévisualisation distante. Aucun contournement ni déploiement
alternatif effectué.
