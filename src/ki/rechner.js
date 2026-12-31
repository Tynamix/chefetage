// Rechenkern der Computer-Gegner: spielt eine Runde mit angenommenen Händen sehr schnell zu Ende.
// Je Spieler sechs Zahlen: vier Bitmasken für die Abteilungen (Bit 0 = Wert 1), dann die Anzahl Chefs und Kaffeemaschinen.
import { farbe, istChef, istKaffee, wert } from "../regeln/karten.js";

export const CHEF = 4, KAFFEE = 5, FELDER = 6;
/** Fach und Wert (0 bis 12) jeder Karte */
export const FACH = Int8Array.from({ length: 60 }, (_, k) => (istKaffee(k) ? KAFFEE : istChef(k) ? CHEF : farbe(k)));
export const BIT = Int8Array.from({ length: 60 }, (_, k) => (k < 52 ? wert(k) - 1 : 0));

const hoechste = (m) => 31 - Math.clz32(m), tiefste = (m) => 31 - Math.clz32(m & -m), ueber = (w) => 0x1fff & ~((2 << w) - 1);
const zaehle = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };

export class Tisch {
  constructor(n, trumpf) {
    this.n = n; this.trumpf = trumpf ?? -1;
    this.h = new Int32Array(n * FELDER); this.ziele = new Int8Array(n); this.stiche = new Int8Array(n); this.rest = new Int8Array(n);
    this.leere();
  }
  /** Neuer Stich */
  leere() { this.zahl = 0; this.gefordert = -1; this.wer = -1; this.fach = CHEF; this.wert = 0; }
  gib(p, fach, w) { if (fach < 4) this.h[p * FELDER + fach] |= 1 << w; else this.h[p * FELDER + fach]++; this.rest[p]++; }

  /** Schlüge diese Karte die bisher beste im Stich? */
  sticht(fach, w) {
    if (this.fach === KAFFEE) return false;
    if (fach === KAFFEE || this.wer < 0) return true;
    if (fach === CHEF) return false;
    if (this.fach === CHEF) return true;
    return fach === this.fach ? w > this.wert : fach === this.trumpf;
  }
  lege(p, fach, w) {
    if (this.sticht(fach, w)) { this.wer = p; this.fach = fach; this.wert = w; }
    if (this.gefordert < 0 && fach !== CHEF) this.gefordert = fach; // KAFFEE heißt hier: freie Wahl
    this.zahl++;
  }
  nimm(p, fach, w) { if (fach < 4) this.h[p * FELDER + fach] &= ~(1 << w); else this.h[p * FELDER + fach]--; this.rest[p]--; }

  /** Spielt zu Ende. Danach stehen die Stiche in `stiche`. */
  spieleAus(dran) {
    const { n } = this;
    for (;;) {
      if (this.zahl === n) { dran = this.wer; this.stiche[dran]++; this.leere(); }
      if (!this.rest[dran]) return;
      const z = this.zahl ? this.folge(dran) : this.eroeffne(dran), fach = z >> 4, w = z & 15;
      this.nimm(dran, fach, w); this.lege(dran, fach, w);
      dran = dran + 1 === n ? 0 : dran + 1;
    }
  }
  /** Karten einer Abteilung bei den anderen */
  fremd(p, f) { let m = 0; for (let i = 0; i < this.n; i++) if (i !== p) m |= this.h[i * FELDER + f]; return m; }

  /** Faustregel für die erste Karte im Stich */
  eroeffne(p) {
    const { h, trumpf } = this, o = p * FELDER, fehlt = this.ziele[p] - this.stiche[p];
    if (fehlt > 0) {
      if (fehlt >= this.rest[p] && h[o + KAFFEE]) return KAFFEE << 4;
      // Sichere Stiche zuerst, solange die anderen noch bedienen müssen
      let beste = -1, wieviel = 0;
      for (let f = 0; f < 4; f++) {
        const m = h[o + f]; if (!m) continue;
        const w = hoechste(m), a = this.fremd(p, f);
        if (a & ueber(w)) continue;
        const g = f === trumpf ? 1 : 2 + zaehle(a);
        if (g > wieviel) { wieviel = g; beste = f << 4 | w; }
      }
      if (beste >= 0) return beste;
      if (h[o + KAFFEE] && h[o + KAFFEE] >= fehlt && this.rest[p] <= fehlt + 1) return KAFFEE << 4;
      // Sonst Trumpf ziehen, wenn viel davon da ist, oder die Karte mit den wenigsten höheren
      let gut = 99;
      for (let f = 0; f < 4; f++) {
        const m = h[o + f]; if (!m) continue;
        const w = hoechste(m), g = zaehle(this.fremd(p, f) & ueber(w)) + (f === trumpf ? 0.5 : 0);
        if (g < gut) { gut = g; beste = f << 4 | w; }
      }
      if (beste >= 0) return beste;
      return (h[o + KAFFEE] ? KAFFEE : CHEF) << 4;
    }
    // Nichts mehr gewinnen: die Karte, über der bei den anderen am meisten liegt
    let beste = -1, viel = -1;
    for (let f = 0; f < 4; f++) {
      const m = h[o + f]; if (!m) continue;
      const w = tiefste(m), g = zaehle(this.fremd(p, f) & ueber(w)) - (f === trumpf ? 0.5 : 0);
      if (g > viel) { viel = g; beste = f << 4 | w; }
    }
    if (h[o + CHEF] && viel < 3) return CHEF << 4;
    return beste >= 0 ? beste : (h[o + CHEF] ? CHEF : KAFFEE) << 4;
  }

  /** Faustregel für alle weiteren Karten */
  folge(p) {
    const { h, trumpf } = this, o = p * FELDER, fehlt = this.ziele[p] - this.stiche[p], letzter = this.zahl === this.n - 1;
    const g = this.gefordert, muss = g >= 0 && g < 4 && h[o + g] !== 0, von = muss ? g : 0, bis = muss ? g : 3;
    if (fehlt > 0 && this.fach !== KAFFEE) {
      // Womit ginge es? Zuletzt reicht die kleinste, vorher muss sie voraussichtlich halten.
      let beste = -1, preis = 1e9;
      for (let f = von; f <= bis; f++) {
        let m = h[o + f]; if (!m) continue;
        if (this.fach < 4) { if (f === this.fach) m &= ueber(this.wert); else if (f !== trumpf) continue; }
        if (!m) continue;
        let w, k;
        if (letzter) { w = tiefste(m); k = w + (f === trumpf ? 13 : 0); }
        else {
          const a = this.fremd(p, f); w = hoechste(m);
          const drueber = zaehle(a & ueber(w));
          if (drueber > 2 && fehlt < this.rest[p]) continue;
          if (f === trumpf && f !== g) w = tiefste(m);
          else if (!drueber) { while (m & (1 << (w - 1)) && w > 0) w--; } // von einer Folge die kleinste
          k = drueber * 20 + (f === trumpf ? 13 : 0) + w;
        }
        if (k < preis) { preis = k; beste = f << 4 | w; }
      }
      if (beste >= 0) return beste;
      if (h[o + KAFFEE] && (h[o + KAFFEE] + 1 >= this.rest[p] || fehlt >= h[o + KAFFEE] + 1 || letzter)) return KAFFEE << 4;
    }
    if (fehlt > 0) {
      // Stich verloren geben: das Wertloseste weg
      let beste = -1, preis = 1e9;
      for (let f = von; f <= bis; f++) {
        const m = h[o + f]; if (!m) continue;
        const w = tiefste(m); if (this.sticht(f, w) && h[o + CHEF]) continue;
        const k = w + (f === trumpf ? 20 : 0); if (k < preis) { preis = k; beste = f << 4 | w; }
      }
      if (h[o + CHEF] && preis > 6) return CHEF << 4;
      return beste >= 0 ? beste : (h[o + CHEF] ? CHEF : KAFFEE) << 4;
    }
    // Stich vermeiden und dabei die gefährlichste Karte loswerden
    if (this.fach === KAFFEE && h[o + KAFFEE]) return KAFFEE << 4;
    let beste = -1, wert = -1, klein = -1, preis = 1e9, gross = -1, hoch = -1;
    for (let f = von; f <= bis; f++) {
      const m = h[o + f]; if (!m) continue;
      let unter = m;
      if (this.fach === CHEF || this.wer < 0) unter = 0;
      else if (f === this.fach) unter = m & ~ueber(this.wert);
      else if (f === trumpf && this.fach < 4) unter = 0;
      const t = f === trumpf ? 13 : 0;
      if (unter) { const w = hoechste(unter), k = w + t + (zaehle(m) === 1 ? 1.5 : 0); if (k > wert) { wert = k; beste = f << 4 | w; } }
      if (m !== unter) { const a = m & ~unter, w = tiefste(a), q = hoechste(a); if (w + t < preis) { preis = w + t; klein = f << 4 | w; } if (q + t > hoch) { hoch = q + t; gross = f << 4 | q; } }
    }
    if (beste >= 0) return beste;
    if (h[o + CHEF]) return CHEF << 4;
    if (klein < 0) return KAFFEE << 4;
    return letzter ? gross : klein;
  }
}
