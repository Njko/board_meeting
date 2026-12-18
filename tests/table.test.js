import test from "node:test";
import assert from "node:assert/strict";
import { nouvellePartie, accueillir, engager, aQui, tirer, repondre, repondreAvecFlotte, devoiler, revanche, etatPublic, lireEtat, messagesInvite, phaseDe } from "../js/table.js";
import { FLOTTE, casesNavire, engagement, nouveauSel } from "../js/bataille.js";

const J1 = "a".repeat(24);
const J2 = "b".repeat(24);
const FLOTTE_A = FLOTTE.map((m, k) => ({ id: m.id, case: k * 20, sens: "h" }));
const E1 = "1".repeat(64);
const E2 = "2".repeat(64);

function partieEnCombat(regles = {}) {
  const p = nouvellePartie({ code: "ABCDEF", prenom: "Léa", regles });
  accueillir(p, J1, "Max");
  engager(p, "hote", E1);
  engager(p, "invite", E2, () => 0.9); // l'invité commence
  return p;
}

test("un seul invité : le même jeton revient, un autre est refusé", () => {
  const p = nouvellePartie({ code: "ABCDEF", prenom: "Léa" });
  assert.equal(phaseDe(p), "attente");
  assert.ok(accueillir(p, J1, "Max"));
  assert.equal(phaseDe(p), "placement");
  assert.ok(accueillir(p, J1, "Maxime"));
  assert.equal(p.joueurs.invite.prenom, "Maxime");
  assert.equal(accueillir(p, J2, "Zoé"), false);
});

test("le combat commence quand les deux flottes sont engagées", () => {
  const p = nouvellePartie({ code: "ABCDEF", prenom: "Léa" });
  accueillir(p, J1, "Max");
  assert.ok(engager(p, "hote", E1));
  assert.equal(engager(p, "hote", E1), false);
  assert.equal(p.phase, "placement");
  assert.ok(engager(p, "invite", E2, () => 0.1));
  assert.equal(p.phase, "combat");
  assert.equal(aQui(p), "hote");
});

test("chacun son tour, un tir attend sa réponse, pas deux fois la même case", () => {
  const p = partieEnCombat();
  assert.equal(aQui(p), "invite");
  assert.equal(tirer(p, "hote", 5), false);
  assert.ok(tirer(p, "invite", 5));
  assert.equal(tirer(p, "invite", 5, 0), false); // renvoi ignoré
  assert.equal(aQui(p), null);
  assert.equal(repondre(p, "invite", 0, "eau", null), false); // pas sa réponse à donner
  assert.ok(repondreAvecFlotte(p, "hote", 0, FLOTTE_A));
  assert.equal(p.tirs[0].resultat, "eau");
  assert.equal(aQui(p), "hote");
  assert.ok(tirer(p, "hote", 0));
  assert.ok(repondre(p, "invite", 1, "touche", "porte-avions"));
  assert.equal(aQui(p), "invite"); // sans la règle « rejouer »
});

test("règle « rejouer » : un tir réussi donne un nouveau tir", () => {
  const p = partieEnCombat({ rejouer: true });
  tirer(p, "invite", 0);
  repondreAvecFlotte(p, "hote", 0, FLOTTE_A);
  assert.equal(aQui(p), "invite");
  tirer(p, "invite", 9);
  repondreAvecFlotte(p, "hote", 1, FLOTTE_A);
  assert.equal(aQui(p), "hote");
});

test("toute la flotte coulée : fin de manche, point au gagnant, puis revanche", () => {
  const p = partieEnCombat({ rejouer: true });
  const cibles = FLOTTE_A.flatMap(casesNavire);
  cibles.forEach((c, i) => {
    assert.ok(tirer(p, "invite", c));
    assert.ok(repondreAvecFlotte(p, "hote", i, FLOTTE_A));
  });
  assert.equal(p.phase, "fin");
  assert.equal(p.gagnant, "invite");
  assert.deepEqual(p.scores, { hote: 0, invite: 1 });
  assert.ok(devoiler(p, "invite", FLOTTE_A, "c".repeat(32)));
  assert.ok(revanche(p));
  assert.equal(p.manche, 2);
  assert.equal(p.phase, "placement");
  assert.deepEqual(p.tirs, []);
  assert.deepEqual(p.scores, { hote: 0, invite: 1 });
});

test("l'état public ne dévoile la flotte de l'organisateur qu'en fin de manche, et se relit", () => {
  const p = partieEnCombat();
  p.devoile.hote = { flotte: FLOTTE_A, sel: "c".repeat(32) };
  assert.equal(etatPublic(p).devoile.hote, null);
  assert.equal(JSON.stringify(etatPublic(p)).includes("jeton"), false);
  const lu = lireEtat(JSON.parse(JSON.stringify(etatPublic(p))));
  assert.equal(lu.phase, "combat");
  assert.equal(lu.joueurs.invite.prenom, "Max");
  assert.equal(lireEtat({ jeu: "autre" }), null);
  assert.equal(lireEtat({ ...etatPublic(p), tirs: [{ par: "x", case: 1 }] }), null);
});

test("messages de l'invité : engagement, réponse au tir, tir non pris en compte, dévoilement", async () => {
  const sel = nouveauSel();
  const profil = { manche: 1, flotte: FLOTTE_A, sel, empreinte: await engagement(FLOTTE_A, sel), tir: null };
  const p = nouvellePartie({ code: "ABCDEF", prenom: "Léa" });
  accueillir(p, J1, "Max");
  const vu = () => lireEtat(JSON.parse(JSON.stringify(etatPublic(p))));
  assert.deepEqual(messagesInvite(vu(), profil), [["pret", { empreinte: profil.empreinte }]]);
  engager(p, "invite", profil.empreinte);
  engager(p, "hote", E1, () => 0.1);
  assert.deepEqual(messagesInvite(vu(), profil), []);
  tirer(p, "hote", 80);
  assert.deepEqual(messagesInvite(vu(), profil), [["reponse", { i: 0, resultat: "touche", navire: "torpilleur" }]]);
  repondre(p, "invite", 0, "touche", "torpilleur");
  profil.tir = { i: 1, case: 33 };
  assert.deepEqual(messagesInvite(vu(), profil), [["tir", { i: 1, case: 33 }]]);
  // Autre manche que celle du profil : rien.
  assert.deepEqual(messagesInvite({ ...vu(), manche: 2 }, profil), []);
});
