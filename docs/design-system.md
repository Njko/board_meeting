# Design system de Board Meeting : « classique-moderne »

Inspiration : *51 Worldwide Games* (Clubhouse Games, Nintendo), qui mêle l'univers des jeux de société traditionnels (tapis de feutre, bois, plateaux, pions) à une interface moderne, claire et arrondie. On y ajoute une touche de **neumorphisme** : les surfaces sont sculptées dans la même matière que le fond, en relief doux ou en creux.

Principes :

- **une table de jeu claire et chaleureuse** : fond papier crème, thème clair uniquement (`color-scheme: light`) ;
- **le neumorphisme pour la matière, pas pour l'information** : reliefs et creux donnent la forme des cartes, boutons et champs ; tout ce qui doit se lire (texte, contour d'un champ, état d'une case) garde un vrai contraste (voir Accessibilité) ;
- **des objets de jeu en couleurs franches** sur ce fond neutre : feutre vert et bois pour l'accroche, plateau bleu nuit pour la bataille navale, pions orange et rouges, or pour la sélection ;
- **une seule couleur d'action** : le vermillon, réservé au bouton principal (un par écran) ;
- **tout est arrondi**, comme des jetons : polices arrondies du système, pilules, coins larges.

Tout est dans `css/style.css`, sans police web (la CSP l'interdit) : `ui-rounded` (SF Pro Rounded sur les appareils Apple), sinon Nunito, Quicksand ou Arial Rounded s'ils sont installés, sinon la police du système.

## Jetons

| Jeton | Valeur | Usage |
| --- | --- | --- |
| `--fond`, `--fond-clair` | `#e9e3d8`, `#f1ece3` | Fond de page et surfaces en relief (dégradé de lumière vers le haut à gauche) |
| `--creux` | `#e1dace` | Champs, plaques enfoncées, pastilles, option cochée |
| `--bord`, `--bord-champ` | `#d3cab9`, `#7d7162` | Filets décoratifs ; contour des champs et commandes (3,4:1 sur `--creux`) |
| `--relief`, `--relief-s` | ombres doubles | Relief : ombre chaude en bas à droite, lumière blanche en haut à gauche (cartes ; boutons) |
| `--enfonce`, `--enfonce-s` | ombres internes | Creux : champs, bouton pressé, navire choisi, option cochée |
| `--texte`, `--doux`, `--tres-doux` | `#2a2520`, `#5c5348`, `#625849` | Texte principal (11,9:1), secondaire et discret (5:1 au moins sur `--creux`) |
| `--accent` / `--sur-accent` | `#c23b22` / `#fff` | Vermillon : bouton principal (5,3:1), numéros des étapes |
| `--accent-fort` | `#a8301b` | Vermillon en texte : surtitres, « À vous de tirer », code de partie (5,3:1) |
| `--bleu` | `#1d5fa8` | Liens, anneau de focus |
| `--feutre`, `--bois`, `--bois-clair` | `#1f5e3c`, `#9a6634`, `#c58b52` | Tapis de l'accroche, son cadre, billet du code de partie |
| `--or`, `--or-texte` | `#e8b23a`, `#8a5a00` | Navire choisi, dernier tir, tir en cours ; or lisible sur le fond |
| `--succes`, `--danger` | `#256b45`, `#a8261c` | Relié, vérifié ; erreurs |
| `--rayon-s`, `--rayon`, `--rayon-l`, `--pilule` | 12, 18, 26 px, 999 px | Champs ; plaques, plateau ; cartes ; boutons et pastilles |

Plateau du touché-coulé (`.mer`) : `--plateau` `#0f2d50`, `--mer` `#1a4673`, `--mer-bord` `#3f6fa3` ; case jouable contour `#8fb4e6` (4,5:1 sur la case).

## Composants

| Classe | Rôle |
| --- | --- |
| `.surtitre` | Petite ligne en capitales, vermillon, au-dessus d'un titre, comme l'étiquette d'une boîte de jeu |
| `.entete`, `.statuts` | En-tête d'écran : surtitre, titre, pastilles |
| `.pastille` (+ `-ok`, `-ko`, `-coupe`) | État de la liaison, pastille enfoncée avec un point de couleur ; placée dans la barre du haut (`.statut-barre`) pour rester visible ; `-coupe` : adversaire déconnecté, point rouge qui pulse. Sous 40rem, le nom du site s'efface derrière le logo |
| `.btn` | Touche en relief qui s'enfonce quand on appuie |
| `.btn-principal`, `.btn-danger`, `.btn-grand` | Vermillon (un seul par écran) ; rouge pour l'irréversible ; plus haut |
| `.actions.collant` | Rangée d'action collée en bas de l'écran |
| `.carte`, `details.carte` | Plaque en relief ; version repliable avec un chevron dans un bouton rond |
| `.billet`, `.code-partie`, `.qr` | Code de partie : ticket crème bordé de pointillés bois ; QR dans un puits |
| `label.option` | Variante à cocher : plaque en relief, enfoncée et bordée de vermillon une fois cochée |
| `.statut-envoi` | Plaque enfoncée : l'adversaire place sa flotte (point or qui pulse) ou est prêt (✓) |
| `.podium`, `.vainqueur`, `.trophee` | Fin de manche : halo doré, trophée dans un médaillon en relief |
| `.accroche` | Accueil : tapis de feutre vert cerclé de bois |
| `.jeux`, `.jeu`, `.jeu-icone`, `.jeu-bientot` | Accueil : chaque jeu est une boîte avec son illustration (`icons/jeu-*.svg`, 72 × 72) ; à venir : plaque enfoncée |
| `.etapes` | Étapes numérotées : chaque numéro est un pion vermillon |

## Touché-coulé

| Classe | Rôle |
| --- | --- |
| `.mer`, `.grilles` | Conteneur des plateaux ; au-delà de 62rem (`main.large`), deux plateaux côte à côte |
| `.grille` | Plateau bleu nuit en relief, 10 × 10, en-têtes A–J et 1–10 en clair ; la légende « Mes tirs sur … » du plateau de tir est masquée à l’écran (lue aux lecteurs d’écran) |
| `.case` | Case creusée ; `navire` (pièce acier en relief), `choisi` (or), `eau` (•), `touche` (pion orange ✕), `coule` (pion rouge ✕), `attente` (or qui pulse), `revele` (anneau clair), `dernier` (contour or) ; jouable : `aria-disabled="false"`, contour clair, or au survol |
| `.navires` | Navires à placer (touches à bascule, enfoncées quand choisies) ou état des flottes (barré : coulé) |
| `.outils` | Sens, hasard, effacer |
| `.historique`, `.coups` | Historique des tirs, carte repliée en bas de l'écran : n°, tireur, case, résultat en pastille (orange touché, rouge coulé), le plus récent en haut. Le dernier tir n'est plus écrit sur l'écran de jeu (lu seulement aux lecteurs d'écran) |
| `.voyant`, `.a-moi` | C'est à vous : voyant vert allumé au-dessus du bouton Feu et plateau « Mes tirs » cerclé d'or (ombres seulement, aucun décalage) ; carillon et vibration au changement de tour. Pas de libellé « À vous de tirer » à l'écran (lu seulement aux lecteurs d'écran) |
| `.score` | Tableau d'affichage enfoncé |
| `.bouton-son` | Barre du haut, à gauche de « Règles » : haut-parleur rond en relief ; enfoncé et barré de vermillon quand le son est coupé |
| `.poste` | Poste de tir : affût en bois sous la grille « Mes tirs » |
| `.manivelle`, `.volant` | Volant de pointage (jante acier, poignée or) dans un puits ; tourne de 30° par cran (`--angle`) |
| `.tambour`, `.tambour-bande` | Compteur crème : une bande de valeurs qui défile (0,22 s, léger rebond) ; la valeur visée grossit au centre, ses voisines restent visibles en petit |
| `.cran` | Boutons ◀ ▶ / ▲ ▼ d'un cran |
| `.feu-socle`, `.feu`, `.feu-arme` | Bouton de feu sur un socle à bandes jaunes et noires : gris au repos, dôme vermillon qui luit quand il est armé |
| `.case.visee`, `.axe` | Réticule or sur la case visée ; sa ligne et sa colonne éclaircies, en-têtes en or |
| `.legende` | Légende des cases |

## Ajouter un jeu

Un nouveau jeu apporte son plateau comme un objet coloré posé sur la table claire (comme `.mer` pour la bataille navale), son illustration `icons/jeu-<nom>.svg` (tuile arrondie 72 × 72, couleurs du plateau) et réutilise tout le reste : cartes, boutons, pastilles, étapes.

## Accessibilité

- Le neumorphisme seul ne suffit jamais à repérer une commande : champs, options et navires à placer gardent un contour `--bord-champ` à 3:1 ; les boutons sont repérés par leur texte en gras ; l'état « choisi » ou « coché » ajoute une couleur (vermillon) en plus du creux.
- Contrastes AA : tout texte atteint 4,5:1 sur la surface où il est posé (`--doux` et `--tres-doux` y compris sur `--creux`) ; texte foncé sur l'or, l'orange et le rouge des pions ; texte crème sur le feutre.
- Focus visible partout (anneau bleu ; sur le plateau, contour blanc et halo bleu), sauf sur `<main>` qui reçoit le focus à chaque changement d'écran.
- Cibles tactiles d'au moins 44 px (24 px pour les cases du plateau) ; animations coupées avec `prefers-reduced-motion`.
