import test from "node:test";
import assert from "node:assert/strict";
import { card } from "../src/rules/cards.js";
import { legalCards, requiredSuit, winningIndex } from "../src/rules/trick.js";
import * as R from "../src/rules/game.js";

const BOSS = 52, BOSS2 = 53, COFFEE = 56, COFFEE2 = 57;
const people = (n) => Array.from({ length: n }, (_, i) => ({ name: `S${i}`, type: "computer" }));

test("Following suit", () => {
  const hand = [card(0, 3), card(1, 5), BOSS, COFFEE];
  assert.deepEqual(legalCards(hand, []), hand);
  assert.deepEqual(legalCards(hand, [card(0, 9)]), [card(0, 3), BOSS, COFFEE]);
  assert.deepEqual(legalCards(hand, [card(2, 9)]), hand, "nothing to follow with");
  assert.equal(requiredSuit([BOSS, card(1, 2)]), 1, "after a boss the next card counts");
  assert.equal(requiredSuit([COFFEE, card(1, 2)]), null, "after a coffee machine everything is allowed");
  assert.equal(requiredSuit([BOSS, COFFEE, card(1, 2)]), null);
  assert.equal(requiredSuit([card(1, 2), COFFEE]), 1);
});
test("Winning a trick", () => {
  assert.equal(winningIndex([card(0, 3), card(0, 9), card(1, 13)], null), 1);
  assert.equal(winningIndex([card(0, 13), card(1, 1), card(0, 9)], 1), 1, "trump beats");
  assert.equal(winningIndex([card(1, 13), COFFEE, COFFEE2], 1), 1, "first coffee machine");
  assert.equal(winningIndex([BOSS, BOSS2, BOSS2 + 1], 1), 0, "only bosses: the first one");
  assert.equal(winningIndex([BOSS, card(2, 1), card(3, 13)], null), 1);
  assert.equal(winningIndex([BOSS, card(2, 1), card(3, 2)], 3), 2);
});
test("Score", () => {
  assert.equal(R.scoreFor(0, 0), 20);
  assert.equal(R.scoreFor(3, 3), 50);
  assert.equal(R.scoreFor(3, 1), -20);
  assert.equal(R.scoreFor(0, 2), -20);
});
test("Round count", () => {
  assert.deepEqual([3, 4, 5, 6].map((n) => R.roundCount(n, "full")), [20, 15, 12, 10]);
  assert.equal(R.roundCount(4, "short"), 6);
});
test("Turning up trump: suit, boss, coffee machine, last round", () => {
  const S = R.newGame({ players: people(4) });
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    S.round = 0; R.newRound(S);
    const k = S.trumpCard;
    if (k >= 56) { assert.equal(S.phase, "trump"); assert.equal(S.turn, S.dealer); assert.ok(R.chooseTrump(S, 2).ok); assert.equal(S.trump, 2); assert.equal(S.turn, (S.dealer + 1) % 4); seen.add("coffee"); }
    else if (k >= 52) { assert.equal(S.trump, null); assert.equal(S.phase, "bid"); seen.add("boss"); }
    else { assert.equal(S.trump, Math.floor(k / 13)); seen.add("suit"); }
  }
  assert.equal(seen.size, 3);
  S.round = 14; R.newRound(S);
  assert.equal(S.trumpCard, null);
  assert.equal(S.trump, null);
});
test("With the hook rule bids must not add up", () => {
  const S = R.newGame({ players: people(3), hookRule: true });
  S.round = 4; R.newRound(S);
  if (S.phase === "trump") R.chooseTrump(S, 0);
  R.placeBid(S, 2); R.placeBid(S, 1);
  assert.equal(R.forbiddenBid(S), 2);
  assert.equal(R.placeBid(S, 2).ok, false);
  assert.ok(R.placeBid(S, 1).ok);
  assert.equal(S.phase, "play");
});
test("Several bosses and coffee machines in one trick", () => {
  const C = [52, 53, 54, 55], K = [56, 57, 58, 59];
  assert.equal(winningIndex([C[0], C[1], card(2, 4), card(2, 9)], null), 3, "two bosses, then the suit counts");
  assert.equal(requiredSuit([C[0], C[1], card(2, 4)]), 2, "only the third card sets the suit");
  assert.equal(requiredSuit([C[0], C[1]]), null, "until then everything is allowed");
  assert.equal(winningIndex([card(0, 1), C[0], C[1], C[2]], 3), 0, "the 1 beats three bosses");
  assert.equal(winningIndex([C[2], C[0], C[1], C[3]], 0), 0, "four bosses: the first one wins");
  assert.equal(winningIndex([C[0], K[3], K[0], C[1]], 0), 1, "the first coffee machine, not the one with the lower number");
  assert.equal(winningIndex(K, 0), 0);
  assert.deepEqual(legalCards([card(1, 2), card(0, 5), C[1]], [C[0], K[0], card(1, 9)]), [card(1, 2), card(0, 5), C[1]], "boss, then coffee machine: nobody has to follow suit");
});
