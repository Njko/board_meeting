// Code de partie, prénoms et jetons. Module pur, sans accès au navigateur (sauf crypto).

// Sans 0/O, 1/I/L : un code se dicte et se tape sans ambiguïté.
export const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const LONGUEUR_CODE = 6;
export const PRENOM_MAX = 20;

/** Nouveau code de partie, tiré au hasard (crypto.getRandomValues). */
export function nouveauCode(aleatoire = (tableau) => crypto.getRandomValues(tableau)) {
  const octets = aleatoire(new Uint8Array(LONGUEUR_CODE));
  return Array.from(octets, (o) => ALPHABET[o % ALPHABET.length]).join("");
}

/** Code tapé par un joueur, remis en forme ; null s'il n'est pas valide. */
export function lireCode(saisie) {
  const code = String(saisie ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== LONGUEUR_CODE) return null;
  return [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}

/** Prénom nettoyé (espaces, caractères de balisage, longueur) ; chaîne vide s'il n'en reste rien. */
export function nettoyerPrenom(saisie) {
  return String(saisie ?? "")
    .replace(/[<>\n\r\t|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, PRENOM_MAX);
}

/** Jeton aléatoire d'un téléphone : il retrouve sa place après une coupure. */
export function nouveauJeton(aleatoire = (tableau) => crypto.getRandomValues(tableau)) {
  return Array.from(aleatoire(new Uint8Array(12)), (o) => o.toString(16).padStart(2, "0")).join("");
}
export const jetonValide = (jeton) => typeof jeton === "string" && /^[0-9a-f]{24}$/.test(jeton);
