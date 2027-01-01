import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../src/rules/game.js";
import { think, thinkFast, observe } from "../src/ai/opponent.js";
import { BIT, SLOT, Table } from "../src/ai/simulator.js";
import { shuffled } from "../src/rules/cards.js";
import { legalCards, winningIndex } from "../src/rules/trick.js";

/** Fixed randomness so that the result does not fluctuate */
const seededRandom = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
function playGame(levels, o = {}, random = Math.random) {
  let longest = 0;
  const S = R.newGame({ players: levels.map((s, i) => ({ name: `S${i}`, type: "computer", level: s })), ...o }, random);
  for (let moveNo = 0; S.phase !== "ended"; moveNo++) {
    assert.ok(moveNo < 5000);
    if (S.phase === "scoring") { R.newRound(S, random); continue; }
    if (S.phase === "trick") { R.collectTrick(S); if (S.phase !== "play") assert.equal(S.players.reduce((a, s) => a + s.tricks, 0), S.round); continue; }
    const t = performance.now(), a = think(observe(S), random);
    longest = Math.max(longest, performance.now() - t);
    const e = S.phase === "trump" ? R.chooseTrump(S, a) : S.phase === "bid" ? R.placeBid(S, a) : R.playCard(S, a);
    assert.ok(e.ok, e.error);
  }
  return { S, longest };
}
test("Computers play whole games by the rules", () => {
  for (const n of [3, 4, 5, 6]) for (const hookRule of [false, true]) {
    const { S } = playGame(Array(n).fill("easy"), { hookRule });
    assert.equal(S.history.length, S.rounds);
  }
});
test("The simulator sticks to the rules", () => {
  const random = seededRandom(7);
  for (let i = 0; i < 3000; i++) {
    const n = 3 + i % 4, round = 1 + Math.floor(random() * Math.floor(60 / n)), deck = shuffled(random), trump = [null, 0, 1, 2, 3][Math.floor(random() * 5)];
    const hands = Array.from({ length: n }, (_, p) => deck.slice(p * round, (p + 1) * round)), t = new Table(n, trump), tricks = Array(n).fill(0);
    hands.forEach((h, p) => { t.targets[p] = Math.floor(random() * (round + 1)); for (const k of h) t.give(p, SLOT[k], BIT[k]); });
    let trick = [], player = [], turn = i % n; const place = t.place.bind(t);
    t.place = (p, slot, w) => {
      assert.equal(p, turn);
      const k = hands[p].find((x) => SLOT[x] === slot && BIT[x] === w);
      assert.ok(legalCards(hands[p], trick).includes(k), "card is legal");
      hands[p] = hands[p].filter((x) => x !== k); trick.push(k); player.push(p); turn = (turn + 1) % n;
      if (trick.length === n) { turn = player[winningIndex(trick, trump)]; tricks[turn]++; trick = []; player = []; }
      place(p, slot, w);
    };
    t.playOut(turn);
    assert.ok(hands.every((h) => !h.length)); assert.deepEqual([...t.tricks], tricks);
  }
});
test("The server fallback plays by the rules and fast", () => {
  for (const n of [3, 6]) for (const hookRule of [false, true]) {
    const S = R.newGame({ hookRule, players: Array.from({ length: n }, (_, i) => ({ name: `S${i}`, type: "computer" })) }); let time = 0, moves = 0;
    while (S.phase !== "ended") {
      if (S.phase === "scoring") { R.newRound(S); continue; } if (S.phase === "trick") { R.collectTrick(S); continue; }
      const t = performance.now(), a = thinkFast(observe(S)); time += performance.now() - t; moves++;
      const e = S.phase === "trump" ? R.chooseTrump(S, a) : S.phase === "bid" ? R.placeBid(S, a) : R.playCard(S, a); assert.ok(e.ok, e.error);
    }
    assert.ok(time / moves < 5, `${time / moves} ms per move`);
  }
});
test("The observation reveals no cards of others", () => {
  const S = R.newGame({ players: Array.from({ length: 4 }, (_, i) => ({ name: `S${i}`, type: "computer" })) });
  S.round = 5; R.newRound(S);
  const text = JSON.stringify(observe(S));
  assert.ok(!text.includes('"players"'));
  assert.deepEqual(observe(S).hand, S.players[S.turn].hand);
});
test("Stronger computers win clearly", () => {
  const sum = { easy: 0, medium: 0, hard: 0 };
  let time = 0;
  for (let i = 0; i < 24; i++) {
    const player = [["easy", "medium", "hard"], ["hard", "easy", "medium"], ["medium", "hard", "easy"]][i % 3];
    const { S, longest } = playGame(player, { gameLength: "medium" }, seededRandom(1000 + i));
    time = Math.max(time, longest);
    S.players.forEach((s) => { sum[s.level] += s.score / 24; });
  }
  console.log("average score", sum, "longest thinking ms", Math.round(time));
  assert.ok(sum.medium > sum.easy + 15);
  assert.ok(sum.hard > sum.medium + 5);
});
test("The computer knows who is winning the current trick", () => {
  // Last to play, bid 1, holding the 5 and a coffee machine: the 13 on the table beats the 5, so only the coffee machine will win a trick, and it always does.
  const card = (f, w) => f * 13 + w - 1;
  const v = {
    me: 2, n: 3, dealer: 2, round: 2, phase: "play", trump: 1, trumpCard: card(1, 7), hand: [card(0, 5), 56], level: "hard",
    trick: [{ player: 0, card: card(0, 13) }, { player: 1, card: card(0, 2) }], played: [card(0, 13), card(0, 2)],
    voids: [0, 1, 2].map(() => [false, false, false, false]), bids: [1, 0, 1], tricks: [0, 0, 0], cardsLeft: [1, 1, 2], forbiddenBid: null,
  };
  for (let i = 1; i <= 20; i++) assert.equal(think(v, seededRandom(i)), card(0, 5));
});
test("No computer throws a coffee machine after another one while it still needs tricks", () => {
  // Hands from real games, last to play on 5, 13 and a coffee machine. 0 of 5 tricks so far.
  const hands = [[1, [1, 2, 4, 8, 11, 18, 19, 21, 27, 28, 33, 35, 57]], [3, [2, 3, 10, 13, 28, 31, 38, 40, 44, 47, 48, 57]], [2, [6, 9, 13, 19, 24, 29, 36, 39, 45, 47, 50, 57]]];
  for (const [suit, hand] of hands) for (const level of ["easy", "medium", "hard"]) for (const ai of [think, thinkFast]) for (let i = 1; i <= 5; i++) {
    const trick = [suit * 13 + 4, suit * 13 + 12, 56], rest = hand.length - 1;
    const v = {
      me: 3, n: 4, dealer: 3, round: hand.length, phase: "play", trump: suit, trumpCard: suit * 13 + 11, hand, level, trick: trick.map((card, player) => ({ player, card })), played: trick,
      voids: [0, 1, 2, 3].map(() => [false, false, false, false]), bids: [2, 3, 3, 5], tricks: [0, 0, 0, 0], cardsLeft: [rest, rest, rest, rest + 1], forbiddenBid: null,
    };
    assert.notEqual(ai(v, seededRandom(i)), 57);
  }
});
