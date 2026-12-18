// Manivelles de visée du touché-coulé (module pur) : on vise une case en tournant deux volants,
// comme les artilleurs pointent un canon, l'un pour la colonne (A–J), l'autre pour la ligne (1–10).
// Un cran = PAS degrés ; un tour complet fait donc 12 crans. Les volants ont une butée à chaque bout.

export const PAS = 30;
// Au-delà de la butée, le volant ne suit le doigt que de ce dépassement, puis revient en place.
export const DEPASSEMENT = 12;
// Trop près de l'axe, l'angle du doigt n'a plus de sens : on ignore le mouvement.
export const ZONE_MORTE = 10;

// Écart d'angle (en degrés) le plus court de a vers b, dans ]-180, 180].
export function ecartAngle(a, b) {
  let d = (b - a) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

// Angle (en degrés, 0 vers le haut, sens des aiguilles d'une montre) du point (x, y) autour du centre.
export function angleDepuisCentre(cx, cy, x, y) {
  return (Math.atan2(x - cx, cy - y) * 180) / Math.PI;
}

export const borner = (v, min, max) => Math.min(max, Math.max(min, v));

// Rotation suivie au doigt : valeur de départ + angle cumulé → valeur atteinte (bornée) et angle du volant.
export function tourner(depart, cumul, max) {
  const valeur = borner(depart + Math.round(cumul / PAS), 0, max);
  const angle = borner(depart * PAS + cumul, -DEPASSEMENT, max * PAS + DEPASSEMENT);
  return { valeur, angle };
}

// Colonne et ligne d'une case, et l'inverse.
export const colonne = (n, taille) => n % taille;
export const ligne = (n, taille) => Math.floor(n / taille);
export const caseDe = (col, lig, taille) => lig * taille + col;
