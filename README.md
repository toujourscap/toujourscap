# Toujours cap !

Ressources pédagogiques pour le cycle 2 (GS, CP, CE1, CE2) — https://toujourscap.com

- `site/` : le site publié (dossier de sortie pour Cloudflare Pages).
- `build.py` : régénère `site/` à partir de `posts.json` et `assets/`.
- `assets/` : feuille de style, favicon, outils autonomes.
- `functions/` + `lib/` : commentaires sous les articles (Cloudflare Pages Functions + base D1).

## Commentaires

Les messages sont enregistrés dans une base Cloudflare D1 et n'apparaissent qu'après validation sur
https://toujourscap.com/admin/commentaires (identifiant `admin`, mot de passe = variable `ADMIN_PASSWORD`).
Réglages du projet Pages : liaison D1 nommée `DB` + variable secrète `ADMIN_PASSWORD`.
Alerte e-mail à chaque nouveau commentaire (facultatif) : secret `RESEND_API_KEY` (compte resend.com)
+ variable `NOTIF_EMAIL` (adresse du compte Resend).
La table est créée automatiquement. Tant que la base n'est pas reliée, la section reste masquée.

## Statistiques

Compteur de visites maison, consultable sur https://toujourscap.com/admin/stats (mêmes identifiants que la modération).
Chaque page envoie une requête à `/api/vue`, enregistrée dans la table `vues` de la même base D1.
Aucun cookie de suivi ni adresse IP stockée : un visiteur est reconnu seulement le temps d'une journée.
Les visites faites depuis un appareil où l'admin a été ouvert ne sont pas comptées (cookie `tc_admin`).
Depuis le 26/11/2026 : temps passé (onglet visible, `vid` + `duree`), heure, pays et région (Cloudflare), repère « déjà venu »
(localStorage `tc_vu`, sans identifiant), provenance précise (`utm_source`, navigateurs intégrés Instagram/Facebook/Pinterest),
classée par `categorie()` dans `lib/stats.js`. Jeux : `assets/mesure.js` (injecté par build.py dans chaque /outils/*.html)
→ table `jeux_ev` (ouvert, commence, fin via `TDC.note`, duree, doc, word, impr). `site/jeux.json` relie chaque jeu à son article.
Page admin : périodes 7 j / 30 j / 3 mois / 12 mois ou dates au choix, comparaison avec la période précédente,
filtre par page (`?f=/post/…/`), export CSV (`?csv=pages|jeux|sources|jours`) et bouton « Copier » sur chaque tableau.

## Correction par IA (professeur Zigzag)

`functions/api/zigzag.js` + `lib/zigzag.js` : correction des phrases d'élèves par Claude (Anthropic), partagée par tous les jeux.
Jeux branchés : Redis la règle (redire la règle), Le secret de la pyramide (redire le problème, étape 2 facultative), La Bibliothèque des contes (questions « avec mes mots » en fin de lecture ; entrées générées depuis le jeu : conte-niveau-n°).
Les consignes et les contenus de chaque jeu sont dans `lib/zigzag.js` (la page n'envoie que le nom du jeu, l'élément et la phrase).
Réglages du projet Pages : secret `ANTHROPIC_API_KEY` (sans lui, la correction reste masquée et les jeux fonctionnent sans IA),
liaison D1 `DB` (déjà utilisée par les commentaires, pour les quotas).
Facultatif : `IA_MAX_HEURE` (40 corrections par visiteur et par heure), `IA_MAX_JOUR` (2000 pour tout le site),
`TURNSTILE_SITEKEY` + `TURNSTILE_SECRET` (anti-robot Cloudflare Turnstile).
Fixer une limite de dépense mensuelle dans la console Anthropic (console.anthropic.com → Limits).

## Parties à plusieurs écrans

`functions/api/salle.js` + `lib/salle.js` : une course partagée entre plusieurs écrans (code à 4 lettres, jusqu'à 8 écrans),
gardée dans la même base D1 `DB` (tables `salles` et `salle_joueurs`, créées automatiquement, effacées au bout de 24 h).
Les écrans interrogent le serveur toutes les 0,8 à 1,5 s ; le départ est fixé à l'heure du serveur pour que le compte à rebours soit le même partout.
Jeux branchés : La course des additions et La course des multiplications (mode « 📱 Plusieurs écrans »), Le tape-taupe (une question à la fois pour toute la salle : colonnes `etape`, `etape_t` et `donnees`, ajoutées automatiquement). Aucun réglage Cloudflare supplémentaire.

## Mes élèves (suivi de la classe)

`functions/admin/eleves.js` + `functions/api/suivi.js` + `lib/suivi.js` : page privée https://toujourscap.com/admin/eleves (mêmes identifiants que la modération).
Chaque élève a un pseudo d'animal ; les vrais prénoms sont écrits sur la page et gardés seulement dans le navigateur de l'enseignant (localStorage `suivi-prenoms`), jamais envoyés.
Les élèves saisissent le code de classe (un mot simple + un chiffre, ex. MOTO 7 ; les anciens codes de 5 lettres marchent encore) dans La tour de contrôle, puis choisissent leur animal : `tour-de-controle.js` envoie alors chaque résultat à `/api/suivi` (file d'attente `tdc-attente` sans réseau).
Tables D1 `suivi_reglages`, `suivi_eleves`, `suivi_vols`, `suivi_revoir` (créées automatiquement ; résultats effacés après 400 jours). Aucun réglage Cloudflare supplémentaire.
Plusieurs appareils : la liste « à revoir » (TDC.rev) d'un élève de la classe part aussi vers `/api/suivi` (`revoir: { jeu, maj, c }`, la version la plus récente gagne,
date locale dans `tdc-revoir-maj`) et revient en ouvrant un jeu ou la tour de contrôle (`?quoi=revoir`). Les prénoms de l'enseignant peuvent suivre sur ses autres appareils :
chiffrés dans son navigateur avec une phrase secrète (PBKDF2 + AES-GCM, phrase gardée dans `suivi-phrase`), le serveur ne garde que le texte chiffré (`suivi_reglages` clé `prenoms`).

## Espace enseignant (une classe par enseignant)

`functions/enseignant.js` + `lib/classe.js` : https://toujourscap.com/enseignant. Chaque enseignant crée un compte (pseudo + mot de passe, sans e-mail :
la table `comptes` de `lib/comptes.js`, la même que pour les comptes rendus IA) et obtient sa classe (table `suivi_classes` : code, prénoms chiffrés).
La page de la classe est la même que « Mes élèves » (`lib/classe.js`). Session : cookie HttpOnly `tc_ens` limité à /enseignant.
L'administrateur garde sa classe (classe 0) sur /admin/eleves, et la retrouve aussi sur /enseignant avec `admin` + `ADMIN_PASSWORD`.
Tables par classe : `suivi_membres`, `suivi_listes`, colonne `classe` de `suivi_vols` (les anciennes `suivi_eleves` et `suivi_revoir` sont recopiées
dans la classe 0 au premier passage, repère `version` = 2 dans `suivi_reglages`). Supprimer le compte efface la classe. Aucun réglage Cloudflare supplémentaire
(Turnstile utilisé à l'inscription s'il est configuré).

## Compte rendu rédigé par IA (bilans)

`functions/api/compte-rendu.js` + `functions/api/compte.js` + `lib/comptes.js` + `assets/compte-rendu-ia.js` : comptes pseudo + mot de passe (sans e-mail).
Limites : 3 comptes rendus par jour et par compte, 3 par jour et par connexion internet (tous pseudos confondus), 3 comptes créés par jour et par connexion
(empreinte chiffrée du jour, sans adresse IP), 12 par jour sur le site pour l'ensemble des comptes ordinaires (hors admin et comptes à limite personnelle). Réglages facultatifs : `CR_MAX_COMPTE`, `CR_MAX_IP`, `CR_MAX_INSCRIPTIONS`, `CR_MAX_JOUR`.
Au-delà : demande écrite depuis la fin d'un bilan (table `ia_demandes`, e-mail facultatif effacé une fois la demande traitée), lue sur
https://toujourscap.com/admin/comptes : « Accorder » fixe une limite personnelle au compte (colonne `comptes.max_jour`), qui n'est alors plus limité par connexion.
