// Spielablauf. Der Zustand ist reines JSON und lässt sich speichern.
import { farbe, gemischt, istChef, istKaffee, sortiere } from "./karten.js";
import { erlaubt, gewinner } from "./stich.js";

export const LAENGEN = { kurz: 6, mittel: 10, voll: 60 };
export const rundenZahl = (n, laenge) => Math.min(LAENGEN[laenge], Math.floor(60 / n));
export const punkteFuer = (prognose, stiche) => (prognose === stiche ? 20 + 10 * stiche : -10 * Math.abs(prognose - stiche));

/** @param {{spieler: {name: string, typ: "mensch"|"computer", staerke?: string}[], laenge?: string, reibung?: boolean}} o */
export function neuesSpiel(o, zufall = Math.random) {
  const n = o.spieler.length;
  if (n < 3 || n > 6) throw new Error("3 bis 6 Spieler");
  const S = {
    version: 1,
    laenge: o.laenge || "voll",
    reibung: !!o.reibung, // Prognosen dürfen zusammen nicht aufgehen
    spieler: o.spieler.map((s) => ({ name: s.name, typ: s.typ, staerke: s.staerke || "mittel", hand: [], prognose: null, stiche: 0, punkte: 0 })),
    runden: rundenZahl(n, o.laenge || "voll"),
    runde: 0,
    geber: Math.floor(zufall() * n),
    verlauf: [], // je Runde: [{ prognose, stiche, plus, punkte }, …]
  };
  neueRunde(S, zufall);
  return S;
}

export function neueRunde(S, zufall = Math.random) {
  const n = S.spieler.length, deck = gemischt(zufall);
  S.runde++;
  if (S.runde > 1) S.geber = (S.geber + 1) % n;
  S.spieler.forEach((s, i) => { s.hand = deck.slice(i * S.runde, (i + 1) * S.runde); s.prognose = null; s.stiche = 0; });
  const rest = deck.slice(n * S.runde);
  S.trumpfKarte = rest.length ? rest[0] : null;
  S.trumpf = S.trumpfKarte === null ? null : farbe(S.trumpfKarte);
  S.stich = []; // { wer, karte }
  S.gelegt = []; // alle Karten der Runde, auch die im laufenden Stich
  S.blank = S.spieler.map(() => [false, false, false, false]); // wer hat gezeigt, dass eine Abteilung fehlt
  S.letzter = null;
  const wahl = S.trumpfKarte !== null && istKaffee(S.trumpfKarte);
  S.phase = wahl ? "trumpf" : "prognose";
  S.dran = wahl ? S.geber : (S.geber + 1) % n;
  ordne(S);
}
const ordne = (S) => S.spieler.forEach((s) => { s.hand = sortiere(s.hand, S.trumpf); });

export function waehleTrumpf(S, f) {
  if (S.phase !== "trumpf") return { ok: false, fehler: "Jetzt wird kein Trumpf gewählt." };
  if (![0, 1, 2, 3].includes(f)) return { ok: false, fehler: "Diese Abteilung gibt es nicht." };
  S.trumpf = f;
  S.phase = "prognose";
  S.dran = (S.geber + 1) % S.spieler.length;
  ordne(S);
  return { ok: true };
}

/** Diese Zahl darf der letzte Spieler nicht ansagen, sonst null */
export function verboten(S) {
  if (!S.reibung || S.phase !== "prognose" || S.dran !== S.geber) return null;
  const rest = S.runde - S.spieler.reduce((a, s) => a + (s.prognose || 0), 0);
  return rest >= 0 ? rest : null;
}
export function sagePrognose(S, zahl) {
  if (S.phase !== "prognose") return { ok: false, fehler: "Jetzt wird keine Prognose abgegeben." };
  if (!Number.isInteger(zahl) || zahl < 0 || zahl > S.runde) return { ok: false, fehler: `Möglich sind 0 bis ${S.runde}.` };
  if (zahl === verboten(S)) return { ok: false, fehler: `${zahl} geht nicht, sonst gehen alle Prognosen auf.` };
  S.spieler[S.dran].prognose = zahl;
  if (S.dran === S.geber) S.phase = "spielen";
  S.dran = (S.dran + 1) % S.spieler.length;
  return { ok: true };
}

export const darf = (S) => (S.phase === "spielen" ? erlaubt(S.spieler[S.dran].hand, S.stich.map((x) => x.karte)) : []);

export function spieleKarte(S, k) {
  if (S.phase !== "spielen") return { ok: false, fehler: "Gerade kann keine Karte gespielt werden." };
  const s = S.spieler[S.dran];
  if (!s.hand.includes(k)) return { ok: false, fehler: "Diese Karte ist nicht auf der Hand." };
  if (!darf(S).includes(k)) return { ok: false, fehler: "Du musst bedienen." };
  return lege(S, k);
}
/** Ohne Prüfung: Im Internetspiel hat der Server schon geprüft, und fremde Hände sind hier nur Platzhalter. */
export function lege(S, k) {
  const s = S.spieler[S.dran];
  const offen = S.stich.map((x) => x.karte), f = offen.find((x) => !istChef(x));
  if (f !== undefined && !istKaffee(f) && farbe(k) !== null && farbe(k) !== farbe(f)) S.blank[S.dran][farbe(f)] = true;
  s.hand = s.hand.filter((x) => x !== k);
  S.stich.push({ wer: S.dran, karte: k });
  S.gelegt.push(k);
  if (S.stich.length === S.spieler.length) S.phase = "stich";
  else S.dran = (S.dran + 1) % S.spieler.length;
  return { ok: true };
}

/** Räumt einen vollen Stich ab. Danach geht es weiter oder die Runde wird abgerechnet. */
export function raeumeAb(S) {
  if (S.phase !== "stich") return { ok: false, fehler: "Der Stich ist noch nicht voll." };
  const wer = S.stich[gewinner(S.stich.map((x) => x.karte), S.trumpf)].wer;
  S.spieler[wer].stiche++;
  S.letzter = { karten: S.stich, wer };
  S.stich = [];
  S.dran = wer;
  if (S.spieler[wer].hand.length) { S.phase = "spielen"; return { ok: true, wer }; }
  S.verlauf.push(S.spieler.map((s) => {
    const plus = punkteFuer(s.prognose, s.stiche);
    s.punkte += plus;
    return { prognose: s.prognose, stiche: s.stiche, plus, punkte: s.punkte };
  }));
  S.phase = S.runde >= S.runden ? "ende" : "abrechnung";
  return { ok: true, wer };
}

/** Plätze nach Punkten, bei Gleichstand teilt man sich den Platz */
export function rangliste(S) {
  return S.spieler.map((s, i) => ({ i, name: s.name, punkte: s.punkte, platz: 1 + S.spieler.filter((t) => t.punkte > s.punkte).length }))
    .sort((a, b) => b.punkte - a.punkte);
}
