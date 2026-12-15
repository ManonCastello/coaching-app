# Fitlog — refonte web du 15 décembre 2026

Branche isolée `codex/web-experience`, base `80f6df6` (main récupérée le 15 décembre).
Aucun changement des dépendances, API, règles Firebase, données ou application iPhone.

## Parcours proposés

- Accueil coach élargi : cartes élèves, formule Gold/Platinum (ancienne valeur
  `platinium` comprise), mode de suivi, journal du jour, pas ; filtres et recherche
  insensible aux accents. Une lecture échouée est distinguée d'un journal absent.
- Consultations et invitations en sections repliées sous les élèves. Les liens
  de consultation utilisent l'identifiant Firestore, pas un champ interne supposé.
- Journal coach : aperçu serveur, commentaire facultatif et validation directe,
  puis prochaine journée. Historique fermé par défaut et chargé à la demande.
  Le jeton, l'identifiant de mutation et les contrôles serveur sont conservés.
- Accueil élève : accès journal/progrès, bilan disponible quel que soit le jour,
  encouragement sans série inventée, sommeil au dixième, solde doré, distinction
  valeurs absentes/zéro. Le mode intuitif ne dévoile pas calories/macros.
- Journal : sélecteur calendrier et flèches ; dates futures refusées.
- Largeurs adaptées pour journal, bilan, repas, progrès, profil et consultation.
  Onglet Journal renommé, page active annoncée à l'accessibilité.
- Accueils coach et élève : erreur explicite avec nouvelle tentative, réponses
  tardives écartées lors d'un changement de compte.

## Vérification de cette branche isolée

- 63 tests réussis / 16 suites, dont filtres, recherche, échec de réactivation,
  idempotence de validation, historique, mode intuitif, calendrier, changement
  de compte pendant une lecture et données manquantes.
- Compilation production réussie ; diff sans erreur d'espacement.
- Démonstration locale avec données fictives à http://127.0.0.1:4181/ : accueil
  coach, journal coach et accueil élève. Rendu vérifié sur ordinateur et à 390 px,
  sans débordement horizontal constaté pour les deux nouveaux accueils.
- Les éléments visuels proviennent de vrais composants ; les liens de cette
  démonstration isolée ne constituent pas une recette connectée des pages cible.

## Avant publication réelle

Tester la branche sur une prévisualisation connectée : connexion coach/élève,
photos privées (paramètres et origine CORS spécifiques), consultation, changement
historique de date, sauvegardes et refus serveur. Utiliser uniquement une fiche
fictive pour les essais de validation ou réouverture.

La publication de production et la fusion dans main restent une étape distincte,
après cette recette. Ne pas déployer le dossier de travail iPhone/serveur :
il contient d'autres chantiers non inclus dans cette branche.
