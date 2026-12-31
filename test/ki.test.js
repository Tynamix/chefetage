import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../src/regeln/spiel.js";
import { denke, schnell, sicht } from "../src/ki/gegner.js";
import { BIT, FACH, Tisch } from "../src/ki/rechner.js";
import { gemischt } from "../src/regeln/karten.js";
import { erlaubt, gewinner } from "../src/regeln/stich.js";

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
test("Der Rechenkern hält sich an die Spielregeln", () => {
  const zufall = wuerfel(7);
  for (let i = 0; i < 3000; i++) {
    const n = 3 + i % 4, runde = 1 + Math.floor(zufall() * Math.floor(60 / n)), deck = gemischt(zufall), trumpf = [null, 0, 1, 2, 3][Math.floor(zufall() * 5)];
    const haende = Array.from({ length: n }, (_, p) => deck.slice(p * runde, (p + 1) * runde)), t = new Tisch(n, trumpf), stiche = Array(n).fill(0);
    haende.forEach((h, p) => { t.ziele[p] = Math.floor(zufall() * (runde + 1)); for (const k of h) t.gib(p, FACH[k], BIT[k]); });
    let stich = [], wer = [], dran = i % n; const lege = t.lege.bind(t);
    t.lege = (p, fach, w) => {
      assert.equal(p, dran);
      const k = haende[p].find((x) => FACH[x] === fach && BIT[x] === w);
      assert.ok(erlaubt(haende[p], stich).includes(k), "Karte erlaubt");
      haende[p] = haende[p].filter((x) => x !== k); stich.push(k); wer.push(p); dran = (dran + 1) % n;
      if (stich.length === n) { dran = wer[gewinner(stich, trumpf)]; stiche[dran]++; stich = []; wer = []; }
      lege(p, fach, w);
    };
    t.spieleAus(dran);
    assert.ok(haende.every((h) => !h.length)); assert.deepEqual([...t.stiche], stiche);
  }
});
test("Der Notbehelf des Servers spielt regelgerecht und schnell", () => {
  for (const n of [3, 6]) for (const reibung of [false, true]) {
    const S = R.neuesSpiel({ reibung, spieler: Array.from({ length: n }, (_, i) => ({ name: `S${i}`, typ: "computer" })) }); let zeit = 0, zuege = 0;
    while (S.phase !== "ende") {
      if (S.phase === "abrechnung") { R.neueRunde(S); continue; } if (S.phase === "stich") { R.raeumeAb(S); continue; }
      const t = performance.now(), a = schnell(sicht(S)); zeit += performance.now() - t; zuege++;
      const e = S.phase === "trumpf" ? R.waehleTrumpf(S, a) : S.phase === "prognose" ? R.sagePrognose(S, a) : R.spieleKarte(S, a); assert.ok(e.ok, e.fehler);
    }
    assert.ok(zeit / zuege < 5, `${zeit / zuege} ms je Zug`);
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
  assert.ok(summe.mittel > summe.leicht + 15);
  assert.ok(summe.schwer > summe.mittel + 5);
});
