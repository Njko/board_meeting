// Écrans et routeur (fragment d'URL « #/… »). Voir docs/specification.md.

import { nouveauCode, lireCode, nettoyerPrenom, nouveauJeton } from "./partie.js";
import { FLOTTE, NAVIRES, TAILLE, LETTRES, nomCase, casesNavire, obstacle, lireFlotte, flotteAleatoire, engagement, nouveauSel, verifierFlotte, libelle, lireRegles } from "./bataille.js";
import { nouvellePartie, accueillir, engager, aQui, tirer, repondre, repondreAvecFlotte, devoiler, revanche, etatPublic, lireEtat, messagesInvite, adversaire, tirsDe, phaseDe } from "./table.js";
import { PAS, ZONE_MORTE, ecartAngle, angleDepuisCentre, tourner, borner, colonne, ligne, caseDe } from "./manivelle.js";
import { sonCoupe, couperSon, reveillerSon, cliquet, boum, aVous } from "./son.js";
import { liaisonHote, liaisonInvite, rejoindreTrystero } from "./liaison.js";

const app = document.getElementById("app");

// Au-delà, on suggère que le réseau bloque peut-être la liaison.
const LIAISON_LENTE_MS = 20000;

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Préfixe « board: » : prono-party partage la même origine (njko.github.io), donc le même localStorage.
const store = {
  get(cle) {
    try {
      return JSON.parse(localStorage.getItem(`board:${cle}`));
    } catch {
      return null;
    }
  },
  set(cle, valeur) {
    try {
      localStorage.setItem(`board:${cle}`, JSON.stringify(valeur));
      return true;
    } catch {
      return false; // la partie continue en mémoire
    }
  },
};

const lienPartie = (code) => `${location.origin}${location.pathname}#/rejoindre/${code}`;

// --- Liaison en cours (une seule à la fois : organisateur ou invité) -----------------------------

let liaison = null; // { role, code, objet, erreur, debut }

function assurerLiaison(role, code, demarrer) {
  if (liaison && liaison.role === role && liaison.code === code) return liaison;
  liaison?.objet?.fermer();
  const courante = { role, code, objet: null, erreur: false, debut: Date.now() };
  liaison = courante;
  rejoindreTrystero(code)
    .then((rejoindre) => {
      if (liaison !== courante) return;
      courante.objet = demarrer(rejoindre);
      rendre();
    })
    .catch(() => {
      courante.erreur = true;
      rendre();
    });
  setTimeout(() => liaison === courante && rendre(), LIAISON_LENTE_MS + 100);
  return courante;
}

// Pastille de liaison : rendue dans l'en-tête de l'écran, puis déplacée par rendre() dans la barre
// du haut (#statut-barre), pour rester visible en permanence. nomAdv vide : l'adversaire n'est pas
// encore venu ; sinon, une liaison perdue s'affiche « déconnecté·e ».
function pastilleLiaison(l, relie, nomAdv) {
  const pastille = (classe, texte, titre = texte) => `<span class="pastille ${classe}" data-annonce="liaison" title="${titre}"><span class="pastille-texte">${texte}</span></span>`;
  if (l.erreur) return pastille("pastille-ko", "Liaison impossible");
  if (relie) return pastille("pastille-ok", `${esc(nomAdv)} en ligne`);
  const lent = Date.now() - l.debut > LIAISON_LENTE_MS;
  if (nomAdv) return pastille("pastille-coupe", `${esc(nomAdv)} hors ligne`, `${esc(nomAdv)} hors ligne : ${lent ? "vérifiez le réseau" : "reconnexion…"}`);
  return pastille("", lent ? "Liaison lente" : "Recherche…", lent ? "Liaison lente : vérifiez le réseau" : "Recherche de l'adversaire…");
}

// Déplace la pastille de liaison de l'écran vers la barre du haut.
const statutBarre = document.getElementById("statut-barre");
function placerStatut() {
  const pastille = app.querySelector(".statuts .pastille");
  statutBarre.replaceChildren(...(pastille ? [pastille] : []));
  statutBarre.hidden = !pastille;
  document.querySelector(".barre").classList.toggle("avec-statut", Boolean(pastille));
  app.querySelectorAll(".statuts").forEach((s) => !s.children.length && !s.textContent.trim() && s.remove());
}

// --- Mon camp : flotte secrète, brouillon de placement (organisateur comme invité) ---------------
// Clé « camp:<rôle>:<code> » (deux onglets d'un même navigateur peuvent jouer l'un contre l'autre) : { manche, brouillon, choisi, sens, flotte, sel, empreinte, empreinteAdv, verifAdv, tir, visee }.

const camps = new Map();
function chargerCamp(role, code, manche) {
  const cle = `${role}:${code}`;
  let camp = camps.get(cle) ?? store.get(`camp:${cle}`);
  if (!camp || camp.manche !== manche) camp = { manche, brouillon: [], choisi: FLOTTE[0].id, sens: "h", flotte: null, sel: null, empreinte: null, empreinteAdv: null, verifAdv: null, tir: null, visee: null };
  camps.set(cle, camp);
  return camp;
}
const sauverCamp = (role, code, camp) => store.set(`camp:${role}:${code}`, camp);

// --- Organisateur ------------------------------------------------------------------------------

const parties = new Map();
function chargerPartie(code) {
  if (!parties.has(code)) {
    const p = store.get(`hote:${code}`);
    if (p) parties.set(code, p);
  }
  return parties.get(code) ?? null;
}
function sauverPartie(partie) {
  parties.set(partie.code, partie);
  store.set(`hote:${partie.code}`, partie);
}

function demarrerHote(code, partie) {
  return assurerLiaison("hote", code, (rejoindre) =>
    liaisonHote({
      rejoindre,
      surBonjour: (jeton, prenom) => {
        const ok = accueillir(partie, jeton, prenom);
        if (ok) sauverPartie(partie);
        return ok;
      },
      surMessage: (type, d) => {
        const camp = chargerCamp("hote", code, partie.manche);
        let change = false;
        if (type === "pret") change = engager(partie, "invite", d.empreinte);
        if (type === "tir" && camp.flotte && tirer(partie, "invite", Number(d.case), Number(d.i))) change = repondreAvecFlotte(partie, "hote", Number(d.i), camp.flotte) || true;
        if (type === "reponse") change = repondre(partie, "invite", Number(d.i), d.resultat, d.navire ?? null);
        if (type === "devoile") change = devoiler(partie, "invite", d.flotte, d.sel);
        if (change) apresChangementHote(partie);
        return change;
      },
      etat: () => etatPublic(partie),
      surChange: () => rendre(),
    })
  );
}

/** Après chaque changement : enregistrer, dévoiler sa flotte et vérifier celle de l'invité en fin de manche. */
function apresChangementHote(partie) {
  const camp = chargerCamp("hote", partie.code, partie.manche);
  if (partie.phase === "fin" && !partie.devoile.hote && camp.flotte) partie.devoile.hote = { flotte: camp.flotte, sel: camp.sel };
  if (partie.phase === "fin" && partie.devoile.invite && !partie.verif.invite) {
    const manche = partie.manche;
    verifierFlotte({ ...partie.devoile.invite, empreinte: partie.empreintes.invite, tirsRecus: tirsDe(partie, "hote"), regles: partie.regles }).then((v) => {
      if (partie.manche !== manche || partie.verif.invite) return;
      partie.verif.invite = v;
      camp.verifAdv = v;
      sauverCamp("hote", partie.code, camp);
      sauverPartie(partie);
      liaison?.objet?.diffuser();
      rendre();
    });
  }
  sauverPartie(partie);
  liaison?.objet?.diffuser?.();
}

function vueHote(code) {
  const partie = code && chargerPartie(code);
  if (!partie) {
    return `
      <h1>Partie introuvable</h1>
      <p class="doux">Cette partie n'est pas enregistrée sur cet appareil.</p>
      <p><a class="btn" href="#/">Retour à l'accueil</a></p>`;
  }
  store.set("dernier", { code, role: "hote" });
  const l = demarrerHote(code, partie);
  const relie = Boolean(l.objet?.relie());
  const etat = { ...etatPublic(partie), devoile: partie.devoile };
  if (phaseDe(partie) === "attente") return vueAttente(code, partie, l);
  return vueTable({ role: "hote", code, etat, relie, l });
}

function vueAttente(code, partie, l) {
  const lien = lienPartie(code);
  return `
    <div class="entete">
      <p class="surtitre">Touché-coulé · partie ${esc(code)}</p>
      <h1>Invitez votre adversaire</h1>
      <div class="statuts">${pastilleLiaison(l, false, "")}</div>
    </div>
    <div class="carte billet centre">
      <p class="doux">Code de la partie</p>
      <p class="code-partie">${esc(code)}</p>
      <div class="qr" data-qr="${esc(lien)}" role="img" aria-label="QR code pour rejoindre la partie"></div>
      <p class="doux">Faites scanner ce QR code, ou envoyez le lien.</p>
      <div class="actions"><button type="button" class="btn btn-principal" data-action="partager">Envoyer le lien</button></div>
      <p class="ok" data-annonce="partage">${esc(partageFait)}</p>
    </div>
    ${blocRegles(partie.regles)}`;
}

let partageFait = "";
async function partagerLien(code) {
  const url = lienPartie(code);
  const texte = "Une partie de touché-coulé ? Rejoins-moi :";
  try {
    if (navigator.share) {
      await navigator.share({ title: "Board Meeting", text: texte, url });
      return;
    }
  } catch (e) {
    if (e?.name === "AbortError") return;
  }
  try {
    await navigator.clipboard.writeText(url);
    partageFait = "Lien copié : collez-le dans un message.";
  } catch {
    partageFait = `Copiez ce lien : ${url}`;
  }
  rendre();
}

function blocRegles(regles) {
  const r = lireRegles(regles);
  return `
    <details class="carte">
      <summary>Règles de cette partie</summary>
      <ul>
        <li>Grille de 10 × 10, flotte de ${FLOTTE.length} navires : ${FLOTTE.map((n) => `${esc(n.nom.toLowerCase())} (${n.taille})`).join(", ")}.</li>
        <li>${r.ecart ? "Les navires ne peuvent pas se toucher, même en diagonale." : "Les navires peuvent se toucher, mais pas se chevaucher."}</li>
        <li>${r.rejouer ? "Un tir touché ou coulé donne droit à un nouveau tir." : "Un seul tir par tour, touché ou non."}</li>
      </ul>
    </details>`;
}

// --- Invité ------------------------------------------------------------------------------------

let statutInvite = "attente";
const profils = new Map();
function chargerProfil(code) {
  if (!profils.has(code)) profils.set(code, store.get(`invite:${code}`));
  return profils.get(code);
}
function sauverProfil(code, profil) {
  profils.set(code, profil);
  store.set(`invite:${code}`, profil);
}

function demarrerInvite(code, profil) {
  return assurerLiaison("invite", code, (rejoindre) =>
    liaisonInvite({
      rejoindre,
      profil,
      surStatut: (s) => {
        statutInvite = s;
        rendre();
      },
      surEtat: (brut) => {
        const etat = lireEtat(brut);
        if (!etat) return;
        profil.etat = etat;
        sauverProfil(code, profil);
        synchroInvite(code, profil);
        rendre();
      },
    })
  );
}

/** Envoie à l'organisateur ce que l'état reçu ne montre pas encore, et vérifie sa flotte en fin de manche. */
function synchroInvite(code, profil) {
  const etat = profil.etat;
  if (!etat) return;
  const camp = chargerCamp("invite", code, etat.manche);
  if (etat.empreintes.hote && !camp.empreinteAdv) camp.empreinteAdv = etat.empreintes.hote; // retenue dès qu'elle est connue
  if (camp.tir && (etat.tirs.length > camp.tir.i || etat.phase !== "combat")) camp.tir = null;
  sauverCamp("invite", code, camp);
  const envoi = liaison?.code === code ? liaison.objet : null;
  for (const [type, d] of messagesInvite(etat, { ...camp, manche: camp.manche })) envoi?.envoyer(type, d);
  if (etat.phase === "fin" && etat.devoile.hote && !camp.verifAdv && camp.empreinteAdv) {
    const manche = etat.manche;
    verifierFlotte({ ...etat.devoile.hote, empreinte: camp.empreinteAdv, tirsRecus: tirsDe(etat, "invite"), regles: etat.regles }).then((v) => {
      if (camp.manche !== manche || camp.verifAdv) return;
      camp.verifAdv = v;
      sauverCamp("invite", code, camp);
      rendre();
    });
  }
}

function vueInvite(code) {
  const profil = chargerProfil(code);
  if (!profil?.prenom) return vuePrenom(code);
  store.set("dernier", { code, role: "invite" });
  const l = demarrerInvite(code, profil);
  const relie = statutInvite === "relie" && Boolean(l.objet?.relie());
  if (statutInvite === "plein" && !relie) {
    return `
      <h1>Partie complète</h1>
      <p class="doux">Cette partie de touché-coulé a déjà ses deux joueurs.</p>
      <p><a class="btn" href="#/">Retour à l'accueil</a></p>`;
  }
  if (!profil.etat) {
    return `
      <div class="entete">
        <p class="surtitre">Partie ${esc(code)}</p>
        <h1>Connexion à la partie…</h1>
        <div class="statuts">${pastilleLiaison(l, false, "")}</div>
      </div>
      <p class="doux">L'organisateur doit garder la partie ouverte sur son appareil.</p>`;
  }
  return vueTable({ role: "invite", code, etat: profil.etat, relie, l });
}

function vuePrenom(code) {
  return `
    <p class="surtitre">Partie ${esc(code)}</p>
    <h1>Rejoindre la partie</h1>
    <form id="form-prenom" class="carte" novalidate>
      <label for="prenom">Votre prénom</label>
      <input type="text" id="prenom" autocomplete="given-name" maxlength="20" required>
      <p class="erreur" id="erreur-prenom" hidden></p>
      <div class="actions"><button class="btn btn-principal" type="submit">Rejoindre</button></div>
    </form>`;
}

// --- La table de jeu (commune aux deux joueurs) -------------------------------------------------

function vueTable({ role, code, etat, relie, l }) {
  const adv = adversaire(role);
  const moi = etat.joueurs[role]?.prenom ?? "Vous";
  const nomAdv = etat.joueurs[adv]?.prenom ?? "Adversaire";
  const camp = chargerCamp(role, code, etat.manche);
  const score = `<p class="score">${esc(moi)} ${etat.scores[role]} – ${etat.scores[adv]} ${esc(nomAdv)}</p>`;
  const entete = (titre) => `
    <div class="entete">
      <p class="surtitre">Touché-coulé · partie ${esc(code)} · manche ${etat.manche}</p>
      <h1>${titre}</h1>
      <div class="statuts">${pastilleLiaison(l, relie, nomAdv)}</div>
    </div>`;

  if (etat.phase === "placement") {
    if (!camp.flotte) return entete("Placez votre flotte") + vuePlacement(camp, etat.regles) + blocRegles(etat.regles);
    const pretAdv = Boolean(etat.empreintes[adv]);
    return `${entete("Flotte prête")}
      <div class="statut-envoi ${pretAdv ? "statut-ok" : "statut-attente"}">
        <strong data-annonce="pret-adv">${pretAdv ? `${esc(nomAdv)} est prêt·e.` : `${esc(nomAdv)} place sa flotte…`}</strong>
        <span>${camp.empreinte && (role === "hote" || etat.empreintes.invite) ? "Votre flotte est enregistrée : la bataille commence dès que les deux flottes sont prêtes." : "Envoi de votre flotte…"}</span>
      </div>
      <div class="mer">${grilleFlotte(camp.flotte, [], "Ma flotte")}</div>
      ${score}`;
  }

  const mesTirs = tirsDe(etat, role);
  const recus = tirsDe(etat, adv);
  const flotteAdv = etat.phase === "fin" ? (etat.devoile[adv]?.flotte ?? null) : null;
  const tour = aQui(etat);
  const attente = etat.tirs.find((t) => t.resultat === null);
  const tirLocal = role === "invite" && camp.tir ? camp.tir : null;
  const dernier = [...etat.tirs].reverse().find((t) => t.resultat !== null);
  const texteDernier = dernier
    ? `${dernier.par === role ? "Vous tirez" : `${esc(etat.joueurs[dernier.par]?.prenom ?? "?")} tire`} en ${nomCase(dernier.case)} : ${libelle(dernier.resultat)}${dernier.resultat === "coule" ? ` (${esc(NAVIRES.get(dernier.navire)?.nom.toLowerCase() ?? "")})` : ""}${dernier.resultat === "eau" ? "." : " !"}`
    : "";

  let titre;
  let bandeau;
  if (etat.phase === "fin") {
    const gagne = etat.gagnant === role;
    titre = gagne ? "Victoire !" : "Défaite";
    bandeau = `
      <div class="carte podium centre">
        <p class="vainqueur"><span class="trophee" aria-hidden="true">${gagne ? "🏆" : "⚓"}</span>${gagne ? "Vous avez coulé toute la flotte !" : `${esc(nomAdv)} a coulé votre flotte.`}</p>
        ${score}
        ${etat.anomalie ? `<p class="erreur">Manche arrêtée : des réponses impossibles ont été données.</p>` : ""}
        ${blocVerif(camp.verifAdv, nomAdv, etat, role)}
      </div>
      ${role === "hote" ? `<div class="actions"><button type="button" class="btn btn-principal btn-grand" data-action="revanche">Revanche</button></div>` : `<p class="doux centre">${esc(nomAdv)} peut lancer une revanche.</p>`}`;
  } else {
    // Titre et bandeau de hauteur fixe : rien ne bouge d'un tour à l'autre. C'est le poste de tir qui
    // dit à qui c'est (voyant allumé, bouton Feu armé, plateau cerclé d'or), plus un signal sonore ;
    // le texte du tour n'est lu qu'aux lecteurs d'écran.
    const aMoi = tour === role && !tirLocal;
    titre = "Bataille";
    const qui = aMoi ? "À vous de tirer : pointez le canon avec les manivelles, puis feu !" : tirLocal || (attente && attente.par === role) ? "Tir envoyé…" : attente ? `${esc(nomAdv)} a tiré, réponse en cours…` : `${esc(nomAdv)} vise…`;
    bandeau = `
      <p class="sr-only" data-annonce="tour">${qui}</p>
      <p class="sr-only" data-annonce="dernier-tir">${texteDernier}</p>`;
  }

  const coulesAdv = new Set(mesTirs.filter((t) => t.resultat === "coule").map((t) => t.navire));
  const coulesMoi = new Set(recus.filter((t) => t.resultat === "coule").map((t) => t.navire));
  const peutTirer = etat.phase === "combat" && tour === role && !tirLocal;
  return `${entete(titre)}
    ${bandeau}
    <div class="grilles mer">
      <section class="${peutTirer ? "a-moi" : ""}">
        ${grilleTirs(mesTirs, etat.phase === "combat", `Mes tirs sur ${nomAdv}`, tirLocal, flotteAdv, dernier?.par === role ? dernier.case : null)}
        ${etat.phase === "combat" ? posteTir(camp, peutTirer) : ""}
        ${listeNavires(coulesAdv, `Navires de ${nomAdv}`)}
      </section>
      <section>
        ${grilleFlotte(camp.flotte ?? [], recus, "Ma flotte", dernier?.par === adv ? dernier.case : null)}
        ${listeNavires(coulesMoi, "Mes navires")}
      </section>
    </div>
    ${legende()}
    ${etat.phase !== "fin" ? score : ""}
    ${historique(etat, role)}
    ${etat.phase === "fin" ? "" : blocRegles(etat.regles)}`;
}

// Historique des tirs, replié par défaut : le plus récent en haut. Le dernier tir n'est plus écrit
// sur l'écran de jeu (la grille le montre) ; on vient le relire ici.
function historique(etat, role) {
  const tirs = etat.tirs.map((t, i) => ({ ...t, i })).reverse();
  const ligne = (t) => {
    const qui = t.par === role ? "Vous" : esc(etat.joueurs[t.par]?.prenom ?? "?");
    const res = t.resultat ? `${libelle(t.resultat)}${t.resultat === "coule" ? ` (${esc(NAVIRES.get(t.navire)?.nom.toLowerCase() ?? "")})` : ""}` : "réponse en cours…";
    return `<li class="${t.par === role ? "coup-moi" : "coup-adv"}"><span class="coup-n">${t.i + 1}</span><span class="coup-qui">${qui}</span><strong class="coup-case">${nomCase(t.case)}</strong><span class="coup-res coup-${t.resultat ?? "attente"}">${res}</span></li>`;
  };
  return `
    <details class="carte historique">
      <summary><span>Historique des tirs <span class="doux">(${etat.tirs.length})</span></span></summary>
      ${tirs.length ? `<ol class="coups" reversed>${tirs.map(ligne).join("")}</ol>` : `<p class="doux">Aucun tir pour l'instant.</p>`}
    </details>`;
}

function blocVerif(v, nomAdv, etat, role) {
  if (!v) {
    const devoile = role === "hote" ? etat.devoile.invite : etat.devoile.hote;
    return `<p class="doux" data-annonce="verif">${devoile ? "Vérification de la flotte adverse…" : `En attente de la flotte de ${esc(nomAdv)} pour vérifier ses réponses…`}</p>`;
  }
  return v.ok
    ? `<p class="ok" data-annonce="verif">✓ Flotte de ${esc(nomAdv)} vérifiée : toutes ses réponses étaient justes.</p>`
    : `<p class="erreur" data-annonce="verif">✕ Tricherie détectée chez ${esc(nomAdv)} : ${esc(v.raison ?? "flotte non conforme")}</p>`;
}

function listeNavires(coules, titre) {
  return `
    <ul class="navires" aria-label="${esc(titre)}">
      ${FLOTTE.map((n) => `<li class="${coules.has(n.id) ? "coule-liste" : ""}">${esc(n.nom)}${coules.has(n.id) ? '<span class="sr-only"> : coulé</span>' : ""}</li>`).join("")}
    </ul>`;
}

function legende() {
  return `
    <ul class="legende" aria-hidden="true">
      <li><span class="case navire"></span>navire</li>
      <li><span class="case eau">•</span>à l'eau</li>
      <li><span class="case touche">✕</span>touché</li>
      <li><span class="case coule">✕</span>coulé</li>
    </ul>`;
}

// Grille : tableau 10 × 10 avec en-têtes de colonnes (A–J) et de lignes (1–10). Une seule case par
// grille est dans l'ordre de tabulation ; les flèches déplacent le focus (voir brancherGrilles).
const curseurs = new Map(); // nom de grille → case qui garde le focus clavier

function grille(nom, titre, cellule, defaut = 0) {
  const curseur = curseurs.get(nom) ?? defaut;
  const lignes = [];
  for (let l = 0; l < TAILLE; l++) {
    const cases = [];
    for (let c = 0; c < TAILLE; c++) {
      const n = l * TAILLE + c;
      const { classe = "", texte = "", etat, jouable = false, action } = cellule(n);
      cases.push(
        `<td><button type="button" class="case ${classe}" data-grille="${nom}" data-n="${n}" ${action ? `data-action="${action}"` : ""} aria-disabled="${!jouable}" tabindex="${n === curseur ? 0 : -1}" aria-label="${nomCase(n)}${etat ? ` : ${etat}` : ""}">${texte}</button></td>`
      );
    }
    lignes.push(`<tr><th scope="row" data-lig="${l}">${l + 1}</th>${cases.join("")}</tr>`);
  }
  return `
    <table class="grille" data-nom="${nom}">
      <caption${nom === "tirs" ? ' class="sr-only"' : ""}>${esc(titre)}</caption>
      <thead><tr><td></td>${[...LETTRES].map((x, c) => `<th scope="col" data-col="${c}">${x}</th>`).join("")}</tr></thead>
      <tbody>${lignes.join("")}</tbody>
    </table>`;
}

// Toutes les cases touchées d'un navire coulé passent en « coulé ».
const etatTir = (t, coules) => (t.resultat && t.resultat !== "eau" && coules.has(t.navire) ? "coule" : t.resultat);
const coulesDe = (tirs) => new Set(tirs.filter((t) => t.resultat === "coule").map((t) => t.navire));

function grilleFlotte(flotte, recus, titre, dernier = null) {
  const coules = coulesDe(recus);
  const occupe = new Map(flotte.flatMap((n) => (casesNavire(n) ?? []).map((c) => [c, n])));
  const tirs = new Map(recus.map((t) => [t.case, t]));
  return grille("flotte", titre, (n) => {
    const navire = occupe.get(n);
    const t = tirs.get(n);
    const r = t && etatTir(t, coules);
    const classes = [navire ? "navire" : "", r ?? (t ? "attente" : ""), n === dernier ? "dernier" : ""];
    const etat = [navire ? NAVIRES.get(navire.id).nom.toLowerCase() : "", t ? (r ? libelle(r) : "tir en cours") : ""].filter(Boolean).join(", ");
    return { classe: classes.join(" "), texte: t ? (t.resultat === "eau" ? "•" : t.resultat ? "✕" : "…") : "", etat };
  });
}

function grilleTirs(tirs, visable, titre, tirLocal, flotteRevelee, dernier = null) {
  const coules = coulesDe(tirs);
  const parCase = new Map(tirs.map((t) => [t.case, t]));
  if (tirLocal && !parCase.has(tirLocal.case)) parCase.set(tirLocal.case, { case: tirLocal.case, resultat: null });
  const revele = new Set((flotteRevelee ?? []).flatMap((n) => casesNavire(n) ?? []));
  return grille(
    "tirs",
    titre,
    (n) => {
      const t = parCase.get(n);
      const r = t && etatTir(t, coules);
      const classes = [t ? r ?? "attente" : "", revele.has(n) ? "revele" : "", n === dernier ? "dernier" : ""];
      const etat = t ? (r ? libelle(r) : "tir en cours") : revele.has(n) ? "navire non trouvé" : "";
      return { classe: classes.join(" "), texte: t ? (t.resultat === "eau" ? "•" : t.resultat ? "✕" : "…") : "", etat, jouable: visable && !t, action: "viser" };
    },
    curseurs.has("tirs") ? undefined : 44
  );
}

// --- Poste de tir : deux manivelles et un bouton de feu ------------------------------------------
// Sur un petit écran, toucher la bonne case du doigt est difficile : on pointe donc le canon en
// tournant deux volants (colonne, ligne), et on tire avec un gros bouton rouge. Toucher une case de
// la grille ne fait que viser. On peut pointer pendant le tour de l'adversaire. La visée est gardée
// dans le camp (camp.visee) ; tout changement passe par appliquerVisee, qui met la page à jour sur
// place (un rendu complet casserait la rotation au doigt).

const VISEE_DEPART = 44; // E5, au milieu du plateau
const MANIVELLES = {
  col: { nom: "Colonne", aria: "Manivelle des colonnes", moins: "◀", plus: "▶", moinsTexte: "Colonne précédente", plusTexte: "Colonne suivante", lire: (v) => LETTRES[v], decrire: (v) => `colonne ${LETTRES[v]}` },
  lig: { nom: "Ligne", aria: "Manivelle des lignes", moins: "▲", plus: "▼", moinsTexte: "Ligne précédente", plusTexte: "Ligne suivante", lire: (v) => String(v + 1), decrire: (v) => `ligne ${v + 1}` },
};
const valeurManivelle = (axe, n) => (axe === "col" ? colonne(n, TAILLE) : ligne(n, TAILLE));
const avecValeur = (axe, n, v) => (axe === "col" ? caseDe(v, ligne(n, TAILLE), TAILLE) : caseDe(colonne(n, TAILLE), v, TAILLE));

// Volant de pointage : jante, quatre rayons, moyeu, et la poignée qu'on tourne.
const VOLANT = `
  <svg class="volant" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <circle class="volant-jante" cx="50" cy="50" r="40"/>
    <g class="volant-rayons"><line x1="50" y1="12" x2="50" y2="88"/><line x1="12" y1="50" x2="88" y2="50"/></g>
    <circle class="volant-moyeu" cx="50" cy="50" r="11"/>
    <circle class="volant-axe" cx="50" cy="50" r="4"/>
    <circle class="volant-poignee" cx="50" cy="11" r="9"/>
  </svg>`;

function blocManivelle(axe) {
  const m = MANIVELLES[axe];
  return `
    <div class="manivelle-bloc">
      <p class="compteur" aria-hidden="true"><span class="compteur-nom">${m.nom}</span><span class="tambour"><span class="tambour-bande" data-tambour="${axe}">${Array.from({ length: TAILLE }, (_, v) => `<span>${m.lire(v)}</span>`).join("")}</span></span></p>
      <div class="manivelle" id="manivelle-${axe}" data-manivelle="${axe}" role="slider" tabindex="0" aria-label="${m.aria}" aria-valuemin="0" aria-valuemax="${TAILLE - 1}">${VOLANT}</div>
      <div class="crans">
        <button type="button" class="btn cran" id="cran-${axe}-moins" data-action="cran" data-manivelle="${axe}" data-pas="-1" aria-label="${m.moinsTexte}">${m.moins}</button>
        <button type="button" class="btn cran" id="cran-${axe}-plus" data-action="cran" data-manivelle="${axe}" data-pas="1" aria-label="${m.plusTexte}">${m.plus}</button>
      </div>
    </div>`;
}

function posteTir(camp, peutTirer) {
  return `
    <div class="poste" data-peut="${peutTirer ? 1 : 0}" data-visee="${camp.visee ?? VISEE_DEPART}" role="group" aria-label="Poste de tir">
      ${blocManivelle("col")}
      <div class="feu-bloc">
        <span class="voyant" aria-hidden="true"></span>
        <span class="feu-socle"><button type="button" class="feu" id="feu" data-action="feu"><span class="feu-texte">Feu</span></button></span>
        <p class="feu-cible" aria-hidden="true"></p>
      </div>
      ${blocManivelle("lig")}
    </div>`;
}

// Met la visée n sur la page : réticule et axes sur la grille, compteurs, volants, bouton de feu.
// angles : angle libre d'un volant pendant qu'on le tourne au doigt.
function appliquerVisee(n, angles = {}) {
  const poste = app.querySelector(".poste");
  if (!poste) return;
  poste.dataset.visee = n;
  const col = colonne(n, TAILLE);
  const lig = ligne(n, TAILLE);
  const plateau = app.querySelector('.grille[data-nom="tirs"]');
  const caseVisee = plateau?.querySelector(`.case[data-n="${n}"]`);
  plateau?.querySelectorAll(".visee, .axe").forEach((e) => e.classList.remove("visee", "axe"));
  plateau?.querySelectorAll(`[data-col="${col}"], [data-lig="${lig}"]`).forEach((e) => e.classList.add("axe"));
  plateau?.querySelectorAll(".case[data-n]").forEach((e) => {
    const m = Number(e.dataset.n);
    if (m !== n && (colonne(m, TAILLE) === col || ligne(m, TAILLE) === lig)) e.classList.add("axe");
  });
  caseVisee?.classList.add("visee");
  for (const axe of ["col", "lig"]) {
    const v = valeurManivelle(axe, n);
    const m = MANIVELLES[axe];
    const tambour = poste.querySelector(`[data-tambour="${axe}"]`);
    // Le tambour défile jusqu'à la valeur (transition CSS) : la courante grossit au centre.
    tambour.style.setProperty("--v", v);
    [...tambour.children].forEach((e, i) => e.classList.toggle("courant", i === v));
    const volant = poste.querySelector(`[data-manivelle="${axe}"][role="slider"]`);
    volant.setAttribute("aria-valuenow", v);
    volant.setAttribute("aria-valuetext", m.decrire(v));
    volant.style.setProperty("--angle", `${angles[axe] ?? v * PAS}deg`);
    poste.querySelector(`#cran-${axe}-moins`).disabled = v === 0;
    poste.querySelector(`#cran-${axe}-plus`).disabled = v === TAILLE - 1;
  }
  const libre = caseVisee?.getAttribute("aria-disabled") === "false";
  const monTour = poste.dataset.peut === "1";
  const feu = poste.querySelector("#feu");
  feu.dataset.n = n;
  feu.setAttribute("aria-disabled", String(!(monTour && libre)));
  feu.classList.toggle("feu-arme", monTour && libre);
  feu.setAttribute("aria-label", monTour ? (libre ? `Feu sur ${nomCase(n)}` : `${nomCase(n)} : déjà visée, changez de case`) : `Feu sur ${nomCase(n)} : attendez votre tour`);
  poste.querySelector(".feu-cible").textContent = monTour && !libre ? "Déjà visée" : "";
}

const vibrer = (motif) => navigator.vibrate?.(motif);

function changerVisee(code, ctx, n, { annonce = true } = {}) {
  const camp = chargerCamp(ctx.role, code, ctx.manche);
  const avant = camp.visee ?? VISEE_DEPART;
  camp.visee = n;
  sauverCamp(ctx.role, code, camp);
  appliquerVisee(n);
  if (n !== avant) {
    vibrer(8);
    cliquet();
  }
  if (annonce) annoncer(`Visée ${nomCase(n)}.`);
}

function actionVisee(action, bouton, code, ctx) {
  const actuelle = Number(app.querySelector(".poste")?.dataset.visee ?? VISEE_DEPART);
  if (action === "viser") {
    if (bouton.getAttribute("aria-disabled") === "true") return;
    changerVisee(code, ctx, Number(bouton.dataset.n));
  } else if (action === "cran") {
    const axe = bouton.dataset.manivelle;
    const v = borner(valeurManivelle(axe, actuelle) + Number(bouton.dataset.pas), 0, TAILLE - 1);
    changerVisee(code, ctx, avecValeur(axe, actuelle, v));
  } else if (action === "feu") {
    if (bouton.getAttribute("aria-disabled") === "true") {
      const peut = app.querySelector(".poste")?.dataset.peut === "1";
      annoncer(peut ? `${nomCase(actuelle)} est déjà visée : tournez les manivelles vers une autre case.` : "Attendez votre tour pour tirer.");
      return;
    }
    vibrer([30, 40, 60]);
    boum();
    actionTir(bouton, code, ctx);
  }
}

// Rotation au doigt (ou à la souris) : l'angle du pointeur autour de l'axe du volant, cumulé.
// Pendant la rotation, les rendus complets sont différés (ils remplaceraient le volant sous le doigt).
let rotation = null; // { axe, code, ctx, depart, cumul, precedent, cx, cy, n, id }
let rendreDiffere = false;

app.addEventListener("pointerdown", (e) => {
  const volant = e.target.closest?.('.manivelle[role="slider"]');
  if (!volant || rotation || (e.pointerType === "mouse" && e.button !== 0)) return;
  const code = lireCode(location.hash.split("/")[2]);
  const ctx = code && contexteJeu(code);
  if (!ctx) return;
  e.preventDefault();
  reveillerSon();
  volant.focus({ preventScroll: true });
  volant.setPointerCapture(e.pointerId);
  const r = volant.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const n = Number(app.querySelector(".poste").dataset.visee);
  const axe = volant.dataset.manivelle;
  const loin = Math.hypot(e.clientX - cx, e.clientY - cy) > ZONE_MORTE;
  rotation = { axe, code, ctx, n, id: e.pointerId, cx, cy, depart: valeurManivelle(axe, n), cumul: 0, precedent: loin ? angleDepuisCentre(cx, cy, e.clientX, e.clientY) : null };
  volant.classList.add("tourne");
});

app.addEventListener("pointermove", (e) => {
  if (!rotation || e.pointerId !== rotation.id) return;
  const { cx, cy, axe } = rotation;
  if (Math.hypot(e.clientX - cx, e.clientY - cy) <= ZONE_MORTE) {
    rotation.precedent = null;
    return;
  }
  const a = angleDepuisCentre(cx, cy, e.clientX, e.clientY);
  if (rotation.precedent !== null) rotation.cumul += ecartAngle(rotation.precedent, a);
  rotation.precedent = a;
  const { valeur, angle } = tourner(rotation.depart, rotation.cumul, TAILLE - 1);
  const n = avecValeur(axe, rotation.n, valeur);
  const avant = Number(app.querySelector(".poste")?.dataset.visee);
  if (n !== avant) {
    vibrer(8);
    cliquet();
  }
  appliquerVisee(n, { [axe]: angle });
});

function finRotation(e) {
  if (!rotation || e.pointerId !== rotation.id) return;
  const { code, ctx, axe } = rotation;
  app.querySelector(`#manivelle-${axe}`)?.classList.remove("tourne");
  rotation = null;
  const n = Number(app.querySelector(".poste")?.dataset.visee ?? VISEE_DEPART);
  changerVisee(code, ctx, n, { annonce: n !== (chargerCamp(ctx.role, code, ctx.manche).visee ?? VISEE_DEPART) });
  if (rendreDiffere) {
    rendreDiffere = false;
    rendre();
  }
}
app.addEventListener("pointerup", finRotation);
app.addEventListener("pointercancel", finRotation);

// Manivelles au clavier : flèches d'un cran, Page précédente / suivante de trois, Début / Fin aux butées.
app.addEventListener("keydown", (e) => {
  const volant = e.target.closest?.('.manivelle[role="slider"]');
  if (!volant) return;
  const n = Number(app.querySelector(".poste")?.dataset.visee ?? VISEE_DEPART);
  const axe = volant.dataset.manivelle;
  const v = valeurManivelle(axe, n);
  const cible = { ArrowRight: v + 1, ArrowUp: v + 1, ArrowLeft: v - 1, ArrowDown: v - 1, PageUp: v + 3, PageDown: v - 3, Home: 0, End: TAILLE - 1 }[e.key];
  if (cible === undefined) return;
  e.preventDefault();
  const code = lireCode(location.hash.split("/")[2]);
  const ctx = code && contexteJeu(code);
  if (ctx) changerVisee(code, ctx, avecValeur(axe, n, borner(cible, 0, TAILLE - 1)), { annonce: false });
});

// --- Placement de la flotte ----------------------------------------------------------------------

function vuePlacement(camp, regles) {
  const occupe = new Map(camp.brouillon.flatMap((n) => (casesNavire(n) ?? []).map((c) => [c, n])));
  const complet = camp.brouillon.length === FLOTTE.length;
  const choisi = NAVIRES.get(camp.choisi);
  return `
    <p class="doux">Choisissez un navire, puis touchez la case de sa proue (en haut ou à gauche). Touchez un navire placé pour le déplacer.</p>
    <ul class="navires" aria-label="Navires à placer">
      ${FLOTTE.map((n) => {
        const place = camp.brouillon.some((x) => x.id === n.id);
        return `<li><button type="button" class="${place ? "place" : ""}" data-action="choisir" data-id="${n.id}" aria-pressed="${camp.choisi === n.id}">${esc(n.nom)} <span class="taille" aria-hidden="true">${"<i></i>".repeat(n.taille)}</span><span class="sr-only">, ${n.taille} cases${place ? ", placé" : ""}</span></button></li>`;
      }).join("")}
    </ul>
    <div class="outils">
      <button type="button" class="btn" data-action="sens">Sens : ${camp.sens === "h" ? "horizontal ⟷" : "vertical ↕"}</button>
      <button type="button" class="btn" data-action="hasard">Au hasard</button>
      <button type="button" class="btn" data-action="effacer" ${camp.brouillon.length ? "" : "disabled"}>Tout effacer</button>
    </div>
    <div class="mer">
      ${grille("placement", choisi ? `Placer : ${choisi.nom.toLowerCase()} (${choisi.taille} cases)` : "Ma flotte", (n) => {
        const navire = occupe.get(n);
        return {
          classe: navire ? `navire ${navire.id === camp.choisi ? "choisi" : ""}` : "",
          etat: navire ? NAVIRES.get(navire.id).nom.toLowerCase() : "",
          jouable: true,
          action: "placer",
        };
      })}
    </div>
    <p class="erreur" data-annonce="placement">${esc(erreurPlacement)}</p>
    <div class="actions collant">
      <button type="button" class="btn btn-principal btn-grand" data-action="valider" ${complet ? "" : "disabled"}>${complet ? "Valider ma flotte" : `Encore ${FLOTTE.length - camp.brouillon.length} navire${FLOTTE.length - camp.brouillon.length > 1 ? "s" : ""} à placer`}</button>
    </div>`;
}

let erreurPlacement = "";
const RAISONS = { dehors: "le navire sortirait de la grille", chevauche: "il chevaucherait un autre navire", touche: "les navires ne doivent pas se toucher dans cette partie" };

function contexteJeu(code) {
  const [, route] = location.hash.split("/");
  if (route === "hote") {
    const partie = chargerPartie(code);
    return partie ? { role: "hote", partie, manche: partie.manche, regles: partie.regles, etat: etatPublic(partie) } : null;
  }
  const profil = chargerProfil(code);
  return profil?.etat ? { role: "invite", profil, manche: profil.etat.manche, regles: profil.etat.regles, etat: profil.etat } : null;
}

function actionPlacement(action, bouton, code, ctx) {
  const camp = chargerCamp(ctx.role, code, ctx.manche);
  if (camp.flotte) return;
  erreurPlacement = "";
  const suivant = () => FLOTTE.find((n) => !camp.brouillon.some((x) => x.id === n.id))?.id ?? camp.choisi;
  if (action === "choisir") {
    camp.choisi = bouton.dataset.id;
    annoncer(`${NAVIRES.get(camp.choisi).nom} choisi.`);
  } else if (action === "sens") {
    camp.sens = camp.sens === "h" ? "v" : "h";
    const navire = camp.brouillon.find((n) => n.id === camp.choisi);
    if (navire) {
      const tourne = { ...navire, sens: camp.sens };
      if (!obstacle(camp.brouillon, tourne, ctx.regles)) camp.brouillon = camp.brouillon.map((n) => (n.id === tourne.id ? tourne : n));
    }
    annoncer(`Sens : ${camp.sens === "h" ? "horizontal" : "vertical"}.`);
  } else if (action === "hasard") {
    camp.brouillon = flotteAleatoire(ctx.regles);
    annoncer("Flotte placée au hasard.");
  } else if (action === "effacer") {
    camp.brouillon = [];
    camp.choisi = FLOTTE[0].id;
    annoncer("Grille effacée.");
  } else if (action === "placer") {
    const n = Number(bouton.dataset.n);
    const ici = camp.brouillon.find((x) => (casesNavire(x) ?? []).includes(n));
    if (ici && ici.id !== camp.choisi) {
      camp.choisi = ici.id;
      camp.sens = ici.sens;
      annoncer(`${NAVIRES.get(ici.id).nom} choisi : touchez une autre case pour le déplacer.`);
    } else {
      const navire = { id: camp.choisi, case: n, sens: camp.sens };
      const raison = obstacle(camp.brouillon, navire, ctx.regles);
      if (raison) {
        erreurPlacement = `Impossible en ${nomCase(n)} : ${RAISONS[raison] ?? raison}.`;
      } else {
        camp.brouillon = [...camp.brouillon.filter((x) => x.id !== navire.id), navire];
        annoncer(`${NAVIRES.get(navire.id).nom} placé en ${nomCase(n)}, ${camp.sens === "h" ? "horizontal" : "vertical"}.`);
        camp.choisi = suivant();
      }
    }
  } else if (action === "valider") {
    const flotte = lireFlotte(camp.brouillon, ctx.regles);
    if (!flotte) return;
    const sel = nouveauSel();
    engagement(flotte, sel).then((empreinte) => {
      if (camp.flotte) return;
      Object.assign(camp, { flotte, sel, empreinte });
      sauverCamp(ctx.role, code, camp);
      if (ctx.role === "hote") {
        engager(ctx.partie, "hote", empreinte);
        apresChangementHote(ctx.partie);
      } else {
        synchroInvite(code, ctx.profil);
      }
      annoncer("Flotte validée.");
      rendre();
    });
    return;
  }
  sauverCamp(ctx.role, code, camp);
  rendre();
}

function actionTir(bouton, code, ctx) {
  if (bouton.getAttribute("aria-disabled") === "true") return;
  const c = Number(bouton.dataset.n);
  const camp = chargerCamp(ctx.role, code, ctx.manche);
  if (ctx.role === "hote") {
    if (!tirer(ctx.partie, "hote", c)) return;
    apresChangementHote(ctx.partie);
  } else {
    if (aQui(ctx.etat) !== "invite" || camp.tir) return;
    camp.tir = { i: ctx.etat.tirs.length, case: c };
    sauverCamp("invite", code, camp);
    synchroInvite(code, ctx.profil);
  }
  annoncer(`Tir en ${nomCase(c)}.`);
  rendre();
}

// --- Créer une partie --------------------------------------------------------------------------

function vueNouvelle() {
  const prenom = store.get("prenom") ?? "";
  return `
    <p class="surtitre">Touché-coulé · 2 joueurs</p>
    <h1>Nouvelle partie</h1>
    <form id="form-nouvelle" class="carte" novalidate>
      <label for="prenom">Votre prénom</label>
      <input type="text" id="prenom" autocomplete="given-name" maxlength="20" required value="${esc(prenom)}">
      <p class="erreur" id="erreur-prenom" hidden></p>
      <fieldset class="modes">
        <legend>Variantes</legend>
        <label class="option"><input type="checkbox" id="ecart"><span><strong>Navires espacés</strong><span class="doux">Les navires ne peuvent pas se toucher, même en diagonale.</span></span></label>
        <label class="option"><input type="checkbox" id="rejouer"><span><strong>Rejouer après un tir réussi</strong><span class="doux">Touché ou coulé : on tire encore.</span></span></label>
      </fieldset>
      <div class="actions"><button class="btn btn-principal" type="submit">Créer la partie</button></div>
    </form>`;
}

function brancherFormulaires() {
  document.getElementById("form-nouvelle")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const champ = document.getElementById("prenom");
    const prenom = nettoyerPrenom(champ.value);
    signalerErreur(champ, document.getElementById("erreur-prenom"), prenom ? null : "Indiquez votre prénom.");
    if (!prenom) return;
    store.set("prenom", prenom);
    const code = nouveauCode();
    const regles = { ecart: document.getElementById("ecart").checked, rejouer: document.getElementById("rejouer").checked };
    sauverPartie(nouvellePartie({ code, prenom, regles }));
    location.hash = `#/hote/${code}`;
  });
  document.getElementById("form-prenom")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const code = lireCode(location.hash.split("/")[2]);
    const champ = document.getElementById("prenom");
    const prenom = nettoyerPrenom(champ.value);
    signalerErreur(champ, document.getElementById("erreur-prenom"), prenom ? null : "Indiquez votre prénom.");
    if (!prenom || !code) return;
    store.set("prenom", prenom);
    sauverProfil(code, { jeton: nouveauJeton(), prenom, etat: null });
    rendre();
  });
  document.getElementById("form-code")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const champ = document.getElementById("code");
    const code = lireCode(champ.value);
    signalerErreur(champ, document.getElementById("erreur-code"), code ? null : "Ce code n'est pas valide : il fait 6 caractères.");
    if (code) location.hash = `#/rejoindre/${code}`;
  });
  const prenom = document.getElementById("prenom");
  if (prenom && !prenom.value) prenom.value = store.get("prenom") ?? "";
}

// --- Écrans simples ----------------------------------------------------------------------------

function vueAccueil() {
  const dernier = store.get("dernier");
  const lien = dernier && lireCode(dernier.code) ? `#/${dernier.role === "hote" ? "hote" : "rejoindre"}/${dernier.code}` : null;
  return `
    <section class="accroche">
      <p class="surtitre">Jeux de société · entre amis · à distance</p>
      <h1>Les grands classiques, <span class="surligne">où que vous soyez.</span></h1>
      <p>Organisez une partie, envoyez le lien à un ami, et jouez chacun sur son téléphone. Sans compte, sans installation.</p>
    </section>
    <h2>Les jeux</h2>
    <ul class="jeux" role="list">
      <li class="carte jeu">
        <img class="jeu-icone" src="icons/jeu-bataille.svg" alt="" width="72" height="72">
        <h3>Touché-coulé</h3>
        <p class="doux">2 joueurs · bataille navale sur grille 10 × 10. Placez votre flotte en secret, puis coulez celle de l'adversaire.</p>
        <div class="actions"><a class="btn btn-principal" href="#/nouvelle/bataille">Organiser une partie</a></div>
      </li>
      <li class="carte jeu jeu-bientot">
        <img class="jeu-icone" src="icons/jeu-bientot.svg" alt="" width="72" height="72">
        <h3>D'autres classiques arrivent</h3>
        <p>Jeux de plateau, de cartes et de dés, toujours entre amis.</p>
      </li>
    </ul>
    <div class="actions"><a class="btn btn-grand" href="#/rejoindre">Rejoindre une partie avec un code</a></div>
    ${lien ? `<h2>Reprendre</h2><div class="actions reprendre"><a class="btn" href="${lien}">Partie ${esc(dernier.code)} (${dernier.role === "hote" ? "organisateur" : "invité"})</a></div>` : ""}`;
}

function vueSaisieCode() {
  return `
    <p class="surtitre">Joueur</p>
    <h1>Rejoindre une partie</h1>
    <p class="doux">Ouvrez le lien reçu, scannez le QR code de l'organisateur, ou tapez le code de la partie.</p>
    <form id="form-code" class="carte" novalidate>
      <label for="code">Code de la partie</label>
      <p class="doux" id="aide-code">6 lettres ou chiffres.</p>
      <input type="text" id="code" class="code-saisie" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="8" required aria-describedby="aide-code">
      <p class="erreur" id="erreur-code" hidden></p>
      <div class="actions"><button class="btn btn-principal" type="submit">Rejoindre</button></div>
    </form>`;
}

function vueRegles() {
  return `
    <p class="surtitre">Comment on joue</p>
    <h1>Règles du touché-coulé</h1>
    <ol class="etapes" role="list">
      <li><strong>Un joueur organise la partie</strong><span>Il choisit les variantes et envoie le lien (ou le QR code) à son adversaire.</span></li>
      <li><strong>Chacun place sa flotte en secret</strong><span>${FLOTTE.map((n) => `${n.nom.toLowerCase()} (${n.taille})`).join(", ")}, à l'horizontale ou à la verticale, sur une grille de 10 × 10.</span></li>
      <li><strong>Chacun son tour, on tire</strong><span>Sur une case de la grille adverse (de A1 à J10). Réponse : « à l'eau », « touché », ou « coulé » quand toutes les cases d'un navire sont touchées.</span></li>
      <li><strong>Le premier qui coule toute la flotte adverse gagne</strong><span>Le premier tireur est tiré au sort. Revanche à volonté.</span></li>
    </ol>
    <h2>Variantes</h2>
    <ul>
      <li><strong>Navires espacés</strong> : les navires ne peuvent pas se toucher, même en diagonale.</li>
      <li><strong>Rejouer après un tir réussi</strong> : touché ou coulé, on tire encore.</li>
    </ul>
    <h2>Pas de triche possible</h2>
    <p>Votre flotte reste sur votre téléphone : c'est lui qui répond aux tirs adverses. Avant le premier tir, chaque téléphone envoie une <strong>empreinte</strong> de sa flotte (une signature chiffrée qui ne la révèle pas). À la fin de la manche, les flottes sont dévoilées et chaque téléphone vérifie que celle de l'adversaire correspond à son empreinte et que toutes ses réponses étaient justes.</p>
    <p><a class="btn" href="#/">Retour</a></p>`;
}

// --- QR codes (bibliothèque chargée à la demande) ----------------------------------------------

let qrLib = null;
function chargerQr() {
  return (qrLib ??= new Promise((ok, ko) => {
    const script = document.createElement("script");
    script.src = "vendor/qrcode.min.js";
    script.onload = ok;
    script.onerror = ko;
    document.head.append(script);
  }));
}

function dessinerQr() {
  const zones = [...app.querySelectorAll("[data-qr]")];
  if (!zones.length) return;
  chargerQr()
    .then(() => {
      for (const zone of zones) {
        const qr = window.qrcode(0, "M");
        qr.addData(zone.dataset.qr);
        qr.make();
        zone.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      }
    })
    .catch(() => zones.forEach((zone) => (zone.textContent = "QR code indisponible.")));
}

// --- Accessibilité : annonces, erreurs, focus et saisies gardés d'un rendu à l'autre ---------------
// Chaque rendu remplace tout le contenu de <main> : le focus, les saisies et les annonces y survivent.
// Voir docs/accessibilite.md.

const zoneAnnonce = document.getElementById("annonce");
let annoncesEnAttente = [];
let minuteurAnnonce = null;
function annoncer(texte) {
  if (!texte) return;
  annoncesEnAttente.push(texte);
  clearTimeout(minuteurAnnonce);
  minuteurAnnonce = setTimeout(() => {
    const message = annoncesEnAttente.join(" ");
    annoncesEnAttente = [];
    zoneAnnonce.textContent = "";
    setTimeout(() => (zoneAnnonce.textContent = message), 50);
  }, 100);
}

function signalerErreur(champ, erreur, texte) {
  const decrit = (champ.getAttribute("aria-describedby") ?? "").split(/\s+/).filter((id) => id && id !== erreur.id);
  if (texte) {
    erreur.textContent = texte;
    decrit.push(erreur.id);
    champ.setAttribute("aria-invalid", "true");
    if (document.activeElement === champ) annoncer(texte);
    else champ.focus();
  } else {
    champ.removeAttribute("aria-invalid");
  }
  erreur.hidden = !texte;
  if (decrit.length) champ.setAttribute("aria-describedby", decrit.join(" "));
  else champ.removeAttribute("aria-describedby");
}

const actif = (e) => !e.disabled && e.getClientRects().length > 0;
const focalisables = () => [...app.querySelectorAll("a[href], button, input, textarea, select, summary")].filter(actif);

// Actions qui changent d'écran ou de phase : le focus repart du début du contenu.
const ACTIONS_DEBUT = new Set(["valider", "revanche"]);

function memoriserFocus() {
  const a = document.activeElement;
  if (!a || a === app || !app.contains(a)) return null;
  return { id: a.id, action: a.dataset.action, grille: a.dataset.grille, n: a.dataset.n, navire: a.dataset.id, href: a.getAttribute("href"), rang: focalisables().indexOf(a) };
}

function elementEquivalent(f) {
  if (f.id) return document.getElementById(f.id);
  if (f.href) return focalisables().find((e) => e.getAttribute("href") === f.href);
  if (ACTIONS_DEBUT.has(f.action)) return app;
  if (f.grille) return app.querySelector(`[data-grille="${CSS.escape(f.grille)}"][data-n="${CSS.escape(f.n)}"]`) ?? app.querySelector(".case[tabindex='0']");
  if (f.navire) return app.querySelector(`[data-action="choisir"][data-id="${CSS.escape(f.navire)}"]`);
  if (f.action) {
    const meme = app.querySelector(`[data-action="${CSS.escape(f.action)}"]`);
    if (meme && actif(meme)) return meme;
  }
  const liste = focalisables();
  return liste[Math.min(f.rang, liste.length - 1)];
}

function restaurerFocus(f) {
  (elementEquivalent(f) ?? app).focus({ preventScroll: true });
}

const memoriserSaisies = () =>
  [...app.querySelectorAll("input[id], textarea[id]")].filter((e) => (e.type === "checkbox" ? e.checked !== e.defaultChecked : e.value !== e.defaultValue)).map((e) => [e.id, e.type === "checkbox" ? e.checked : e.value]);
function restaurerSaisies(saisies) {
  for (const [id, valeur] of saisies) {
    const champ = document.getElementById(id);
    if (!champ || !app.contains(champ)) continue;
    if (champ.type === "checkbox") champ.checked = valeur;
    else champ.value = valeur;
  }
}

let textesAnnonces = new Map();
function annoncerChangements(memeEcran) {
  const textes = new Map([...app.querySelectorAll("[data-annonce]"), ...statutBarre.querySelectorAll("[data-annonce]")].map((e) => [e.dataset.annonce, (e.dataset.annonceTexte ?? e.textContent).replace(/[✓✕]/g, "").replace(/\s+/g, " ").trim()]));
  if (memeEcran) {
    for (const [cle, texte] of textes) if (texte && textesAnnonces.get(cle) !== texte) annoncer(/[.!?…]$/.test(texte) ? texte : `${texte}.`);
  }
  textesAnnonces = textes;
}

function ajusterCollants() {
  let bas = 0;
  for (const barre of app.querySelectorAll(".actions.collant")) {
    barre.classList.remove("libre");
    if (barre.offsetHeight > window.innerHeight * 0.3) barre.classList.add("libre");
    else bas = Math.max(bas, barre.offsetHeight);
  }
  const racine = document.documentElement.style;
  const maj = document.getElementById("maj");
  const hautMaj = maj && !maj.hidden ? maj.offsetHeight : 0;
  const hautBarre = document.querySelector(".barre")?.offsetHeight ?? 0;
  racine.setProperty("--hauteur-barre", `${hautBarre}px`);
  racine.setProperty("--marge-haut", `${hautBarre + hautMaj}px`);
  racine.setProperty("--marge-bas", `${bas}px`);
}
window.addEventListener("resize", ajusterCollants);

// Grilles au clavier : les flèches déplacent le focus de case en case, Début / Fin vers le bord de la ligne.
app.addEventListener("keydown", (e) => {
  const caseFocus = e.target.closest?.(".case[data-grille]");
  if (!caseFocus) return;
  const n = Number(caseFocus.dataset.n);
  const l = Math.floor(n / TAILLE);
  const c = n % TAILLE;
  const cible = { ArrowLeft: c > 0 ? n - 1 : n, ArrowRight: c < TAILLE - 1 ? n + 1 : n, ArrowUp: l > 0 ? n - TAILLE : n, ArrowDown: l < TAILLE - 1 ? n + TAILLE : n, Home: l * TAILLE, End: l * TAILLE + TAILLE - 1 }[e.key];
  if (cible === undefined) return;
  e.preventDefault();
  const suivante = app.querySelector(`.case[data-grille="${caseFocus.dataset.grille}"][data-n="${cible}"]`);
  if (!suivante) return;
  caseFocus.tabIndex = -1;
  suivante.tabIndex = 0;
  suivante.focus();
});
app.addEventListener("focusin", (e) => {
  const caseFocus = e.target.closest?.(".case[data-grille]");
  if (caseFocus) curseurs.set(caseFocus.dataset.grille, Number(caseFocus.dataset.n));
});

function titrePage(route) {
  const titre = app.querySelector("h1")?.textContent.replace(/\s+/g, " ").trim();
  return route && titre ? `${titre} · Board Meeting` : "Board Meeting";
}

// --- Routeur -----------------------------------------------------------------------------------

let derniereRoute = null;

// Quand le tour passe à ce joueur : petit carillon et vibration (en plus du voyant du poste de tir).
let etaitMonTour = null;
function signalerTour(memeEcran) {
  const poste = app.querySelector(".poste");
  const monTour = poste ? poste.dataset.peut === "1" : null;
  if (memeEcran && monTour && etaitMonTour === false) {
    aVous();
    vibrer([60, 60, 60]);
  }
  etaitMonTour = monTour;
}

function rendre() {
  if (rotation) {
    rendreDiffere = true;
    return;
  }
  const [, route = "", param = ""] = location.hash.split("/");
  const code = lireCode(param);
  const vues = {
    "": vueAccueil,
    nouvelle: vueNouvelle,
    hote: () => vueHote(code),
    rejoindre: () => (code ? vueInvite(code) : vueSaisieCode()),
    regles: vueRegles,
  };
  const html = (vues[route] ?? vueAccueil)();
  const meme = derniereRoute === location.hash;
  const ouverts = [...app.querySelectorAll("details")].map((d) => d.open);
  const defilement = window.scrollY;
  const titre = app.querySelector("h1")?.textContent;
  const focus = memoriserFocus();
  const saisies = memoriserSaisies();
  app.innerHTML = html;
  placerStatut();
  // Grilles et table de jeu : écran large sur ordinateur, pour voir les deux grilles côte à côte.
  app.classList.toggle("large", Boolean(app.querySelector(".grilles")));
  const memeEcran = meme && app.querySelector("h1")?.textContent === titre;
  if (meme) {
    app.querySelectorAll("details").forEach((d, i) => (d.open = ouverts[i] ?? d.open));
    window.scrollTo(0, defilement);
  }
  if (memeEcran) restaurerSaisies(saisies);
  document.title = titrePage(route);
  const poste = app.querySelector(".poste");
  if (poste) appliquerVisee(Number(poste.dataset.visee));
  dessinerQr();
  brancherFormulaires();
  ajusterCollants();
  if (!meme) app.focus({ preventScroll: true });
  else if (focus) memeEcran ? restaurerFocus(focus) : app.focus({ preventScroll: true });
  annoncerChangements(memeEcran);
  signalerTour(memeEcran);
  derniereRoute = location.hash;
}

// Boutons : un seul écouteur, l'action est dans data-action.
app.addEventListener("click", (e) => {
  const bouton = e.target.closest("[data-action]");
  if (!bouton || bouton.disabled) return;
  const code = lireCode(location.hash.split("/")[2]);
  if (!code) return;
  const action = bouton.dataset.action;
  if (action === "partager") return void partagerLien(code);
  const ctx = contexteJeu(code);
  if (!ctx) return;
  if (action === "tirer") return actionTir(bouton, code, ctx);
  if (["viser", "cran", "feu"].includes(action)) return actionVisee(action, bouton, code, ctx);
  if (action === "revanche" && ctx.role === "hote") {
    if (revanche(ctx.partie)) {
      apresChangementHote(ctx.partie);
      annoncer(`Manche ${ctx.partie.manche} : placez votre flotte.`);
      rendre();
    }
    return;
  }
  if (["choisir", "sens", "hasard", "effacer", "placer", "valider"].includes(action)) return actionPlacement(action, bouton, code, ctx);
});

// --- Son : bouton de la barre du haut, à gauche de « Règles » -------------------------------------

const boutonSon = document.getElementById("son");
function afficherSon() {
  const coupe = sonCoupe();
  boutonSon.classList.toggle("coupe", coupe);
  boutonSon.setAttribute("aria-label", coupe ? "Remettre le son" : "Couper le son");
  boutonSon.title = coupe ? "Remettre le son" : "Couper le son";
}
boutonSon.addEventListener("click", () => {
  couperSon(!sonCoupe());
  afficherSon();
  annoncer(sonCoupe() ? "Son coupé." : "Son remis.");
  if (!sonCoupe()) cliquet();
});
afficherSon();

// --- Nouvelle version du site --------------------------------------------------------------------

const bandeauMaj = document.getElementById("maj");
function montrerMaj() {
  if (!bandeauMaj.hidden) return;
  bandeauMaj.hidden = false;
  ajusterCollants();
}
document.getElementById("maj-recharger").addEventListener("click", () => location.reload());
document.getElementById("maj-plus-tard").addEventListener("click", () => {
  bandeauMaj.hidden = true;
  ajusterCollants();
  annoncer("Mise à jour reportée : elle se fera au prochain chargement de la page.");
});

if ("serviceWorker" in navigator && window.isSecureContext) {
  let dejaControlee = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (dejaControlee) montrerMaj();
    dejaControlee = true;
  });
  navigator.serviceWorker
    .register("sw.js")
    .then((enregistrement) => {
      const verifier = () => enregistrement.update().catch(() => {});
      document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && verifier());
      setInterval(verifier, 10 * 60 * 1000);
    })
    .catch(() => {});
}

window.addEventListener("hashchange", () => {
  erreurPlacement = "";
  partageFait = "";
  rendre();
});
rendre();
