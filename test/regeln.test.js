import test from "node:test";
import assert from "node:assert/strict";
import { karte } from "../src/regeln/karten.js";
import { erlaubt, gefordert, gewinner } from "../src/regeln/stich.js";
import * as R from "../src/regeln/spiel.js";

const CHEF = 52, CHEF2 = 53, KAFFEE = 56, KAFFEE2 = 57;
const leute = (n) => Array.from({ length: n }, (_, i) => ({ name: `S${i}`, typ: "computer" }));

test("Bedienen", () => {
  const hand = [karte(0, 3), karte(1, 5), CHEF, KAFFEE];
  assert.deepEqual(erlaubt(hand, []), hand);
  assert.deepEqual(erlaubt(hand, [karte(0, 9)]), [karte(0, 3), CHEF, KAFFEE]);
  assert.deepEqual(erlaubt(hand, [karte(2, 9)]), hand, "nichts zum Bedienen");
  assert.equal(gefordert([CHEF, karte(1, 2)]), 1, "nach einem Chef zählt die nächste Karte");
  assert.equal(gefordert([KAFFEE, karte(1, 2)]), null, "nach einer Kaffeemaschine ist alles frei");
  assert.equal(gefordert([CHEF, KAFFEE, karte(1, 2)]), null);
  assert.equal(gefordert([karte(1, 2), KAFFEE]), 1);
});
test("Stich gewinnen", () => {
  assert.equal(gewinner([karte(0, 3), karte(0, 9), karte(1, 13)], null), 1);
  assert.equal(gewinner([karte(0, 13), karte(1, 1), karte(0, 9)], 1), 1, "Trumpf sticht");
  assert.equal(gewinner([karte(1, 13), KAFFEE, KAFFEE2], 1), 1, "erste Kaffeemaschine");
  assert.equal(gewinner([CHEF, CHEF2, CHEF2 + 1], 1), 0, "nur Chefs: der erste");
  assert.equal(gewinner([CHEF, karte(2, 1), karte(3, 13)], null), 1);
  assert.equal(gewinner([CHEF, karte(2, 1), karte(3, 2)], 3), 2);
});
test("Punkte", () => {
  assert.equal(R.punkteFuer(0, 0), 20);
  assert.equal(R.punkteFuer(3, 3), 50);
  assert.equal(R.punkteFuer(3, 1), -20);
  assert.equal(R.punkteFuer(0, 2), -20);
});
test("Rundenzahl", () => {
  assert.deepEqual([3, 4, 5, 6].map((n) => R.rundenZahl(n, "voll")), [20, 15, 12, 10]);
  assert.equal(R.rundenZahl(4, "kurz"), 6);
});
test("Trumpf aufdecken: Farbe, Chef, Kaffeemaschine, letzte Runde", () => {
  const S = R.neuesSpiel({ spieler: leute(4) });
  const gesehen = new Set();
  for (let i = 0; i < 400; i++) {
    S.runde = 0; R.neueRunde(S);
    const k = S.trumpfKarte;
    if (k >= 56) { assert.equal(S.phase, "trumpf"); assert.equal(S.dran, S.geber); assert.ok(R.waehleTrumpf(S, 2).ok); assert.equal(S.trumpf, 2); assert.equal(S.dran, (S.geber + 1) % 4); gesehen.add("kaffee"); }
    else if (k >= 52) { assert.equal(S.trumpf, null); assert.equal(S.phase, "prognose"); gesehen.add("chef"); }
    else { assert.equal(S.trumpf, Math.floor(k / 13)); gesehen.add("farbe"); }
  }
  assert.equal(gesehen.size, 3);
  S.runde = 14; R.neueRunde(S);
  assert.equal(S.trumpfKarte, null);
  assert.equal(S.trumpf, null);
});
test("Prognosen dürfen mit Hausregel nicht aufgehen", () => {
  const S = R.neuesSpiel({ spieler: leute(3), reibung: true });
  S.runde = 4; R.neueRunde(S);
  if (S.phase === "trumpf") R.waehleTrumpf(S, 0);
  R.sagePrognose(S, 2); R.sagePrognose(S, 1);
  assert.equal(R.verboten(S), 2);
  assert.equal(R.sagePrognose(S, 2).ok, false);
  assert.ok(R.sagePrognose(S, 1).ok);
  assert.equal(S.phase, "spielen");
});
test("Mehrere Chefs und Kaffeemaschinen in einem Stich", () => {
  const C = [52, 53, 54, 55], K = [56, 57, 58, 59];
  assert.equal(gewinner([C[0], C[1], karte(2, 4), karte(2, 9)], null), 3, "zwei Chefs, dann zählt die Farbe");
  assert.equal(gefordert([C[0], C[1], karte(2, 4)]), 2, "erst die dritte Karte bestimmt die Farbe");
  assert.equal(gefordert([C[0], C[1]]), null, "bis dahin ist alles frei");
  assert.equal(gewinner([karte(0, 1), C[0], C[1], C[2]], 3), 0, "die 1 schlägt drei Chefs");
  assert.equal(gewinner([C[2], C[0], C[1], C[3]], 0), 0, "vier Chefs: der erste gewinnt");
  assert.equal(gewinner([C[0], K[3], K[0], C[1]], 0), 1, "die erste Kaffeemaschine, nicht die mit der kleineren Nummer");
  assert.equal(gewinner(K, 0), 0);
  assert.deepEqual(erlaubt([karte(1, 2), karte(0, 5), C[1]], [C[0], K[0], karte(1, 9)]), [karte(1, 2), karte(0, 5), C[1]], "Chef, dann Kaffeemaschine: niemand muss bedienen");
});
