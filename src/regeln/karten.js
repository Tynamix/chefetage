// 60 Karten: 4 Abteilungen mit den Werten 1 bis 13, dazu 4 Chefs (verlieren immer) und 4 Kaffeemaschinen (gewinnen immer).
export const ABTEILUNGEN = ["Rechenzentrum", "Vertrieb", "Werbung", "Buchhaltung"];
export const RAENGE = [null, "Praktikant", "Lehrling", "Bote", "Tippkraft", "Telefonzentrale", "Sachbearbeitung", "Sekretariat", "Außendienst", "Fachkraft", "Abteilungsleitung", "Prokura", "Direktion", "Vorstand"];
export const ANZAHL = 60;
/** Namen der Computer-Gegner */
export const KOLLEGEN = ["Gisela", "Herbert", "Renate", "Dieter", "Ingrid", "Günter"];

export const istChef = (k) => k >= 52 && k < 56;
export const istKaffee = (k) => k >= 56;
/** Abteilung 0 bis 3, Sonderkarten haben keine */
export const farbe = (k) => (k < 52 ? Math.floor(k / 13) : null);
export const wert = (k) => (k < 52 ? (k % 13) + 1 : null);
export const karte = (f, w) => f * 13 + w - 1;
export const name = (k) => (istKaffee(k) ? "Kaffeemaschine" : istChef(k) ? "Der Chef" : `${ABTEILUNGEN[farbe(k)]} ${wert(k)}`);

/** Reihenfolge auf der Hand: Chefs, Abteilungen, Trumpf, Kaffeemaschinen */
export function sortiere(hand, trumpf = null) {
  const platz = (k) => (istChef(k) ? k - 100 : istKaffee(k) ? 1000 + k : (farbe(k) === trumpf ? 500 : 0) + k);
  return hand.slice().sort((a, b) => platz(a) - platz(b));
}

export function gemischt(zufall = Math.random) {
  const d = Array.from({ length: ANZAHL }, (_, i) => i);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
