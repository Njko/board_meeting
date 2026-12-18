# Accessibilité

Objectif : WCAG 2.2 niveau AA, au clavier comme au lecteur d'écran. Mêmes mécanismes que prono-party (`js/app.js`) :

- **Focus** : chaque rendu remplace `<main>` ; l'élément qui avait le focus le retrouve (même `id`, `href`, case de grille `data-grille` + `data-n`, navire `data-id`, ou même `data-action`). `valider` et `revanche` renvoient le focus au début de `<main>`.
- **Annonces** : `annoncer(texte)` (région live `#annonce`) pour le résultat de chaque action ; les éléments `data-annonce` (tour, dernier tir, liaison, vérification) sont lus quand leur texte change.
- **Erreurs** : `signalerErreur(champ, erreur, texte)` ; erreur de placement dans un `data-annonce`.
- **Poste de tir** : chaque manivelle est un curseur (`role="slider"`, « colonne C », « ligne 5 ») réglable aux flèches, Page précédente / suivante (3 crans) et Début / Fin ; ses deux boutons ◀ ▶ / ▲ ▼ font 44 px. Le bouton « Feu » reste focalisable quand il n'est pas armé (`aria-disabled`) et dit pourquoi (attendre son tour, case déjà visée). Le volant suit le doigt sans faire défiler la page (`touch-action: none`) ; un rendu reçu pendant la rotation est différé jusqu'au lâcher.
- **Grilles** : `<table>` avec légende et en-têtes de colonnes (A–J) et de lignes (1–10). Chaque case est un bouton nommé (« E2 : touché », « B5 : porte-avions ») ; une seule case par grille est dans l'ordre de tabulation, les flèches, Début et Fin déplacent le focus. Une case non jouable reste focalisable (`aria-disabled="true"`). Les cases font au moins 24 px (critère 2.5.8).
- **Mouvement** : animations coupées avec `prefers-reduced-motion`.
