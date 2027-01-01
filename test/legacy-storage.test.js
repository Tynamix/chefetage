import test from "node:test";
import assert from "node:assert/strict";
import { migrate } from "../src/legacy-storage.js";
import { playCard, playable, collectTrick, newRound } from "../src/rules/game.js";
import { thinkFast, observe } from "../src/ai/opponent.js";

// Written by the last version with German names: round 3, in the middle of a trick
const OLD = {
  "chefetage-einstellungen": {"geraet":"abc123","name":"Kim","stumm":true,"tempo":"ruhig","art":"geraet","start":{"spieler":[{"typ":"mensch","name":"Kim"},{"typ":"computer","name":"Gisela"},{"typ":"computer","name":"Herbert"}],"staerke":"schwer","reibung":true}},
  "chefetage-spiel": {"S":{"version":1,"laenge":"mittel","reibung":true,"spieler":[{"name":"Kim","typ":"mensch","staerke":"schwer","hand":[31,3],"prognose":1,"stiche":0,"punkte":20},{"name":"Gisela","typ":"computer","staerke":"schwer","hand":[49],"prognose":0,"stiche":1,"punkte":20},{"name":"Herbert","typ":"computer","staerke":"schwer","hand":[21,25],"prognose":1,"stiche":0,"punkte":10}],"runden":10,"runde":3,"geber":2,"verlauf":[[{"prognose":1,"stiche":0,"plus":-10,"punkte":-10},{"prognose":1,"stiche":1,"plus":30,"punkte":30},{"prognose":0,"stiche":0,"plus":20,"punkte":20}],[{"prognose":1,"stiche":1,"plus":30,"punkte":20},{"prognose":2,"stiche":1,"plus":-10,"punkte":20},{"prognose":1,"stiche":0,"plus":-10,"punkte":10}]],"trumpfKarte":8,"trumpf":0,"stich":[{"wer":1,"karte":42}],"gelegt":[26,35,30,42],"blank":[[false,false,false,false],[false,false,false,false],[false,false,false,false]],"letzter":{"karten":[{"wer":0,"karte":26},{"wer":1,"karte":35},{"wer":2,"karte":30}],"wer":1},"phase":"spielen","dran":2},"blick":0},
  "chefetage-raum": {"code":"ABCDE","zeit":1},
};
function fakeStorage(content) {
  const m = new Map(Object.entries(content).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
}

test("Settings and the saved game from the time of German names are taken over", () => {
  const s = fakeStorage(OLD); migrate(s);
  assert.deepEqual([...s.m.keys()].sort(), ["chefetage-game", "chefetage-settings"]);
  assert.deepEqual(JSON.parse(s.getItem("chefetage-settings")), {
    device: "abc123", name: "Kim", muted: true, tempo: "calm", kind: "device",
    start: { players: [{ type: "human", name: "Kim" }, { type: "computer", name: "Gisela" }, { type: "computer", name: "Herbert" }], level: "hard", hookRule: true },
  });
  const { S, viewer } = JSON.parse(s.getItem("chefetage-game"));
  assert.equal(viewer, 0); assert.equal(S.gameLength, "medium"); assert.equal(S.players[0].level, "hard"); assert.deepEqual(S.lastTrick.cards[0], { player: 0, card: 26 }); assert.equal(S.history[0][1].delta, 30);
  // and it can be played to the end
  assert.ok(playCard(S, playable(S)[0]).ok);
  while (S.phase !== "scoring") if (S.phase === "trick") collectTrick(S); else assert.ok(playCard(S, thinkFast(observe(S))).ok);
  newRound(S); assert.equal(S.round, 4);
});

test("Newer data is never overwritten, unreadable data does no harm", () => {
  const s = fakeStorage({ "chefetage-einstellungen": OLD["chefetage-einstellungen"], "chefetage-settings": { name: "Robin" }, "chefetage-spiel": "{broken" }); migrate(s);
  assert.deepEqual([...s.m], [["chefetage-settings", '{"name":"Robin"}']]);
});
