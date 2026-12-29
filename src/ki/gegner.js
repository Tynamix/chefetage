// Computer-Gegner: verteilt die unbekannten Karten viele Male zufällig, spielt die Runde im Kopf zu Ende
// und nimmt, was im Schnitt die meisten Punkte bringt. Er kennt nur, was auch ein Mensch am Platz sehen würde.
import { farbe, istChef, istKaffee, wert } from "../regeln/karten.js";
import { erlaubt, gewinner } from "../regeln/stich.js";
import { punkteFuer, verboten } from "../regeln/spiel.js";

export const STAERKEN = { leicht: { proben: 5, patzer: 0.22 }, mittel: { proben: 30, patzer: 0.04 }, schwer: { proben: 130, patzer: 0 } };

/** Alles, was der Spieler am Zug wissen darf */
export function sicht(S) {
  return {
    ich: S.dran, n: S.spieler.length, geber: S.geber, runde: S.runde, phase: S.phase, trumpf: S.trumpf, trumpfKarte: S.trumpfKarte,
    hand: S.spieler[S.dran].hand.slice(), staerke: S.spieler[S.dran].staerke, stich: S.stich.map((x) => ({ ...x })), gelegt: S.gelegt.slice(),
    blank: S.blank.map((b) => b.slice()), prognosen: S.spieler.map((s) => s.prognose), stiche: S.spieler.map((s) => s.stiche),
    uebrig: S.spieler.map((s) => s.hand.length), verboten: verboten(S),
  };
}

const kraft = (k, trumpf) => (istKaffee(k) ? 100 : istChef(k) ? 0 : wert(k) + (farbe(k) === trumpf ? 20 : 0));

/** Grobe Zahl der Stiche, die eine Hand wert ist */
export function schaetze(hand, trumpf, n) {
  const jeFarbe = [0, 0, 0, 0];
  for (const k of hand) if (k < 52) jeFarbe[farbe(k)]++;
  let summe = 0;
  for (const k of hand) {
    if (istKaffee(k)) summe += 0.97;
    else if (istChef(k)) continue;
    else if (farbe(k) === trumpf) summe += Math.min(0.95, 0.28 + wert(k) * 0.052 - n * 0.02);
    else summe += Math.max(0, Math.pow(wert(k) / 13, 2.6 + n * 0.45) * (trumpf === null ? 0.95 : 0.78) - Math.max(0, jeFarbe[farbe(k)] - 3) * 0.06);
  }
  return summe;
}

/** Schneller Zug nach Faustregeln, für das Durchspielen im Kopf */
function faustzug(hand, stich, trumpf, fehlt, spielerZahl) {
  const zuege = erlaubt(hand, stich);
  if (zuege.length === 1) return zuege[0];
  zuege.sort((a, b) => kraft(a, trumpf) - kraft(b, trumpf));
  if (!stich.length) {
    if (fehlt > 0) return zuege[zuege.length - 1];
    return zuege.find((k) => !istChef(k)) ?? zuege[0];
  }
  const siegt = (k) => gewinner([...stich, k], trumpf) === stich.length;
  if (fehlt > 0) {
    const gut = zuege.filter(siegt);
    if (!gut.length) return zuege[0];
    return stich.length === spielerZahl - 1 ? gut[0] : gut[gut.length - 1];
  }
  const schlecht = zuege.filter((k) => !siegt(k));
  return schlecht.length ? schlecht[schlecht.length - 1] : zuege[zuege.length - 1];
}

/** Verteilt die unbekannten Karten passend zu dem, was die anderen schon gezeigt haben */
function verteile(v, zufall) {
  const bekannt = new Set([...v.hand, ...v.gelegt]);
  if (v.trumpfKarte !== null) bekannt.add(v.trumpfKarte);
  const frei = [];
  for (let k = 0; k < 60; k++) if (!bekannt.has(k)) frei.push(k);
  for (let versuch = 0; ; versuch++) {
    for (let i = frei.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [frei[i], frei[j]] = [frei[j], frei[i]]; }
    const rest = frei.slice(), haende = Array.from({ length: v.n }, () => []);
    haende[v.ich] = v.hand.slice();
    let geht = true;
    // Wer am wenigsten Auswahl hat, bekommt zuerst
    const folge = v.blank.map((b, i) => [b.filter(Boolean).length, i]).filter(([, i]) => i !== v.ich).sort((a, b) => b[0] - a[0]);
    for (const [, i] of folge) {
      for (let j = rest.length - 1; j >= 0 && haende[i].length < v.uebrig[i]; j--) {
        const f = farbe(rest[j]);
        if (versuch < 6 && f !== null && v.blank[i][f]) continue;
        haende[i].push(rest[j]);
        rest[j] = rest[rest.length - 1]; rest.pop();
      }
      if (haende[i].length < v.uebrig[i]) geht = false;
    }
    if (geht) return haende;
  }
}

/** Spielt die Runde zu Ende und gibt die Stiche je Spieler zurück */
function spieleAus(haende, ziele, stiche, stich, dran, trumpf) {
  const n = haende.length;
  stiche = stiche.slice();
  let karten = stich.map((x) => x.karte), wer = stich.map((x) => x.wer);
  for (;;) {
    if (karten.length === n) {
      dran = wer[gewinner(karten, trumpf)];
      stiche[dran]++;
      karten = []; wer = [];
    }
    const hand = haende[dran];
    if (!hand.length) return stiche;
    const k = faustzug(hand, karten, trumpf, ziele[dran] - stiche[dran], n);
    hand.splice(hand.indexOf(k), 1);
    karten.push(k); wer.push(dran);
    dran = (dran + 1) % n;
  }
}

export function denkePrognose(v, zufall = Math.random) {
  const st = STAERKEN[v.staerke], grob = schaetze(v.hand, v.trumpf, v.n);
  const moeglich = [];
  for (let z = Math.max(0, Math.floor(grob) - 1); z <= Math.min(v.runde, Math.ceil(grob) + 1); z++) if (z !== v.verboten) moeglich.push(z);
  if (!moeglich.length) moeglich.push(v.verboten === 0 ? 1 : v.verboten - 1);
  const wertung = moeglich.map(() => 0);
  for (let p = 0; p < st.proben; p++) {
    const haende = verteile(v, zufall);
    const ziele = v.prognosen.map((x, i) => x ?? Math.round(schaetze(haende[i], v.trumpf, v.n)));
    moeglich.forEach((z, i) => {
      ziele[v.ich] = z;
      const e = spieleAus(haende.map((h) => h.slice()), ziele, v.stiche, [], (v.geber + 1) % v.n, v.trumpf);
      wertung[i] += punkteFuer(z, e[v.ich]);
    });
  }
  let zahl = moeglich[wertung.indexOf(Math.max(...wertung))];
  if (zufall() < st.patzer) { const x = zahl + (zufall() < 0.5 ? 1 : -1); if (x >= 0 && x <= v.runde && x !== v.verboten) zahl = x; }
  return zahl;
}

export function denkeKarte(v, zufall = Math.random) {
  const st = STAERKEN[v.staerke], offen = v.stich.map((x) => x.karte), zuege = erlaubt(v.hand, offen);
  if (zuege.length === 1) return zuege[0];
  if (zufall() < st.patzer) return zuege[Math.floor(zufall() * zuege.length)];
  const wertung = zuege.map(() => 0);
  for (let p = 0; p < st.proben; p++) {
    const haende = verteile(v, zufall);
    zuege.forEach((k, i) => {
      const h = haende.map((x) => x.slice());
      h[v.ich].splice(h[v.ich].indexOf(k), 1);
      const e = spieleAus(h, v.prognosen, v.stiche, [...v.stich, { wer: v.ich, karte: k }], (v.ich + 1) % v.n, v.trumpf);
      const punkte = e.map((s, j) => punkteFuer(v.prognosen[j], s));
      const andere = (punkte.reduce((a, b) => a + b, 0) - punkte[v.ich]) / (v.n - 1);
      wertung[i] += punkte[v.ich] - andere * 0.25;
    });
  }
  return zuege[wertung.indexOf(Math.max(...wertung))];
}

/** Trumpf, der die eigene Hand am stärksten macht */
export function denkeTrumpf(v) {
  const w = [0, 1, 2, 3].map((f) => schaetze(v.hand, f, v.n) + v.hand.filter((k) => farbe(k) === f).length * 0.05);
  return w.indexOf(Math.max(...w));
}

export const denke = (v, zufall = Math.random) => (v.phase === "trumpf" ? denkeTrumpf(v) : v.phase === "prognose" ? denkePrognose(v, zufall) : denkeKarte(v, zufall));

/** Zug nach Faustregeln, fast ohne Rechenzeit: springt auf dem Server ein, wenn kein Handy rechnen kann */
export function schnell(v) {
  if (v.phase === "trumpf") return denkeTrumpf(v);
  if (v.phase === "spielen") return faustzug(v.hand, v.stich.map((x) => x.karte), v.trumpf, v.prognosen[v.ich] - v.stiche[v.ich], v.n);
  const z = Math.min(v.runde, Math.round(schaetze(v.hand, v.trumpf, v.n)));
  return z !== v.verboten ? z : z > 0 ? z - 1 : 1;
}
