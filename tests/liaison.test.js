import test from "node:test";
import assert from "node:assert/strict";
import { fauxReseau } from "./faux-reseau.js";
import { liaisonHote, liaisonInvite } from "../js/liaison.js";
import { nouvellePartie, accueillir, engager, tirer, repondre, repondreAvecFlotte, devoiler, etatPublic, lireEtat, messagesInvite, aQui } from "../js/table.js";
import { FLOTTE, engagement, nouveauSel, flotteAleatoire, casesNavire } from "../js/bataille.js";

const attendre = () => new Promise((r) => setTimeout(r, 5));
const J1 = "a".repeat(24);

function hote(client, partie) {
  return liaisonHote({
    rejoindre: client(),
    surBonjour: (jeton, prenom) => accueillir(partie, jeton, prenom),
    surMessage: (type, d) => {
      if (type === "pret") return engager(partie, "invite", d.empreinte, () => 0.9);
      if (type === "tir") return tirer(partie, "invite", d.case, d.i) && repondreAvecFlotte(partie, "hote", d.i, partie.maFlotte);
      if (type === "reponse") return repondre(partie, "invite", d.i, d.resultat, d.navire);
      if (type === "devoile") return devoiler(partie, "invite", d.flotte, d.sel);
      return false;
    },
    etat: () => etatPublic(partie),
  });
}

test("une manche complète à travers la liaison, puis l'invité revient après une coupure", async () => {
  const client = fauxReseau();
  const partie = nouvellePartie({ code: "ABCDEF", prenom: "Léa", regles: { rejouer: true } });
  partie.maFlotte = flotteAleatoire();
  const h = hote(client, partie);
  const sel = nouveauSel();
  const flotte = FLOTTE.map((m, k) => ({ id: m.id, case: k * 20, sens: "h" }));
  const profil = { jeton: J1, prenom: "Max", manche: 1, flotte, sel, empreinte: await engagement(flotte, sel), tir: null };
  let etat = null;
  const statuts = [];
  let inv;
  const brancher = () =>
    liaisonInvite({
      rejoindre: client(),
      profil,
      surStatut: (s) => statuts.push(s),
      surEtat: (brut) => {
        etat = lireEtat(brut);
        for (const [type, d] of messagesInvite(etat, profil)) inv.envoyer(type, d);
      },
    });
  inv = brancher();
  await attendre();
  assert.ok(h.relie());
  assert.equal(etat.joueurs.invite.prenom, "Max");
  assert.ok(partie.empreintes.invite);
  engager(partie, "hote", await engagement(partie.maFlotte, nouveauSel()), () => 0.9);
  h.diffuser();
  await attendre();
  assert.equal(etat.phase, "combat");
  assert.equal(aQui(etat), "invite");
  // L'invité tire sur toute la flotte de l'organisateur (règle « rejouer »).
  for (const c of partie.maFlotte.flatMap(casesNavire)) {
    profil.tir = { i: etat.tirs.length, case: c };
    inv.envoyer("tir", profil.tir);
    await attendre();
  }
  assert.equal(partie.phase, "fin");
  assert.equal(partie.gagnant, "invite");
  assert.ok(partie.devoile.invite, "l'invité dévoile sa flotte en fin de manche");
  // Coupure puis retour : même jeton, même place.
  inv.fermer();
  await attendre();
  assert.equal(h.relie(), false);
  inv = brancher();
  await attendre();
  assert.ok(h.relie());
  assert.equal(etat.phase, "fin");
});

test("un troisième téléphone est refusé", async () => {
  const client = fauxReseau();
  const partie = nouvellePartie({ code: "ABCDEF", prenom: "Léa" });
  hote(client, partie);
  liaisonInvite({ rejoindre: client(), profil: { jeton: J1, prenom: "Max" }, surEtat: () => {} });
  await attendre();
  const statuts = [];
  liaisonInvite({ rejoindre: client(), profil: { jeton: "c".repeat(24), prenom: "Zoé" }, surEtat: () => {}, surStatut: (s) => statuts.push(s) });
  await attendre();
  assert.ok(statuts.includes("plein"));
  assert.equal(partie.joueurs.invite.prenom, "Max");
});
