// Was darf gelegt werden, und wer gewinnt? `stich` ist die Liste der gelegten Karten in Reihenfolge.
import { farbe, istChef, istKaffee, wert } from "./karten.js";

/** Abteilung, die bedient werden muss. null: freie Wahl. */
export function gefordert(stich) {
  for (const k of stich) {
    if (istChef(k)) continue;
    return istKaffee(k) ? null : farbe(k);
  }
  return null;
}
export function erlaubt(hand, stich) {
  const f = gefordert(stich);
  if (f === null || !hand.some((k) => farbe(k) === f)) return hand.slice();
  return hand.filter((k) => farbe(k) === f || farbe(k) === null);
}
/** Platz der gewinnenden Karte im Stich */
export function gewinner(stich, trumpf) {
  let bester = 0;
  for (let i = 0; i < stich.length; i++) {
    const k = stich[i], b = stich[bester];
    if (istKaffee(k)) return i;
    if (i === 0 || istChef(k)) continue;
    if (istChef(b)) { bester = i; continue; }
    const fk = farbe(k), fb = farbe(b);
    if (fk === fb ? wert(k) > wert(b) : fk === trumpf) bester = i;
  }
  return bester;
}
