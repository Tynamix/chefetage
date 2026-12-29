// Ein Raum im Internetspiel: wer dabei ist, was erlaubt ist, wer welche Karten sehen darf.
// Kennt weder Cloudflare noch Netzwerk. `d` ist reines JSON und überlebt jeden Neustart.
import * as R from "../src/regeln/spiel.js";
import { KOLLEGEN } from "../src/regeln/karten.js";
import { schnell, sicht, STAERKEN } from "../src/ki/gegner.js";

/** Millisekunden */
export const FRIST = {
  rechnen: 6000, // so lange darf ein Handy für einen Computer-Gegner nachdenken
  vertreten: 45000, // dann spielt der Computer für jemanden ohne Verbindung
  leitung: 90000, // dann bekommt jemand anderes die Leitung im Warteraum
  pruefen: 60000, // so oft wird nachgesehen, ob alle noch da sind
  loeschen: 24 * 3600e3,
};
const MAX = 6;

export const neuerRaum = (code, jetzt) => ({ version: 1, code, plaetze: [], naechste: 1, leitung: null, staerke: "mittel", reibung: false, laeuft: false, partie: 0, nr: 0, S: null, bereit: [], rechnet: null, frist: null, zuletzt: jetzt });

/** Der Spielstand, wie ihn Platz `ich` sehen darf: von fremden Händen nur die Anzahl der Karten */
export const verdeckt = (S, ich) => ({ ...S, spieler: S.spieler.map((s, i) => (i === ich ? s : { ...s, hand: s.hand.map(() => null) })) });

const sauber = (name) => (typeof name === "string" ? name.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 12).trim() : "");

export class Raum {
  /** @param {{sende: (id: number, m: object) => void, jetzt?: () => number, zufall?: () => number}} o */
  constructor(d, { sende, jetzt = Date.now, zufall = Math.random }) { this.d = d; this.sende = sende; this.jetzt = jetzt; this.zufall = zufall; }

  get menschen() { return this.d.plaetze.filter((p) => p.typ === "mensch"); }
  get anwesend() { return this.menschen.filter((p) => p.da); }
  platz(id) { return this.d.plaetze.find((p) => p.id === id); }
  get leer() { return !this.menschen.length; }
  alle(m) { for (const p of this.anwesend) this.sende(p.id, typeof m === "function" ? m(p) : m); }

  // ---------- Kommen und gehen ----------

  /** Wer denselben Link in einem anderen Browser öffnet, hat einen neuen Schlüssel: Dann zählt der Name, aber nur solange der Platz verwaist ist. */
  verwaist(name) { return this.menschen.find((x) => !x.da && x.name.toLowerCase() === name.toLowerCase()); }
  /** Welche Nummer bekäme jemand mit diesem Schlüssel und Namen? Damit steht die Leitung, bevor die erste Nachricht rausgeht. */
  nummer(schluessel, name) { return (this.d.plaetze.find((x) => x.schluessel === schluessel) || this.verwaist(sauber(name)))?.id ?? this.d.naechste; }
  /** @returns {{id: number} | {fehler: "name"|"laeuft"|"voll"}} */
  trittBei(schluessel, name) {
    const { d } = this; name = sauber(name);
    let p = d.plaetze.find((x) => x.schluessel === schluessel) || this.verwaist(name);
    if (!p) {
      if (d.laeuft) return { fehler: "laeuft" };
      if (d.plaetze.length >= MAX) return { fehler: "voll" };
      if (!name) return { fehler: "name" };
      p = { id: d.naechste++, typ: "mensch", name: this.freierName(name) };
      d.plaetze.push(p); d.leitung ??= p.id;
    }
    p.schluessel = schluessel;
    this.kommt(p.id);
    return { id: p.id };
  }
  freierName(name, ausser) {
    const da = (n) => this.d.plaetze.some((p) => p.id !== ausser && p.name.toLowerCase() === n.toLowerCase());
    if (!da(name)) return name;
    for (let i = 2; ; i++) { const n = `${name.slice(0, 10)} ${i}`; if (!da(n)) return n; }
  }
  kommt(id) {
    const p = this.platz(id); if (!p) return;
    p.da = true; p.vertreten = false; p.seit = this.jetzt();
    this.melde(); if (this.d.laeuft) this.schickeStand(p);
    this.treibe();
  }
  /** Verbindung weg oder Handy gesperrt */
  geht(id) {
    const p = this.platz(id); if (!p || !p.da) return;
    p.da = false; p.seit = this.jetzt();
    this.melde(); this.treibe();
  }
  /** Mit Absicht verlassen: sofort Platz machen */
  verlaesst(id) {
    const { d } = this, p = this.platz(id); if (!p) return;
    p.da = false; p.seit = this.jetzt();
    if (d.laeuft) p.vertreten = true;
    else { d.plaetze = d.plaetze.filter((x) => x !== p); if (d.leitung === id) d.leitung = (this.anwesend[0] || this.menschen[0])?.id ?? null; }
    this.melde(); this.treibe();
  }

  // ---------- Nachrichten vom Handy ----------

  nachricht(id, m) {
    const { d } = this, p = this.platz(id); if (!p) return;
    const leitet = d.leitung === id && !d.laeuft;
    switch (m.t) {
      case "da": this.kommt(id); return;
      case "weg": this.geht(id); return;
      case "tschuess": this.verlaesst(id); return;
      case "name": { const n = sauber(m.name); if (d.laeuft || !n) return; p.name = this.freierName(n, id); break; }
      case "computer": if (!leitet || d.plaetze.length >= MAX) return; d.plaetze.push({ id: d.naechste++, typ: "computer", name: KOLLEGEN.find((k) => this.freierName(k) === k) }); break;
      case "raus": if (!leitet || m.id === id || !this.platz(m.id)) return; if (this.platz(m.id).da) this.sende(m.id, { t: "fehler", art: "raus" }); d.plaetze = d.plaetze.filter((x) => x.id !== m.id); break;
      case "regeln": if (!leitet) return; if (Object.hasOwn(STAERKEN, m.staerke)) d.staerke = m.staerke; if (typeof m.reibung === "boolean") d.reibung = m.reibung; break;
      case "start": if (leitet) this.beginne(Object.hasOwn(R.LAENGEN, m.laenge) ? m.laenge : "voll"); return;
      case "zug": this.zug(p, m); return;
      case "rechnung": if (d.laeuft && d.rechnet?.nr === m.nr && d.rechnet.helfer === id) { if (!this.spiele(m.antwort)) this.spiele(schnell(sicht(d.S))); this.treibe(); } return;
      case "stand": if (d.laeuft) this.schickeStand(p, { zwingend: true }); return;
      case "weiter": if (d.laeuft && d.S.phase === "abrechnung" && !d.bereit.includes(id)) { d.bereit.push(id); this.treibe(); } return;
      default: return;
    }
    this.melde();
  }
  zug(p, m) {
    const { d } = this;
    const dran = d.laeuft && ["trumpf", "prognose", "spielen"].includes(d.S.phase) && d.plaetze[d.S.dran] === p;
    // Zu spät, doppelt oder verboten: Das Handy bekommt den echten Stand und fängt sich wieder
    if (!dran || m.nr !== d.nr + 1 || !this.spiele(m.antwort)) { if (d.laeuft) this.schickeStand(p, { zwingend: true }); return; }
    this.treibe();
  }

  // ---------- Partie ----------

  beginne(laenge) {
    const { d } = this, n = d.plaetze.length; if (n < 3 || n > MAX) return;
    d.laeuft = true; d.partie++; d.nr++; d.bereit = []; d.rechnet = null;
    for (const p of d.plaetze) p.vertreten = false;
    d.S = R.neuesSpiel({ laenge, reibung: d.reibung, spieler: d.plaetze.map((p) => ({ name: p.name, typ: p.typ, staerke: d.staerke })) }, this.zufall);
    this.melde(); for (const p of this.anwesend) this.schickeStand(p, { neu: true });
    this.treibe();
  }
  spiele(antwort) {
    const { d } = this, { S } = d, wer = S.dran;
    const e = S.phase === "trumpf" ? R.waehleTrumpf(S, antwort) : S.phase === "prognose" ? R.sagePrognose(S, antwort) : R.spieleKarte(S, antwort);
    if (!e.ok) return false;
    d.nr++; d.rechnet = null; d.zuletzt = this.jetzt();
    this.alle({ t: "zug", nr: d.nr, wer, antwort });
    if (S.phase === "stich") R.raeumeAb(S);
    if (S.phase === "ende") { d.laeuft = false; this.melde(); }
    return true;
  }
  /** Bringt die Partie bis zu dem Punkt, an dem jemand gefragt ist, und merkt sich, wann nachzusehen ist */
  treibe() {
    const { d } = this, bald = (art, bis) => { d.frist = { art, bis }; }, t = this.jetzt();
    for (;;) {
      d.frist = null;
      if (!this.anwesend.length) { d.rechnet = null; return; } // niemand schaut zu: Pause
      if (!d.laeuft) { const l = this.platz(d.leitung); if (l && !l.da) bald("leitung", l.seit + FRIST.leitung); return; }
      const { S } = d;
      if (S.phase === "abrechnung") {
        const wartet = this.anwesend.filter((p) => !d.bereit.includes(p.id));
        if (wartet.length) { this.alle({ t: "wartet", auf: wartet.map((p) => d.plaetze.indexOf(p)) }); bald("pruefen", t + FRIST.pruefen); return; }
        R.neueRunde(S, this.zufall); d.nr++; d.bereit = [];
        for (const p of this.anwesend) this.schickeStand(p, { neu: true });
        continue;
      }
      const p = d.plaetze[S.dran];
      if (p.typ === "mensch" && !p.vertreten) {
        if (p.da) bald("pruefen", t + FRIST.pruefen); else bald("vertreten", p.seit + FRIST.vertreten);
        return;
      }
      // Für abwesende Menschen rechnet der Server selbst: Ihre Karten gehen kein anderes Handy etwas an.
      if (p.typ === "mensch") { this.spiele(schnell(sicht(S))); continue; }
      const alt = d.rechnet, helfer = this.anwesend.find((x) => x.id === alt?.helfer) || this.anwesend.find((x) => x.id === d.leitung) || this.anwesend[0];
      if (!alt || alt.nr !== d.nr || alt.helfer !== helfer.id) { d.rechnet = { nr: d.nr, helfer: helfer.id, bis: t + FRIST.rechnen }; this.sende(helfer.id, { t: "rechne", nr: d.nr, v: sicht(S) }); }
      bald("rechnen", d.rechnet.bis); return;
    }
  }
  /** Eine Frist ist um */
  wecke() {
    const { d } = this, f = d.frist; if (!f || f.bis > this.jetzt()) return;
    if (f.art === "rechnen") this.spiele(schnell(sicht(d.S)));
    if (f.art === "vertreten") { d.plaetze[d.S.dran].vertreten = true; this.melde(); }
    if (f.art === "leitung") { d.leitung = this.anwesend[0].id; this.melde(); }
    this.treibe();
  }
  get abgelaufen() { return this.jetzt() >= this.d.zuletzt + FRIST.loeschen || this.leer; }
  get wann() { return Math.min(this.d.frist?.bis ?? Infinity, this.d.zuletzt + FRIST.loeschen); }

  // ---------- Auskunft ----------

  melde() {
    const { d } = this; d.zuletzt = this.jetzt();
    this.alle((ich) => ({ t: "raum", code: d.code, ich: ich.id, leitung: d.leitung, laeuft: d.laeuft, nr: d.nr, staerke: d.staerke, reibung: d.reibung, plaetze: d.plaetze.map(({ id, typ, name, da, vertreten }) => ({ id, typ, name, da: typ === "computer" || !!da, vertreten: !!vertreten })) }));
  }
  schickeStand(p, { neu = false, zwingend = false } = {}) {
    const { d } = this, ich = d.plaetze.indexOf(p);
    this.sende(p.id, { t: "stand", partie: d.partie, nr: d.nr, ich, neu, zwingend, S: verdeckt(d.S, ich), bereit: d.bereit.includes(p.id) });
  }
}
