# Garchive — modules Jeux et PDMarket

Cette branche intègre les modules au wiki existant et ajoute les contrôles côté serveur. **La migration SQL et la fonction Edge doivent être installées dans le projet Supabase avant que ces modules puissent fonctionner.** Aucun déploiement Supabase n'est effectué par un commit GitHub.

## Fichiers ajoutés / modifiés

- `js/community.js` : interface Jeux, échiquier, invitations, ELO, PDMarket, profils et réglages.
- `css/community.css` : styles cohérents avec les variables de thème Garchive.
- `supabase/migrations/202612270001_community.sql` : tables, RLS, publication Realtime et incrément ELO atomique.
- `supabase/functions/community-api/index.ts` : API serveur authentifiée, vérification des rôles, votes, résultats, invitations et validation des coups.
- `android/app/src/main/assets/js/community.js`, `android/app/src/main/assets/css/community.css`, `android/app/src/main/assets/index.html` : copie de l'intégration pour l'application Android.
- `index.html` à la racine charge déjà `css/community.css` et `js/community.js`.

La personnalisation avatar/bannière/bio/couleurs et la gestion des badges existaient déjà dans Garchive : elles sont conservées. L'ELO et « Mon meilleur pari » sont ajoutés à l'affichage du profil.

## Installation Supabase obligatoire

1. Ouvre le projet Supabase utilisé par Garchive.
2. Va dans **SQL Editor**, colle le contenu de `supabase/migrations/202612270001_community.sql`, puis exécute-le.
3. Depuis la racine du dépôt, déploie la fonction :

   ```bash
   supabase functions deploy community-api
   ```

4. Vérifie que les secrets standards Supabase de la fonction sont disponibles : `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY`. Ne place jamais la clé service role dans le navigateur.
5. Déploie le site avec les fichiers de cette branche. Pour Android, reconstruis l'APK après mise à jour des assets.

## Sécurité et fonctionnement

- Les mutations des tables communautaires n'ont pas de politiques d'écriture pour les clients authentifiés. Elles passent par `community-api`, qui vérifie la session, le rôle et les règles.
- La fonction reconnaît un administrateur à partir du champ `role` de la ligne Garchive `store(kind='user', key=auth.uid())`. Il faut donc conserver une politique RLS stricte sur la table `store` : un membre ne doit jamais pouvoir modifier lui-même son rôle ou celui d'un autre membre.
- PDMarket permet un vote par membre et par proposition ; un membre peut modifier son vote tant que la proposition est ouverte.
- Seul un compte dont le rôle Garchive est `admin` peut déclarer le résultat.
- Les coups d'échecs sont validés côté serveur avec chess.js. Les règles légales, échecs, mats, pat, roque, prise en passant et promotions sont prises en compte.
- Une victoire ajoute 100 ELO au gagnant. L'incrément est atomique côté base. Les nuls ne modifient pas l'ELO.
- Les tables sont publiées dans Supabase Realtime pour actualiser les parties et votes sur les autres appareils.
- Les invitations créent également un message privé dans Chaturbate ; l'acceptation/refus se fait depuis Jeux.

## Vérifications à effectuer après installation

- Tester avec deux comptes distincts (pas deux onglets du même compte).
- Vérifier une invitation, son message Chaturbate, l'acceptation et les coups depuis deux appareils.
- Tester roque, prise en passant, promotion, échec et mat.
- Vérifier que seul l'admin peut clôturer une proposition.
- Vérifier le vote unique, les pourcentages, la liste des votants et « Mon meilleur pari ».
- Vérifier l'accès avec un rôle autorisé et un rôle non autorisé.
- Vérifier le rendu desktop et mobile, ainsi que l'APK si l'application Android est utilisée.

## Limites restantes

Le code est préparé sur une branche de travail. Il n'est pas encore déployé sur Supabase ni fusionné dans `main`. Les vérifications nécessitant le projet Supabase réel et deux comptes doivent être effectuées après exécution de la migration et déploiement de la fonction. Ne considère pas le module comme prêt en production avant ces tests.
