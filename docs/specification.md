# Spécification : touché-coulé (version 1)

## Parcours

- **Organiser** (`#/nouvelle/bataille`) : prénom, variantes (navires espacés ; rejouer après un tir réussi). Crée un code de 6 caractères et ouvre `#/hote/<code>` : code, QR code, bouton « Envoyer le lien » (partage natif ou copie).
- **Rejoindre** (`#/rejoindre/<code>`) : prénom, puis la table de jeu. Un troisième appareil reçoit « Partie complète ».
- **Placement** : choisir un navire, le sens (horizontal, vertical), toucher la case de proue ; toucher un navire placé pour le déplacer ; « Au hasard » ; « Tout effacer » ; « Valider ma flotte » quand les 5 navires sont placés. Une flotte validée ne bouge plus.
- **Combat** : premier tireur tiré au sort par l'organisateur. Grille « Mes tirs » et grille « Ma flotte » (tirs reçus). On vise au **poste de tir**, sous la grille « Mes tirs » : deux manivelles (colonne A–J, ligne 1–10) qu'on tourne au doigt ou cran par cran avec leurs boutons, puis un gros bouton rouge « Feu » qui n'est armé qu'à son tour et sur une case pas encore visée. Toucher une case de la grille ne fait que viser (pas de tir par erreur d'un gros doigt). On peut pointer pendant le tour de l'adversaire ; la visée est gardée dans le camp (`camp.visee`). Bruitages : cliquet à chaque cran, « boum » au tir ; bouton son à gauche de « Règles » dans la barre du haut (choix gardé dans `board:son`). Le dernier tir se voit sur les grilles (contour or) ; le détail des coups est dans l'« Historique des tirs », replié en bas de l'écran. Le titre reste « Bataille » : c'est le poste de tir qui signale votre tour (voyant vert, bouton Feu armé, plateau cerclé d'or) avec un carillon et une vibration, pour que rien ne se décale à l'écran.
- **Fin de manche** : victoire ou défaite, score des manches, vérification de la flotte adverse, navires adverses non trouvés révélés. L'organisateur lance la revanche.

## Règles

Grille 10 × 10 (A1 à J10). Flotte : porte-avions (5), croiseur (4), contre-torpilleur (3), sous-marin (3), torpilleur (2). Navires horizontaux ou verticaux, sans chevauchement ; avec « navires espacés », sans contact même en diagonale. Un tir par tour ; avec « rejouer », un tir touché ou coulé donne un nouveau tir. Une manche s'arrête quand une flotte est coulée, ou si les réponses deviennent impossibles (100 tirs sans tout couler, plus de 17 touches).

## Confiance

- L'organisateur tient la partie (journal des tirs, ordre de jeu, score) ; l'invité suit son état.
- Chaque flotte reste sur l'appareil de son joueur, qui répond aux tirs adverses.
- Empreinte SHA-256 de (flotte, sel de 128 bits) envoyée avant le premier tir ; flotte et sel dévoilés en fin de manche ; chacun vérifie l'empreinte et chaque réponse de l'autre. L'invité retient l'empreinte de l'organisateur dès qu'il la reçoit.

## Liaison

Une salle Trystero `<code>-table`, chiffrée avec le code. Messages : invité → organisateur `bonjour {jeton, prenom}`, `pret {empreinte}`, `tir {i, case}`, `reponse {i, resultat, navire}`, `devoile {flotte, sel}` ; organisateur → invité `etat`, `plein`. L'invité renvoie ce que l'état reçu ne montre pas encore (`messagesInvite`) : une coupure ou un rechargement ne perd rien. Le jeton de l'invité lui rend sa place.
