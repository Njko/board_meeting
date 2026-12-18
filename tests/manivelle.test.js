import test from "node:test";
import assert from "node:assert/strict";
import { PAS, DEPASSEMENT, ecartAngle, angleDepuisCentre, tourner, colonne, ligne, caseDe } from "../js/manivelle.js";

test("ecartAngle : le plus court chemin, à travers le haut du cadran", () => {
  assert.equal(ecartAngle(10, 40), 30);
  assert.equal(ecartAngle(170, -170), 20);
  assert.equal(ecartAngle(-170, 170), -20);
  assert.equal(ecartAngle(0, 180), 180);
});

test("angleDepuisCentre : 0 en haut, 90 à droite (sens des aiguilles d'une montre)", () => {
  assert.equal(Math.round(angleDepuisCentre(50, 50, 50, 0)), 0);
  assert.equal(Math.round(angleDepuisCentre(50, 50, 100, 50)), 90);
  assert.equal(Math.round(angleDepuisCentre(50, 50, 0, 50)), -90);
});

test("tourner : un cran par PAS degrés, arrondi au plus proche", () => {
  assert.deepEqual(tourner(2, PAS * 3, 9), { valeur: 5, angle: 5 * PAS });
  assert.equal(tourner(2, PAS * 0.4, 9).valeur, 2);
  assert.equal(tourner(2, PAS * 0.6, 9).valeur, 3);
  assert.equal(tourner(4, -PAS * 2, 9).valeur, 2);
});

test("tourner : butées aux deux bouts, le volant ne dépasse que de DEPASSEMENT", () => {
  assert.deepEqual(tourner(8, PAS * 5, 9), { valeur: 9, angle: 9 * PAS + DEPASSEMENT });
  assert.deepEqual(tourner(1, -PAS * 4, 9), { valeur: 0, angle: -DEPASSEMENT });
});

test("colonne, ligne et case", () => {
  assert.equal(colonne(47, 10), 7);
  assert.equal(ligne(47, 10), 4);
  assert.equal(caseDe(7, 4, 10), 47);
});
