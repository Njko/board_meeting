// Bruitages synthétisés avec Web Audio (aucun fichier son, rien à télécharger) : cliquet des
// manivelles, « boum » du canon et carillon quand c'est à vous. Le son se coupe avec le bouton de la barre du haut ; le choix
// est gardé dans localStorage (« board:son » : "coupe" ou absent).

const CLE = "board:son";
let contexte = null;
let bruitBlanc = null;

export function sonCoupe() {
  try {
    return localStorage.getItem(CLE) === "coupe";
  } catch {
    return false;
  }
}

export function couperSon(coupe) {
  try {
    if (coupe) localStorage.setItem(CLE, "coupe");
    else localStorage.removeItem(CLE);
  } catch {
    // le choix vaut pour cette page seulement
  }
  if (coupe) contexte?.suspend?.().catch(() => {});
}

// À appeler dans un geste (pointerdown, clic) : les navigateurs n'ouvrent le son qu'à ce moment-là.
export function reveillerSon() {
  if (sonCoupe()) return null;
  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Ctx) return null;
  try {
    contexte ??= new Ctx();
    if (contexte.state === "suspended") contexte.resume().catch(() => {});
  } catch {
    return null;
  }
  return contexte;
}

function bruit(ctx) {
  if (bruitBlanc) return bruitBlanc;
  bruitBlanc = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = bruitBlanc.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return bruitBlanc;
}

function enveloppe(ctx, debut, crete, duree) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(crete, debut);
  g.gain.exponentialRampToValueAtTime(0.001, debut + duree);
  g.connect(ctx.destination);
  return g;
}

// Cliquet : un claquement sec et métallique, à chaque cran.
export function cliquet() {
  const ctx = reveillerSon();
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = bruit(ctx);
  const filtre = ctx.createBiquadFilter();
  filtre.type = "bandpass";
  filtre.frequency.value = 3200;
  filtre.Q.value = 3;
  src.connect(filtre).connect(enveloppe(ctx, t, 0.5, 0.035));
  src.start(t, Math.random(), 0.04);
  const osc = ctx.createOscillator();
  osc.type = "square";
  osc.frequency.value = 1400;
  osc.connect(enveloppe(ctx, t, 0.06, 0.02));
  osc.start(t);
  osc.stop(t + 0.03);
}

// Boum : détonation (bruit filtré qui s'assourdit) et grondement grave qui descend.
export function boum() {
  const ctx = reveillerSon();
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = bruit(ctx);
  const filtre = ctx.createBiquadFilter();
  filtre.type = "lowpass";
  filtre.frequency.setValueAtTime(1800, t);
  filtre.frequency.exponentialRampToValueAtTime(90, t + 1);
  src.connect(filtre).connect(enveloppe(ctx, t, 1, 1.2));
  src.start(t, 0, 1.3);
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(120, t);
  osc.frequency.exponentialRampToValueAtTime(35, t + 0.6);
  osc.connect(enveloppe(ctx, t, 0.9, 0.7));
  osc.start(t);
  osc.stop(t + 0.75);
}

// À vous : deux notes de cloche de bord, quand le tour revient à ce joueur.
export function aVous() {
  const ctx = reveillerSon();
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const [decalage, frequence] of [[0, 988], [0.16, 1319]]) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = frequence;
    osc.connect(enveloppe(ctx, t + decalage, 0.25, 0.6));
    osc.start(t + decalage);
    osc.stop(t + decalage + 0.65);
  }
}
