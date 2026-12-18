# Board Meeting

Collection de jeux de société classiques à jouer en ligne entre amis, chacun sur son téléphone, sans compte ni installation. Premier jeu : le **touché-coulé** (bataille navale).

Site statique (GitHub Pages), liaison pair-à-pair entre les joueurs. Socle technique repris de [prono-party](https://github.com/Njko/prono-party).

## Comment ça marche

1. **L'organisateur** choisit un jeu, donne son prénom et les variantes (navires espacés, rejouer après un tir réussi). La partie reçoit un **code** ; un QR code et un lien permettent de la rejoindre.
2. **L'adversaire** ouvre le lien (ou tape le code) et donne son prénom.
3. Chacun **place sa flotte en secret** (à la main ou au hasard), puis la valide.
4. Le premier tireur est tiré au sort ; on **tire chacun son tour** jusqu'à ce qu'une flotte soit entièrement coulée.
5. **Revanche** à volonté : le score des manches s'affiche en haut.

Il n'y a **aucun serveur à nous** : la partie vit dans le navigateur de l'organisateur (`localStorage`), qui tient le journal des tirs, et le téléphone de l'invité lui parle directement.

### Pas de triche

Chaque flotte reste sur le téléphone de son joueur, qui répond lui-même aux tirs adverses. Avant le premier tir, chacun envoie l'**empreinte SHA-256** de sa flotte (avec un sel aléatoire) ; en fin de manche, les flottes sont dévoilées et chaque téléphone vérifie celle de l'adversaire : même empreinte, et toutes les réponses (« à l'eau », « touché », « coulé ») justes. Voir `js/bataille.js` (`engagement`, `verifierFlotte`).

### La liaison entre les téléphones

Comme pour prono-party : WebRTC avec [Trystero](https://github.com/dmotz/trystero) (copié dans `vendor/`), mise en relation par des relais publics **Nostr** (`js/relais.js`), relais **TURN** Metered pour les réseaux mobiles (`js/turn.js`). Le compte Metered et sa clé sont **partagés avec prono-party** (même quota de 500 Mo par mois) ; pour s'en passer, vider `METERED` dans `js/turn.js` et retirer son adresse de la CSP d'`index.html`.

## Publier

GitHub Pages, depuis la branche `main`, dossier racine (Settings → Pages → Deploy from a branch). Le site est alors servi sur `https://njko.github.io/board_meeting/`. Même origine que prono-party : clés `localStorage` préfixées `board:` et caches du service worker préfixés `board-meeting-`.

## Développer

```bash
npm start   # http://localhost:8000
npm test
```

Consignes de code : [AGENTS.md](AGENTS.md). Spécification : [docs/specification.md](docs/specification.md).
