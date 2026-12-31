// Computer-Gegner: verteilt die unbekannten Karten viele Male so, wie sie nach allem Gezeigten liegen könnten,
// spielt die Runde im Kopf zu Ende und nimmt, was im Schnitt die meisten Punkte bringt.
// Er kennt nur, was auch ein Mensch am Platz sehen würde.
import { farbe, istChef, istKaffee, wert } from "../regeln/karten.js";
import { erlaubt, gewinner } from "../regeln/stich.js";
import { punkteFuer, verboten } from "../regeln/spiel.js";
import { BIT, FACH, FELDER, Tisch } from "./rechner.js";

/**
 * proben: so viele Verteilungen spielt er durch. zutrauen: wie ernst er die Prognosen der anderen nimmt (0: gar nicht).
 * fehler: so weit (in Punkten) verschätzt er sich bei jeder Möglichkeit. So macht er Fehler, wo es knapp ist, aber keinen Unsinn.
 */
export const STAERKEN = {
  leicht: { proben: 40, zutrauen: 0, fehler: 9 },
  mittel: { proben: 150, zutrauen: 0.5, fehler: 3 },
  schwer: { proben: 1200, zutrauen: 1.5, fehler: 0 },
};

/** Alles, was der Spieler am Zug wissen darf */
export function sicht(S) {
  return {
    ich: S.dran, n: S.spieler.length, geber: S.geber, runde: S.runde, phase: S.phase, trumpf: S.trumpf, trumpfKarte: S.trumpfKarte,
    hand: S.spieler[S.dran].hand.slice(), staerke: S.spieler[S.dran].staerke, stich: S.stich.map((x) => ({ ...x })), gelegt: S.gelegt.slice(),
    blank: S.blank.map((b) => b.slice()), prognosen: S.spieler.map((s) => s.prognose), stiche: S.spieler.map((s) => s.stiche),
    uebrig: S.spieler.map((s) => s.hand.length), verboten: verboten(S),
  };
}

// An 11000 Prognosen des stärksten Computers angepasst: [Grundwert, Wert der Karte, Anteil verteilter Karten, Spielerzahl, Wert mal Anteil]
const TRUMPF = [2.01, 3.66, -0.95, -0.61, 0.39], NEBEN = [-4.45, 8.12, -0.92, -1.24, 2.5], OHNE = [-4.97, 10.88, -1.54, -1.09, 2.6];
/** Wie viele Stiche eine Karte im Schnitt wert ist */
function kartenwert(k, trumpf, n, runde) {
  if (istKaffee(k)) return 0.97;
  if (istChef(k)) return 0;
  const [a, b, c, d, e] = trumpf === null ? OHNE : farbe(k) === trumpf ? TRUMPF : NEBEN, w = wert(k) / 13, q = n * runde / 60;
  return 1 / (1 + Math.exp(-(a + b * w + c * q + d * n + e * w * q)));
}
/** Grobe Zahl der Stiche, die eine volle Hand wert ist */
export const schaetze = (hand, trumpf, n) => hand.reduce((a, k) => a + kartenwert(k, trumpf, n, hand.length), 0);

/** Wer hat welche Karte gelegt? Ergibt sich aus der Reihenfolge und den Regeln. */
function werLegte(v) {
  const { n } = v, wer = []; let dran = (v.geber + 1) % n;
  for (let i = 0; i < v.gelegt.length; i += n) {
    const stich = v.gelegt.slice(i, i + n);
    stich.forEach((_, j) => wer.push((dran + j) % n));
    if (stich.length === n) dran = (dran + gewinner(stich, v.trumpf)) % n;
  }
  return wer;
}

/** Zieht mögliche Verteilungen der unbekannten Karten. Eine folgt aus der anderen durch Tauschen, wahrscheinliche kommen öfter vor. */
class Verteiler {
  constructor(v, zutrauen, zufall) {
    this.v = v; this.zufall = zufall;
    const bekannt = new Set([...v.hand, ...v.gelegt]); if (v.trumpfKarte !== null) bekannt.add(v.trumpfKarte);
    this.frei = []; for (let k = 0; k < 60; k++) if (!bekannt.has(k)) this.frei.push(k);
    this.werte = this.frei.map((k) => kartenwert(k, v.trumpf, v.n, v.runde));
    // Was die Hände bisher schon wert waren, dazu die Prognose: Beides zusammen verrät, was noch darin steckt
    this.soll = v.prognosen.map((p) => p); this.summe = new Float64Array(v.n + 1);
    werLegte(v).forEach((p, i) => { this.summe[p] += kartenwert(v.gelegt[i], v.trumpf, v.n, v.runde); });
    this.gewicht = zutrauen / (2 * (0.5 + 0.07 * v.runde));
    this.beginne();
  }
  darf(i, p) { const f = farbe(this.frei[i]); return p === this.v.n || f === null || !this.v.blank[p][f]; }
  beginne() {
    const { v, frei, zufall } = this, m = frei.length;
    const plaetze = v.uebrig.map((u, i) => (i === v.ich ? 0 : u)); plaetze.push(m - plaetze.reduce((a, b) => a + b, 0));
    // Karten mit den wenigsten möglichen Plätzen zuerst. Geht es nicht auf, noch mal; zur Not ohne Rücksicht auf fehlende Abteilungen.
    for (let versuch = 0; ; versuch++) {
      const platz = plaetze.slice(), besitzer = this.besitzer = new Int8Array(m);
      const folge = frei.map((_, i) => [plaetze.reduce((a, z, p) => a + (z > 0 && this.darf(i, p) ? 1 : 0), 0) + zufall() * 0.9, i]).sort((a, b) => a[0] - b[0]);
      let geht = true;
      for (const [, i] of folge) {
        let summe = 0; for (let p = 0; p <= v.n; p++) if (versuch > 40 || this.darf(i, p)) summe += platz[p];
        if (!summe) { geht = false; break; }
        let x = zufall() * summe, p = 0; for (; p <= v.n; p++) { if (versuch <= 40 && !this.darf(i, p)) continue; x -= platz[p]; if (x < 0) break; }
        besitzer[i] = p; platz[p]--;
      }
      if (geht) break;
    }
    this.besitzer.forEach((p, i) => { this.summe[p] += this.werte[i]; });
    this.tausche(m * 12);
  }
  abstand(p, d) { const z = this.soll[p]; if (z === null || z === undefined) return 0; const a = this.summe[p] - z, b = a + d; return (b * b - a * a) * this.gewicht; }
  tausche(mal) {
    const { besitzer, werte, summe, zufall } = this, m = besitzer.length; if (m < 2) return;
    for (let t = 0; t < mal; t++) {
      const i = Math.floor(zufall() * m), j = Math.floor(zufall() * m), p = besitzer[i], q = besitzer[j];
      if (p === q || !this.darf(i, q) || !this.darf(j, p)) continue;
      const d = werte[j] - werte[i], kosten = this.abstand(p, d) + this.abstand(q, -d);
      if (kosten > 0 && zufall() > Math.exp(-kosten)) continue;
      besitzer[i] = q; besitzer[j] = p; summe[p] += d; summe[q] -= d;
    }
  }
  naechste() { this.tausche(this.frei.length); }
}

/** Spielt jede Möglichkeit in denselben Verteilungen durch und gibt die mittlere Wertung zurück. `setze` stellt den Tisch darauf ein und sagt, wer dran ist. */
function probiere(v, st, zufall, anzahl, setze, werte) {
  const { n, ich } = v, vt = new Verteiler(v, st.zutrauen, zufall), tisch = new Tisch(n, v.trumpf), wertung = new Float64Array(anzahl);
  const h = new Int32Array(n * FELDER), offen = new Tisch(n, v.trumpf);
  for (const x of v.stich) offen.lege(x.wer, FACH[x.karte], BIT[x.karte]);
  for (let p = 0; p < st.proben; p++) {
    if (p) vt.naechste();
    offen.h.fill(0); offen.rest.fill(0);
    for (const k of v.hand) offen.gib(ich, FACH[k], BIT[k]);
    for (let i = 0; i < vt.frei.length; i++) if (vt.besitzer[i] < n) offen.gib(vt.besitzer[i], FACH[vt.frei[i]], BIT[vt.frei[i]]);
    h.set(offen.h);
    for (let i = 0; i < anzahl; i++) {
      tisch.h.set(h); tisch.rest.set(offen.rest);
      for (let j = 0; j < n; j++) { tisch.stiche[j] = v.stiche[j]; tisch.ziele[j] = v.prognosen[j] ?? Math.round(vt.summe[j]); }
      tisch.zahl = offen.zahl; tisch.gefordert = offen.gefordert; tisch.wer = offen.wer; tisch.fach = offen.fach; tisch.wert = offen.wert;
      tisch.spieleAus(setze(tisch, i));
      wertung[i] += werte(tisch, i);
    }
  }
  return Array.from(wertung, (x) => x / st.proben + (st.fehler ? st.fehler * normal(zufall) : 0));
}
const normal = (zufall) => Math.sqrt(-2 * Math.log(1 - zufall())) * Math.cos(2 * Math.PI * zufall());
const bester = (liste, wertung) => liste[wertung.indexOf(Math.max(...wertung))];

export function denkePrognose(v, zufall = Math.random, st = STAERKEN[v.staerke]) {
  const grob = schaetze(v.hand, v.trumpf, v.n), moeglich = [];
  for (let z = Math.max(0, Math.floor(grob) - 2); z <= Math.min(v.runde, Math.ceil(grob) + 2); z++) if (z !== v.verboten) moeglich.push(z);
  return bester(moeglich, probiere(v, st, zufall, moeglich.length, (t, i) => { t.ziele[v.ich] = moeglich[i]; return (v.geber + 1) % v.n; }, (t, i) => punkteFuer(moeglich[i], t.stiche[v.ich])));
}

export function denkeKarte(v, zufall = Math.random, st = STAERKEN[v.staerke]) {
  const zuege = erlaubt(v.hand, v.stich.map((x) => x.karte)).filter((k, i, a) => k < 52 || a.findIndex((x) => FACH[x] === FACH[k]) === i); // Chefs und Kaffeemaschinen sind untereinander gleich
  if (zuege.length === 1) return zuege[0];
  const { ich, n } = v;
  return bester(zuege, probiere(v, st, zufall, zuege.length,
    (t, i) => { const f = FACH[zuege[i]], w = BIT[zuege[i]]; t.nimm(ich, f, w); t.lege(ich, f, w); return (ich + 1) % n; },
    (t) => { let andere = 0; for (let j = 0; j < n; j++) if (j !== ich) andere += punkteFuer(v.prognosen[j], t.stiche[j]); return punkteFuer(v.prognosen[ich], t.stiche[ich]) - andere / (n - 1) * 0.25; }));
}

/** Trumpf, der die eigene Hand am stärksten macht */
export function denkeTrumpf(v) {
  const w = [0, 1, 2, 3].map((f) => schaetze(v.hand, f, v.n) + v.hand.filter((k) => farbe(k) === f).length * 0.05);
  return w.indexOf(Math.max(...w));
}

const zug = (v, zufall, st) => (v.phase === "trumpf" ? denkeTrumpf(v) : v.phase === "prognose" ? denkePrognose(v, zufall, st) : denkeKarte(v, zufall, st));
export const denke = (v, zufall = Math.random) => zug(v, zufall);

/** Kommt mit ganz wenig Rechenzeit aus: springt auf dem Server ein, wenn kein Handy rechnen kann */
const NOTFALL = { proben: 25, zutrauen: 1, fehler: 0 };
export const schnell = (v, zufall = Math.random) => zug(v, zufall, NOTFALL);
