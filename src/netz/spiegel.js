// Der Spielstand auf dem Handy im Internetspiel. Fremde Hände schickt der Server nur als Anzahl,
// hier stehen dafür beliebige unbekannte Karten. Auf dem Tisch liegen höchstens sechs davon, und man sieht nur die Rückseite.
import * as R from "../regeln/spiel.js";

/** Füllt fremde Hände mit Platzhaltern */
export function fuelle(S) {
  const bekannt = new Set(S.gelegt); if (S.trumpfKarte !== null) bekannt.add(S.trumpfKarte);
  for (const s of S.spieler) for (const k of s.hand) if (k !== null) bekannt.add(k);
  const frei = Array.from({ length: 60 }, (_, k) => k).filter((k) => !bekannt.has(k));
  for (const s of S.spieler) s.hand = s.hand.map((k) => k ?? frei.pop());
  return S;
}
/** Spieler am Zug legt k. Liegt k als Platzhalter woanders, tauscht es den Platz: `tausche` erfährt, welche zwei Karten. */
export function deckeAuf(S, k, tausche = () => {}) {
  const hand = S.spieler[S.dran].hand; if (hand.includes(k)) return;
  const j = Math.min(hand.length, 6) - 1, alt = hand[j], woanders = S.spieler.find((s) => s.hand.includes(k));
  if (woanders) woanders.hand[woanders.hand.indexOf(k)] = alt;
  hand[j] = k; tausche(k, alt);
}
/** Übernimmt einen vom Server geprüften Zug */
export function uebernimm(S, antwort, tausche) {
  if (S.phase === "trumpf") return R.waehleTrumpf(S, antwort);
  if (S.phase === "prognose") return R.sagePrognose(S, antwort);
  if (S.phase !== "spielen") return { ok: false, fehler: "Gerade ist niemand am Zug." };
  deckeAuf(S, antwort, tausche);
  return R.lege(S, antwort);
}
