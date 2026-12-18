# Consignes pour les agents de code

Board Meeting : collection de jeux de société classiques à jouer en ligne entre amis (premier jeu : touché-coulé, à deux). Site **100 % statique** en français : HTML, CSS et JavaScript (modules ES), sans framework, sans dépendance npm ni étape de build. Publié sur GitHub Pages depuis `main`. Socle repris de prono-party. Spécification : `docs/specification.md`.

## Git

On travaille **directement sur `main`** : pas de branche, pas de pull request.

## Commandes

```bash
npm test    # tests node --test (Node 18+), après toute modification de js/ ou d'index.html
npm start   # serveur local : http://localhost:8000
```

## Structure

| Chemin | Rôle |
| --- | --- |
| `index.html` | Page unique (CSP en balise meta) |
| `js/app.js` | Écrans et routeur (fragment d'URL `#/…`), état dans `localStorage` (préfixe `board:` : `hote:<code>` partie de l'organisateur, `invite:<code>` profil de l'invité, `camp:<rôle>:<code>` flotte secrète et placement en cours) |
| `js/bataille.js` | Règles du touché-coulé : grille, flotte, placement, tirs, empreinte et vérification de fin de manche (module pur) |
| `js/table.js` | Déroulement d'une partie à deux : accueil de l'invité, engagements, tour de jeu, tirs, réponses, fin, revanche ; état public envoyé à l'invité et sa relecture ; messages à (r)envoyer par l'invité (module pur) |
| `js/manivelle.js` | Manivelles de visée : angle du doigt → crans, butées (module pur) |
| `js/son.js` | Bruitages Web Audio synthétisés (cliquet, boum) et bouton son de la barre du haut (`board:son`) |
| `js/partie.js` | Code de partie, prénoms, jetons (module pur) |
| `js/liaison.js` | Liaison pair-à-pair organisateur ↔ invité, salle `<code>-table` : `bonjour`, `etat`, `plein`, `pret`, `tir`, `reponse`, `devoile` |
| `js/relais.js`, `js/turn.js` | Relais Nostr et TURN Metered, repris dans la CSP |
| `vendor/` | Trystero (WebRTC) et qrcode-generator, copiés localement |
| `sw.js` | Service worker : réseau d'abord, cache en secours ; changer `VERSION` déclenche le bandeau « Nouvelle version » |
| `css/style.css` | Styles : design system « classique-moderne » clair, neumorphisme (`docs/design-system.md`), et plateau du touché-coulé |
| `tests/` | Tests `node --test` ; `tests/faux-reseau.js` simule Trystero en mémoire |

### Routes

`#/` accueil (liste des jeux) ; `#/nouvelle/bataille` créer une partie ; `#/hote/<code>` partie de l'organisateur ; `#/rejoindre` saisie du code, `#/rejoindre/<code>` côté invité ; `#/regles` règles.

## Ajouter un jeu

Un jeu = un module pur de règles (comme `js/bataille.js`) et son déroulement (comme `js/table.js` : état de l'organisateur, `etatPublic`, `lireEtat`, messages de l'invité), testés sans navigateur, puis ses écrans dans `js/app.js` et une carte sur l'accueil. L'organisateur fait autorité sur l'ordre de jeu ; une information secrète (main, flotte) reste sur l'appareil de son joueur, avec empreinte et vérification en fin de partie.

## Règles à respecter

- **Nouvelle version** : à chaque commit qui modifie un fichier servi, incrémenter `VERSION` dans `sw.js`. Un nouveau module de `js/` s'ajoute à `ASSETS` (`tests/sw.test.js` le vérifie).
- **Pas d'autre domaine contacté** que les relais de `js/relais.js` et le TURN de `js/turn.js` : ni CDN, ni police web, ni API, ni analytics.
- **Pas de backend** : l'état reste dans `localStorage` et circule en pair-à-pair.
- **CSP stricte** : pas de `<script>` en ligne, pas d'attribut `style="…"`, pas de `on…=""` (`tests/csp.test.js`).
- **Accessibilité** (WCAG 2.2 AA) : `rendre()` garde focus, saisies et annonces d'un rendu à l'autre ; toute action annonce son résultat (`annoncer`, `data-annonce`) ; les grilles sont des tableaux à en-têtes, une case par grille dans l'ordre de tabulation, flèches pour se déplacer. Voir `docs/accessibilite.md`.
- **Données reçues** : toujours nettoyées et validées (`lireEtat`, `lireFlotte`…) avant usage ; texte inséré dans le HTML toujours échappé.
- **Même origine que prono-party** (`njko.github.io`) : garder le préfixe `board:` dans `localStorage` et `board-meeting-` pour les caches.
