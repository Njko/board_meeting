// Liaison pair-à-pair entre l'organisateur d'une partie et son invité (voir docs/specification.md).
//
// Les deux appareils rejoignent la salle « <code>-table » (chiffrée avec le code de la partie).
//   1. À chaque arrivée d'un pair, l'invité dit « bonjour » (jeton, prénom). L'organisateur l'accepte
//      (et lui envoie l'état, « etat ») ou le refuse (« plein » : la partie a déjà son invité).
//   2. L'organisateur envoie l'état à son invité à chaque changement.
//   3. L'invité envoie « pret » (empreinte de sa flotte), « tir », « reponse » (résultat d'un tir de
//      l'organisateur) et « devoile » (sa flotte, en fin de manche). Il les renvoie tant que l'état
//      reçu ne montre pas qu'ils ont été pris en compte : une coupure ne perd rien (js/table.js,
//      messagesInvite).
//
// `rejoindre(salle)` ouvre une salle (Trystero en vrai, un faux réseau dans les tests) et renvoie un
// objet { makeAction(nom) → { send(données, { target }), onMessage(fn) }, onPeerJoin, onPeerLeave, leave }.

import { jetonValide } from "./partie.js";
import { RELAIS } from "./relais.js";
import { serveursTurn } from "./turn.js";

export const APP_ID = "njko.github.io/board_meeting";
export const MESSAGES_INVITE = ["pret", "tir", "reponse", "devoile"];

/** Ouverture d'une salle avec Trystero (chargé à la demande) ; le code de la partie sert de mot de passe. */
export async function rejoindreTrystero(code) {
  const [{ joinRoom }, turnConfig] = await Promise.all([import("../vendor/trystero.min.js"), serveursTurn()]);
  return (salle) =>
    joinRoom(
      { appId: APP_ID, password: code, identity: "none", relayConfig: { urls: RELAIS, warnOnRelayFailure: false }, turnConfig },
      `${code}-${salle}`
    );
}

// Trystero passe aux écouteurs un objet { peerId, userId, … } ; on n'en garde que l'identifiant.
const idPair = (pair) => (typeof pair === "string" ? pair : pair?.peerId);
const envoyer = (action, donnees, cible) => Promise.resolve(action.send(donnees, cible ? { target: cible } : undefined)).catch(() => {});

/**
 * Organisateur. surBonjour(jeton, prenom) → true si ce téléphone est l'invité de la partie ;
 * surMessage(type, données) → true si l'état a changé ; etat() : état public à envoyer.
 */
export function liaisonHote({ rejoindre, surBonjour, surMessage, etat, surChange = () => {} }) {
  const room = rejoindre("table");
  room.onError?.(() => {});
  const actions = Object.fromEntries(["bonjour", "etat", "plein", ...MESSAGES_INVITE].map((a) => [a, room.makeAction(a)]));
  let invite = null; // identifiant du pair de l'invité
  let ferme = false;
  let dernier = null;

  actions.bonjour.onMessage((data, expediteur) => {
    const pair = idPair(expediteur);
    if (ferme || !jetonValide(data?.jeton)) return;
    if (!surBonjour(data.jeton, data?.prenom)) return void envoyer(actions.plein, {}, pair);
    invite = pair;
    dernier = null;
    diffuser();
    surChange();
  });
  for (const type of MESSAGES_INVITE)
    actions[type].onMessage((data, expediteur) => {
      if (ferme || idPair(expediteur) !== invite) return;
      if (surMessage(type, data ?? {})) diffuser();
      surChange();
    });
  room.onPeerLeave((p) => {
    if (idPair(p) !== invite) return;
    invite = null;
    surChange();
  });

  /** Envoie l'état à l'invité s'il a changé depuis le dernier envoi. */
  function diffuser() {
    if (ferme || !invite) return;
    const e = etat();
    const texte = JSON.stringify(e);
    if (texte === dernier) return;
    dernier = texte;
    envoyer(actions.etat, e, invite);
  }

  return {
    diffuser,
    relie: () => invite !== null,
    fermer() {
      ferme = true;
      room.leave();
    },
  };
}

/**
 * Invité. profil : { jeton, prenom } ; surEtat(état brut) à chaque état reçu ;
 * surStatut("attente" | "relie" | "plein").
 */
export function liaisonInvite({ rejoindre, profil, surEtat, surStatut = () => {} }) {
  const room = rejoindre("table");
  room.onError?.(() => {});
  const actions = Object.fromEntries(["bonjour", "etat", "plein", ...MESSAGES_INVITE].map((a) => [a, room.makeAction(a)]));
  let hote = null;
  let ferme = false;
  surStatut("attente");

  room.onPeerJoin((p) => envoyer(actions.bonjour, { jeton: profil.jeton, prenom: profil.prenom }, idPair(p)));
  room.onPeerLeave((p) => {
    if (idPair(p) !== hote) return;
    hote = null;
    surStatut("attente");
  });
  actions.plein.onMessage(() => !ferme && !hote && surStatut("plein"));
  actions.etat.onMessage((data, expediteur) => {
    if (ferme) return;
    if (hote !== idPair(expediteur)) {
      hote = idPair(expediteur);
      surStatut("relie");
    }
    surEtat(data);
  });

  return {
    /** Envoie un message à l'organisateur (sans effet tant qu'il n'est pas relié). */
    envoyer(type, donnees) {
      if (!ferme && hote && MESSAGES_INVITE.includes(type)) envoyer(actions[type], donnees, hote);
    },
    relie: () => hote !== null,
    fermer() {
      ferme = true;
      room.leave();
    },
  };
}
