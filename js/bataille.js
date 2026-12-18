// Touché-coulé (bataille navale) : grille, flotte, tirs et vérification de fin de partie.
// Module pur, sans accès au navigateur (sauf crypto, présent aussi dans Node 18+).
//
// Une case est un numéro de 0 à 99 : ligne × 10 + colonne. Elle se lit « A1 » (colonne A, ligne 1)
// jusqu'à « J10 ». Un navire placé est { id, case, sens } : sa case de départ (en haut ou à gauche) et
// son sens, « h » (horizontal) ou « v » (vertical).

export const TAILLE = 10;
export const LETTRES = "ABCDEFGHIJ";

export const FLOTTE = [
  { id: "porte-avions", nom: "Porte-avions", taille: 5 },
  { id: "croiseur", nom: "Croiseur", taille: 4 },
  { id: "contre-torpilleur", nom: "Contre-torpilleur", taille: 3 },
  { id: "sous-marin", nom: "Sous-marin", taille: 3 },
  { id: "torpilleur", nom: "Torpilleur", taille: 2 },
];
export const NAVIRES = new Map(FLOTTE.map((n) => [n.id, n]));
/** Nombre de cases occupées par toute la flotte (17). */
export const CASES_FLOTTE = FLOTTE.reduce((s, n) => s + n.taille, 0);

/**
 * Règles choisies par l'organisateur :
 * - ecart : les navires ne peuvent pas se toucher, même en diagonale ;
 * - rejouer : un tir qui touche ou coule donne droit à un nouveau tir.
 */
export const REGLES_DEFAUT = { ecart: false, rejouer: false };
export const lireRegles = (r) => ({ ecart: r?.ecart === true, rejouer: r?.rejouer === true });

export const caseValide = (c) => Number.isInteger(c) && c >= 0 && c < TAILLE * TAILLE;
export const ligneDe = (c) => Math.floor(c / TAILLE);
export const colonneDe = (c) => c % TAILLE;
/** « A1 » … « J10 ». */
export const nomCase = (c) => `${LETTRES[colonneDe(c)]}${ligneDe(c) + 1}`;

/** Cases occupées par un navire placé, ou null s'il sort de la grille. */
export function casesNavire({ id, case: depart, sens }) {
  const modele = NAVIRES.get(id);
  if (!modele || !caseValide(depart) || (sens !== "h" && sens !== "v")) return null;
  const l = ligneDe(depart);
  const col = colonneDe(depart);
  if (sens === "h" ? col + modele.taille > TAILLE : l + modele.taille > TAILLE) return null;
  return Array.from({ length: modele.taille }, (_, i) => (sens === "h" ? depart + i : depart + i * TAILLE));
}

/** Cases voisines (8 directions) d'une case. */
function voisines(c) {
  const l = ligneDe(c);
  const col = colonneDe(c);
  const res = [];
  for (let dl = -1; dl <= 1; dl++)
    for (let dc = -1; dc <= 1; dc++) {
      const nl = l + dl;
      const nc = col + dc;
      if ((dl || dc) && nl >= 0 && nl < TAILLE && nc >= 0 && nc < TAILLE) res.push(nl * TAILLE + nc);
    }
  return res;
}

/**
 * Peut-on ajouter ce navire à une flotte (incomplète) ? Renvoie null si oui, sinon la raison :
 * « inconnu », « dehors », « chevauche », « touche ». Le navire de même id déjà placé est ignoré
 * (il sera remplacé).
 */
export function obstacle(flotte, navire, regles = REGLES_DEFAUT) {
  if (!NAVIRES.has(navire?.id)) return "inconnu";
  const autres = flotte.filter((n) => n.id !== navire.id);
  const cases = casesNavire(navire);
  if (!cases) return "dehors";
  const prises = new Set(autres.flatMap((n) => casesNavire(n) ?? []));
  if (cases.some((c) => prises.has(c))) return "chevauche";
  if (lireRegles(regles).ecart && cases.some((c) => voisines(c).some((v) => prises.has(v)))) return "touche";
  return null;
}

/** Flotte reçue ou relue, nettoyée ; null si elle n'est pas complète et valide. */
export function lireFlotte(brut, regles = REGLES_DEFAUT) {
  if (!Array.isArray(brut) || brut.length !== FLOTTE.length) return null;
  const flotte = [];
  for (const n of brut) {
    const navire = { id: String(n?.id), case: Number(n?.case), sens: n?.sens === "v" ? "v" : n?.sens === "h" ? "h" : null };
    if (flotte.some((x) => x.id === navire.id) || obstacle(flotte, navire, regles)) return null;
    flotte.push(navire);
  }
  // Même ordre que FLOTTE : deux flottes identiques donnent le même engagement.
  return FLOTTE.map((m) => flotte.find((n) => n.id === m.id));
}

/** Flotte complète tirée au hasard (aleatoire() renvoie un nombre dans [0, 1[). */
export function flotteAleatoire(regles = REGLES_DEFAUT, aleatoire = Math.random) {
  for (let essai = 0; essai < 200; essai++) {
    const flotte = [];
    for (const m of FLOTTE) {
      let place = null;
      for (let t = 0; t < 200 && !place; t++) {
        const n = { id: m.id, case: Math.floor(aleatoire() * TAILLE * TAILLE), sens: aleatoire() < 0.5 ? "h" : "v" };
        if (!obstacle(flotte, n, regles)) place = n;
      }
      if (!place) break;
      flotte.push(place);
    }
    if (flotte.length === FLOTTE.length) return flotte;
  }
  throw new Error("placement impossible");
}

/** Navire de la flotte qui occupe la case, ou undefined. */
export const navireEn = (flotte, c) => flotte.find((n) => (casesNavire(n) ?? []).includes(c));

/**
 * Résultat d'un tir sur la case c, sachant les cases déjà visées : « eau », « touche » ou « coule »,
 * avec l'identifiant du navire touché.
 */
export function resultatTir(flotte, c, dejaVisees = []) {
  const navire = navireEn(flotte, c);
  if (!navire) return { resultat: "eau", navire: null };
  const visees = new Set([...dejaVisees, c]);
  const coule = casesNavire(navire).every((x) => visees.has(x));
  return { resultat: coule ? "coule" : "touche", navire: navire.id };
}

export const RESULTATS = ["eau", "touche", "coule"];

/**
 * Tirs d'un camp : liste ordonnée de { case, resultat, navire }. Le camp a gagné quand toute la flotte
 * adverse est coulée.
 */
export const flotteCoulee = (tirs) => new Set(tirs.filter((t) => t.resultat === "coule").map((t) => t.navire)).size === FLOTTE.length;

// --- Engagement : chaque joueur garde sa flotte secrète, mais s'engage sur elle -------------------
// Avant le premier tir, chacun envoie l'empreinte SHA-256 de sa flotte et d'un sel aléatoire. À la fin
// de la manche, chacun dévoile flotte et sel : l'adversaire vérifie l'empreinte et que chaque réponse
// donnée pendant la partie (« eau », « touché », « coulé ») était juste. Personne ne peut tricher en
// déplaçant un navire ou en mentant sur un résultat sans que cela se voie à la fin.

export function nouveauSel(aleatoire = (tableau) => crypto.getRandomValues(tableau)) {
  return Array.from(aleatoire(new Uint8Array(16)), (o) => o.toString(16).padStart(2, "0")).join("");
}
export const selValide = (s) => typeof s === "string" && /^[0-9a-f]{32}$/.test(s);
export const empreinteValide = (e) => typeof e === "string" && /^[0-9a-f]{64}$/.test(e);

/** Empreinte (hexadécimal) de la flotte et du sel. */
export async function engagement(flotte, sel) {
  const texte = JSON.stringify({ flotte: flotte.map(({ id, case: c, sens }) => [id, c, sens]), sel });
  const octets = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
  return Array.from(new Uint8Array(octets), (o) => o.toString(16).padStart(2, "0")).join("");
}

/**
 * Vérifie une flotte dévoilée : empreinte, validité, et réponses données aux tirs adverses.
 * Renvoie { ok: true } ou { ok: false, raison } (texte lisible).
 */
export async function verifierFlotte({ flotte: brute, sel, empreinte, tirsRecus, regles }) {
  const flotte = lireFlotte(brute, regles);
  if (!flotte || !selValide(sel)) return { ok: false, raison: "Flotte dévoilée invalide." };
  if ((await engagement(flotte, sel)) !== empreinte) return { ok: false, raison: "La flotte dévoilée n'est pas celle du début de la manche." };
  const visees = [];
  for (const t of tirsRecus) {
    if (t.resultat === null) continue;
    const attendu = resultatTir(flotte, t.case, visees);
    visees.push(t.case);
    if (attendu.resultat !== t.resultat || (attendu.navire ?? null) !== (t.navire ?? null))
      return { ok: false, raison: `Réponse fausse en ${nomCase(t.case)} : « ${libelle(t.resultat)} » au lieu de « ${libelle(attendu.resultat)} ».` };
  }
  return { ok: true };
}

export const libelle = (resultat) => ({ eau: "à l'eau", touche: "touché", coule: "coulé" })[resultat] ?? "?";
