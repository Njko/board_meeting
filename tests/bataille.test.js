import test from "node:test";
import assert from "node:assert/strict";
import { casesNavire, obstacle, lireFlotte, flotteAleatoire, resultatTir, nomCase, engagement, verifierFlotte, nouveauSel, FLOTTE, CASES_FLOTTE } from "../js/bataille.js";

// Une flotte en lignes, un navire par ligne paire, collée à gauche.
const FLOTTE_TEST = FLOTTE.map((m, k) => ({ id: m.id, case: k * 20, sens: "h" }));

test("noms de cases : A1 en haut à gauche, J10 en bas à droite", () => {
  assert.equal(nomCase(0), "A1");
  assert.equal(nomCase(9), "J1");
  assert.equal(nomCase(10), "A2");
  assert.equal(nomCase(99), "J10");
});

test("cases d'un navire, et navire qui sort de la grille", () => {
  assert.deepEqual(casesNavire({ id: "torpilleur", case: 0, sens: "h" }), [0, 1]);
  assert.deepEqual(casesNavire({ id: "torpilleur", case: 0, sens: "v" }), [0, 10]);
  assert.equal(casesNavire({ id: "porte-avions", case: 7, sens: "h" }), null);
  assert.equal(casesNavire({ id: "porte-avions", case: 60, sens: "v" }), null);
});

test("obstacles : chevauchement, et contact interdit seulement avec la règle de l'écart", () => {
  const f = [{ id: "torpilleur", case: 0, sens: "h" }];
  assert.equal(obstacle(f, { id: "croiseur", case: 1, sens: "v" }), "chevauche");
  assert.equal(obstacle(f, { id: "croiseur", case: 11, sens: "h" }), null);
  assert.equal(obstacle(f, { id: "croiseur", case: 11, sens: "h" }, { ecart: true }), "touche");
  assert.equal(obstacle(f, { id: "croiseur", case: 22, sens: "h" }, { ecart: true }), null);
  assert.equal(obstacle(f, { id: "inconnu", case: 50, sens: "h" }), "inconnu");
});

test("flotte lue : complète, sans doublon, remise dans l'ordre", () => {
  assert.deepEqual(lireFlotte([...FLOTTE_TEST].reverse()), FLOTTE_TEST);
  assert.equal(lireFlotte(FLOTTE_TEST.slice(1)), null);
  assert.equal(lireFlotte([...FLOTTE_TEST.slice(1), FLOTTE_TEST[1]]), null);
});

test("flotte aléatoire valide, avec ou sans écart", () => {
  for (let k = 0; k < 50; k++) {
    assert.ok(lireFlotte(flotteAleatoire()));
    assert.ok(lireFlotte(flotteAleatoire({ ecart: true }), { ecart: true }));
  }
});

test("résultat d'un tir : eau, touché, coulé", () => {
  assert.deepEqual(resultatTir(FLOTTE_TEST, 9), { resultat: "eau", navire: null });
  assert.deepEqual(resultatTir(FLOTTE_TEST, 80), { resultat: "touche", navire: "torpilleur" });
  assert.deepEqual(resultatTir(FLOTTE_TEST, 81, [80]), { resultat: "coule", navire: "torpilleur" });
});

test("engagement et vérification d'une flotte dévoilée", async () => {
  const sel = nouveauSel();
  const empreinte = await engagement(FLOTTE_TEST, sel);
  assert.match(empreinte, /^[0-9a-f]{64}$/);
  const tirsRecus = [
    { case: 80, resultat: "touche", navire: "torpilleur" },
    { case: 5, resultat: "eau", navire: null },
    { case: 81, resultat: "coule", navire: "torpilleur" },
  ];
  assert.deepEqual(await verifierFlotte({ flotte: FLOTTE_TEST, sel, empreinte, tirsRecus }), { ok: true });
  // Navire déplacé après coup : l'empreinte ne correspond plus.
  const deplacee = FLOTTE_TEST.map((n) => (n.id === "torpilleur" ? { ...n, case: 82 } : n));
  assert.equal((await verifierFlotte({ flotte: deplacee, sel, empreinte, tirsRecus })).ok, false);
  // Mensonge sur un résultat.
  const menti = [{ case: 80, resultat: "eau", navire: null }];
  const v = await verifierFlotte({ flotte: FLOTTE_TEST, sel, empreinte, tirsRecus: menti });
  assert.equal(v.ok, false);
  assert.match(v.raison, /A9/);
});

test("17 cases de flotte", () => assert.equal(CASES_FLOTTE, 17));
