import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../src/regeln/spiel.js";
import { denke, sicht } from "../src/ki/gegner.js";

/** Fester Zufall, damit das Ergebnis nicht schwankt */
const wuerfel = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
function partie(staerken, o = {}, zufall = Math.random) {
  let laengster = 0;
  const S = R.neuesSpiel({ spieler: staerken.map((s, i) => ({ name: `S${i}`, typ: "computer", staerke: s })), ...o }, zufall);
  for (let zug = 0; S.phase !== "ende"; zug++) {
    assert.ok(zug < 5000);
    if (S.phase === "abrechnung") { R.neueRunde(S, zufall); continue; }
    if (S.phase === "stich") { R.raeumeAb(S); if (S.phase !== "spielen") assert.equal(S.spieler.reduce((a, s) => a + s.stiche, 0), S.runde); continue; }
    const t = performance.now(), a = denke(sicht(S), zufall);
    laengster = Math.max(laengster, performance.now() - t);
    const e = S.phase === "trumpf" ? R.waehleTrumpf(S, a) : S.phase === "prognose" ? R.sagePrognose(S, a) : R.spieleKarte(S, a);
    assert.ok(e.ok, e.fehler);
  }
  return { S, laengster };
}
test("Computer spielen ganze Partien regelgerecht", () => {
  for (const n of [3, 4, 5, 6]) for (const reibung of [false, true]) {
    const { S } = partie(Array(n).fill("leicht"), { reibung });
    assert.equal(S.verlauf.length, S.runden);
  }
});
test("Die Sicht verrät keine fremden Karten", () => {
  const S = R.neuesSpiel({ spieler: Array.from({ length: 4 }, (_, i) => ({ name: `S${i}`, typ: "computer" })) });
  S.runde = 5; R.neueRunde(S);
  const text = JSON.stringify(sicht(S));
  assert.ok(!text.includes('"spieler"'));
  assert.deepEqual(sicht(S).hand, S.spieler[S.dran].hand);
});
test("Stärkere Computer gewinnen deutlich", () => {
  const summe = { leicht: 0, mittel: 0, schwer: 0 };
  let zeit = 0;
  for (let i = 0; i < 24; i++) {
    const wer = [["leicht", "mittel", "schwer"], ["schwer", "leicht", "mittel"], ["mittel", "schwer", "leicht"]][i % 3];
    const { S, laengster } = partie(wer, { laenge: "mittel" }, wuerfel(1000 + i));
    zeit = Math.max(zeit, laengster);
    S.spieler.forEach((s) => { summe[s.staerke] += s.punkte / 24; });
  }
  console.log("Punkte im Schnitt", summe, "längstes Nachdenken ms", Math.round(zeit));
  // Mittel gegen schwer liegt enger beieinander, dafür reichen 24 Partien nicht: siehe werkzeug/turnier.mjs
  assert.ok(summe.mittel > summe.leicht + 15);
  assert.ok(summe.schwer > summe.leicht + 15);
});
