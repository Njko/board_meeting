// Déroulement d'une partie de touché-coulé à deux : l'organisateur (« hote ») tient la partie, son
// invité (« invite ») la suit sur son téléphone. Module pur : l'état est un objet JSON, enregistré
// chez l'organisateur, et sa partie publique part vers l'invité (etatPublic → lireEtat).
//
// Chacun garde sa flotte pour lui. Celui qui reçoit un tir donne lui-même le résultat ; l'organisateur
// tient le journal des tirs et l'ordre de jeu. Les empreintes et la vérification de fin de manche
// (js/bataille.js) garantissent que personne n'a menti.

import { RESULTATS, NAVIRES, FLOTTE, CASES_FLOTTE, TAILLE, caseValide, empreinteValide, flotteCoulee, lireRegles, resultatTir, selValide } from "./bataille.js";
import { nettoyerPrenom } from "./partie.js";

export const PHASES = ["attente", "placement", "combat", "fin"];
export const ROLES = ["hote", "invite"];
export const adversaire = (role) => (role === "hote" ? "invite" : "hote");

export function nouvellePartie({ code, prenom, regles }) {
  return {
    code,
    jeu: "bataille",
    regles: lireRegles(regles),
    joueurs: { hote: { prenom: nettoyerPrenom(prenom) }, invite: null },
    manche: 1,
    scores: { hote: 0, invite: 0 },
    ...mancheVide(),
  };
}

const mancheVide = () => ({
  phase: "placement",
  empreintes: { hote: null, invite: null },
  premier: null,
  tirs: [], // { par, case, resultat, navire } ; resultat null : en attente de la réponse
  gagnant: null,
  anomalie: false,
  devoile: { hote: null, invite: null }, // { flotte, sel }
  verif: { hote: null, invite: null }, // vérification de la flotte de ce joueur par l'autre : { ok, raison? }
});

/** Phase affichée : « attente » tant que personne n'a rejoint. */
export const phaseDe = (partie) => (partie.joueurs.invite ? partie.phase : "attente");

/** Un téléphone se présente. Renvoie true s'il est (ou devient) l'invité de la partie. */
export function accueillir(partie, jeton, prenom) {
  const p = nettoyerPrenom(prenom);
  if (!p) return false;
  const inv = partie.joueurs.invite;
  if (inv && inv.jeton !== jeton) return false;
  partie.joueurs.invite = { prenom: p, jeton };
  return true;
}

/** Un joueur a placé sa flotte et s'engage sur elle. Le second engagement lance le combat. */
export function engager(partie, role, empreinte, aleatoire = Math.random) {
  if (phaseDe(partie) !== "placement" || !empreinteValide(empreinte) || partie.empreintes[role]) return false;
  partie.empreintes[role] = empreinte;
  if (partie.empreintes.hote && partie.empreintes.invite) {
    partie.phase = "combat";
    partie.premier = aleatoire() < 0.5 ? "hote" : "invite";
  }
  return true;
}

/** Tir en attente de réponse, ou undefined. */
export const tirEnAttente = (partie) => partie.tirs.find((t) => t.resultat === null);

/** À qui de tirer (null hors combat ou si un tir attend sa réponse). */
export function aQui(partie) {
  if (partie.phase !== "combat" || tirEnAttente(partie)) return null;
  const dernier = partie.tirs.at(-1);
  if (!dernier) return partie.premier;
  if (lireRegles(partie.regles).rejouer && dernier.resultat !== "eau") return dernier.par;
  return adversaire(dernier.par);
}

export const tirsDe = (partie, role) => partie.tirs.filter((t) => t.par === role);

/** Tir de role sur la case c ; i doit être le numéro du tir (renvois ignorés). Renvoie true si accepté. */
export function tirer(partie, role, c, i = partie.tirs.length) {
  if (i !== partie.tirs.length || aQui(partie) !== role || !caseValide(c)) return false;
  if (tirsDe(partie, role).some((t) => t.case === c)) return false;
  partie.tirs.push({ par: role, case: c, resultat: null, navire: null });
  return true;
}

/** Réponse de role (la cible) au tir numéro i. Renvoie true si acceptée. */
export function repondre(partie, role, i, resultat, navire) {
  const t = partie.tirs[i];
  if (partie.phase !== "combat" || !t || t.resultat !== null || t.par !== adversaire(role)) return false;
  if (!RESULTATS.includes(resultat)) return false;
  if (resultat === "eau" ? navire != null : !NAVIRES.has(navire)) return false;
  t.resultat = resultat;
  t.navire = resultat === "eau" ? null : navire;
  const tirs = tirsDe(partie, t.par);
  const touches = tirs.filter((x) => x.resultat !== "eau").length;
  if (flotteCoulee(tirs)) terminer(partie, t.par, false);
  // Réponses impossibles (toute la grille visée sans tout couler, plus de touches que de cases de
  // flotte) : la manche s'arrête, et la vérification dira qui a menti.
  else if (tirs.length >= TAILLE * TAILLE || touches > CASES_FLOTTE) terminer(partie, t.par, true);
  return true;
}

function terminer(partie, gagnant, anomalie) {
  partie.phase = "fin";
  partie.gagnant = gagnant;
  partie.anomalie = anomalie;
  partie.scores[gagnant]++;
}

/** Réponse de l'organisateur à un tir de l'invité, calculée avec sa propre flotte. */
export function repondreAvecFlotte(partie, role, i, flotte) {
  const t = partie.tirs[i];
  if (!t) return false;
  const deja = partie.tirs.slice(0, i).filter((x) => x.par === t.par).map((x) => x.case);
  const { resultat, navire } = resultatTir(flotte, t.case, deja);
  return repondre(partie, role, i, resultat, navire);
}

/** Fin de manche : un joueur dévoile sa flotte (vérifiée ensuite par l'autre). */
export function devoiler(partie, role, flotte, sel) {
  if (partie.phase !== "fin" || partie.devoile[role] || !Array.isArray(flotte) || !selValide(sel)) return false;
  partie.devoile[role] = { flotte, sel };
  return true;
}

/** Nouvelle manche entre les mêmes joueurs. */
export function revanche(partie) {
  if (partie.phase !== "fin") return false;
  Object.assign(partie, mancheVide());
  partie.manche++;
  return true;
}

// --- Ce que voit l'invité ----------------------------------------------------------------------

/** État envoyé à l'invité : rien de secret (la flotte de l'organisateur n'est dévoilée qu'en fin de manche). */
export function etatPublic(partie) {
  return {
    jeu: partie.jeu,
    regles: partie.regles,
    joueurs: { hote: { prenom: partie.joueurs.hote.prenom }, invite: partie.joueurs.invite ? { prenom: partie.joueurs.invite.prenom } : null },
    manche: partie.manche,
    scores: partie.scores,
    phase: phaseDe(partie),
    empreintes: partie.empreintes,
    premier: partie.premier,
    tirs: partie.tirs,
    gagnant: partie.gagnant,
    anomalie: partie.anomalie,
    devoile: { hote: partie.phase === "fin" ? partie.devoile.hote : null, invite: Boolean(partie.devoile.invite) },
    verif: { invite: partie.verif.invite },
  };
}

const entier = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;

/** État reçu de l'organisateur, vérifié et nettoyé ; null s'il n'est pas lisible. */
export function lireEtat(brut) {
  if (!brut || typeof brut !== "object" || brut.jeu !== "bataille" || !PHASES.includes(brut.phase)) return null;
  if (!entier(brut.manche, 1, 9999) || !Array.isArray(brut.tirs) || brut.tirs.length > 2 * TAILLE * TAILLE) return null;
  const prenom = (j) => (j && typeof j === "object" ? nettoyerPrenom(j.prenom) || "?" : null);
  const tirs = [];
  for (const t of brut.tirs) {
    if (!ROLES.includes(t?.par) || !caseValide(t.case)) return null;
    const resultat = RESULTATS.includes(t.resultat) ? t.resultat : null;
    tirs.push({ par: t.par, case: t.case, resultat, navire: resultat && resultat !== "eau" && NAVIRES.has(t.navire) ? t.navire : null });
  }
  const empreinte = (e) => (empreinteValide(e) ? e : null);
  const dh = brut.devoile?.hote;
  return {
    jeu: "bataille",
    regles: lireRegles(brut.regles),
    joueurs: { hote: { prenom: prenom(brut.joueurs?.hote) ?? "?" }, invite: brut.joueurs?.invite ? { prenom: prenom(brut.joueurs.invite) } : null },
    manche: brut.manche,
    scores: { hote: entier(brut.scores?.hote, 0, 9999) ? brut.scores.hote : 0, invite: entier(brut.scores?.invite, 0, 9999) ? brut.scores.invite : 0 },
    phase: brut.phase,
    empreintes: { hote: empreinte(brut.empreintes?.hote), invite: empreinte(brut.empreintes?.invite) },
    premier: ROLES.includes(brut.premier) ? brut.premier : null,
    tirs,
    gagnant: ROLES.includes(brut.gagnant) ? brut.gagnant : null,
    anomalie: brut.anomalie === true,
    devoile: {
      hote: dh && Array.isArray(dh.flotte) && dh.flotte.length === FLOTTE.length && selValide(dh.sel) ? { flotte: dh.flotte, sel: dh.sel } : null,
      invite: brut.devoile?.invite === true,
    },
    verif: { invite: brut.verif?.invite && typeof brut.verif.invite === "object" ? { ok: brut.verif.invite.ok === true, raison: typeof brut.verif.invite.raison === "string" ? brut.verif.invite.raison.slice(0, 200) : undefined } : null },
  };
}

/**
 * Messages que l'invité doit (r)envoyer à l'organisateur d'après l'état reçu et son profil
 * ({ manche, flotte, sel, empreinte, tir }) : tout est idempotent, on peut renvoyer après une coupure.
 */
export function messagesInvite(etat, profil) {
  const msgs = [];
  if (profil.manche !== etat.manche || !profil.empreinte) return msgs;
  if (etat.phase === "placement" && !etat.empreintes.invite) msgs.push(["pret", { empreinte: profil.empreinte }]);
  const i = etat.tirs.findIndex((t) => t.resultat === null);
  if (etat.phase === "combat" && i >= 0 && etat.tirs[i].par === "hote") {
    const t = etat.tirs[i];
    const deja = etat.tirs.slice(0, i).filter((x) => x.par === "hote").map((x) => x.case);
    const { resultat, navire } = resultatTir(profil.flotte, t.case, deja);
    msgs.push(["reponse", { i, resultat, navire }]);
  }
  if (etat.phase === "combat" && profil.tir && profil.tir.i === etat.tirs.length && aQui(etat) === "invite") msgs.push(["tir", profil.tir]);
  if (etat.phase === "fin" && !etat.devoile.invite) msgs.push(["devoile", { flotte: profil.flotte, sel: profil.sel }]);
  return msgs;
}
