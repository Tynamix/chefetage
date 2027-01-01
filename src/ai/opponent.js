// Computer players: deal the unknown cards many times the way they could lie after everything shown so far,
// play the round to its end in their head and pick what yields the most points on average.
// They only know what a human in that seat would see, too.
import { suit, isBoss, isCoffee, rank } from "../rules/cards.js";
import { legalCards, winningIndex } from "../rules/trick.js";
import { scoreFor, forbiddenBid } from "../rules/game.js";
import { BIT, SLOT, SLOTS, Table } from "./simulator.js";

/**
 * samples: how many deals are played through. trust: how seriously the bids of the others are taken (0: not at all).
 * noise: how far off (in points) every option is estimated. This causes mistakes where it is close, but no nonsense.
 */
export const LEVELS = {
  easy: { samples: 40, trust: 0, noise: 9 },
  medium: { samples: 100, trust: 0.5, noise: 3 },
  hard: { samples: 300, trust: 1.5, noise: 0 },
};
/**
 * Ways to play the rest of the round, every combination of habits. Each option is tried with all of them and judged by the best:
 * with a single one, a coffee machine looked worthless whenever that one would have played it at a bad moment.
 */
const PLANS = 8;

/** Everything the player on turn may know */
export function observe(S) {
  return {
    me: S.turn, n: S.players.length, dealer: S.dealer, round: S.round, phase: S.phase, trump: S.trump, trumpCard: S.trumpCard,
    hand: S.players[S.turn].hand.slice(), level: S.players[S.turn].level, trick: S.trick.map((x) => ({ ...x })), played: S.played.slice(),
    voids: S.voids.map((b) => b.slice()), bids: S.players.map((s) => s.bid), tricks: S.players.map((s) => s.tricks),
    cardsLeft: S.players.map((s) => s.hand.length), forbiddenBid: forbiddenBid(S),
  };
}

// Fitted to 11000 bids of the strongest computer: [base value, rank of the card, share of dealt cards, number of players, rank times share]
const TRUMP = [2.01, 3.66, -0.95, -0.61, 0.39], SIDE_SUIT = [-4.45, 8.12, -0.92, -1.24, 2.5], NO_TRUMP = [-4.97, 10.88, -1.54, -1.09, 2.6];
/** How many tricks a card is worth on average */
function cardStrength(k, trump, n, round) {
  if (isCoffee(k)) return 0.97;
  if (isBoss(k)) return 0;
  const [a, b, c, d, e] = trump === null ? NO_TRUMP : suit(k) === trump ? TRUMP : SIDE_SUIT, w = rank(k) / 13, q = n * round / 60;
  return 1 / (1 + Math.exp(-(a + b * w + c * q + d * n + e * w * q)));
}
/** Rough number of tricks a full hand is worth */
export const estimate = (hand, trump, n) => hand.reduce((a, k) => a + cardStrength(k, trump, n, hand.length), 0);

/** Who played which card? Follows from the order and the rules. */
function whoPlayed(v) {
  const { n } = v, player = []; let turn = (v.dealer + 1) % n;
  for (let i = 0; i < v.played.length; i += n) {
    const trick = v.played.slice(i, i + n);
    trick.forEach((_, j) => player.push((turn + j) % n));
    if (trick.length === n) turn = (turn + winningIndex(trick, v.trump)) % n;
  }
  return player;
}

/** Draws possible deals of the unknown cards. Each one follows from the previous one by swapping, likely ones occur more often. */
class HandSampler {
  constructor(v, trust, random) {
    this.v = v; this.random = random;
    const known = new Set([...v.hand, ...v.played]); if (v.trumpCard !== null) known.add(v.trumpCard);
    this.unseen = []; for (let k = 0; k < 60; k++) if (!known.has(k)) this.unseen.push(k);
    this.strengths = this.unseen.map((k) => cardStrength(k, v.trump, v.n, v.round));
    // What the hands have been worth so far, plus the bid: together they reveal what is still in them
    this.bids = v.bids.map((p) => p); this.sum = new Float64Array(v.n + 1);
    whoPlayed(v).forEach((p, i) => { this.sum[p] += cardStrength(v.played[i], v.trump, v.n, v.round); });
    this.weight = trust / (2 * (0.5 + 0.07 * v.round));
    this.begin();
  }
  canHold(i, p) { const f = suit(this.unseen[i]); return p === this.v.n || f === null || !this.v.voids[p][f]; }
  begin() {
    const { v, unseen, random } = this, m = unseen.length;
    const capacities = v.cardsLeft.map((u, i) => (i === v.me ? 0 : u)); capacities.push(m - capacities.reduce((a, b) => a + b, 0));
    // Cards with the fewest possible places first. If it does not work out, try again; if need be, ignore missing suits.
    for (let attempt = 0; ; attempt++) {
      const remaining = capacities.slice(), owner = this.owner = new Int8Array(m);
      const order = unseen.map((_, i) => [capacities.reduce((a, z, p) => a + (z > 0 && this.canHold(i, p) ? 1 : 0), 0) + random() * 0.9, i]).sort((a, b) => a[0] - b[0]);
      let fits = true;
      for (const [, i] of order) {
        let sum = 0; for (let p = 0; p <= v.n; p++) if (attempt > 40 || this.canHold(i, p)) sum += remaining[p];
        if (!sum) { fits = false; break; }
        let x = random() * sum, p = 0; for (; p <= v.n; p++) { if (attempt <= 40 && !this.canHold(i, p)) continue; x -= remaining[p]; if (x < 0) break; }
        owner[i] = p; remaining[p]--;
      }
      if (fits) break;
    }
    this.owner.forEach((p, i) => { this.sum[p] += this.strengths[i]; });
    this.swap(m * 12);
  }
  penalty(p, d) { const z = this.bids[p]; if (z === null || z === undefined) return 0; const a = this.sum[p] - z, b = a + d; return (b * b - a * a) * this.weight; }
  swap(times) {
    const { owner, strengths, sum, random } = this, m = owner.length; if (m < 2) return;
    for (let t = 0; t < times; t++) {
      const i = Math.floor(random() * m), j = Math.floor(random() * m), p = owner[i], q = owner[j];
      if (p === q || !this.canHold(i, q) || !this.canHold(j, p)) continue;
      const d = strengths[j] - strengths[i], cost = this.penalty(p, d) + this.penalty(q, -d);
      if (cost > 0 && random() > Math.exp(-cost)) continue;
      owner[i] = q; owner[j] = p; sum[p] += d; sum[q] -= d;
    }
  }
  reshuffle() { this.swap(this.unseen.length); }
}

/** Plays every option with every plan through the same deals and returns the mean result of the best plan. `setUp` prepares the table for it and says whose turn it is. */
function simulate(v, st, random, count, setUp, evaluate) {
  const { n, me } = v, sampler = new HandSampler(v, st.trust, random), table = new Table(n, v.trump), totals = new Float64Array(count * PLANS);
  const h = new Int32Array(n * SLOTS), base = new Table(n, v.trump);
  for (const x of v.trick) base.place(x.player, SLOT[x.card], BIT[x.card]);
  for (let p = 0; p < st.samples; p++) {
    if (p) sampler.reshuffle();
    base.h.fill(0); base.rest.fill(0);
    for (const k of v.hand) base.give(me, SLOT[k], BIT[k]);
    for (let i = 0; i < sampler.unseen.length; i++) if (sampler.owner[i] < n) base.give(sampler.owner[i], SLOT[sampler.unseen[i]], BIT[sampler.unseen[i]]);
    h.set(base.h);
    for (let t = 0; t < totals.length; t++) {
      const i = Math.floor(t / PLANS);
      table.h.set(h); table.rest.set(base.rest); table.habits[me] = t % PLANS;
      for (let j = 0; j < n; j++) { table.tricks[j] = v.tricks[j]; table.targets[j] = v.bids[j] ?? Math.round(sampler.sum[j]); }
      table.count = base.count; table.requiredSuit = base.requiredSuit; table.leader = base.leader; table.slot = base.slot; table.rank = base.rank;
      table.playOut(setUp(table, i));
      totals[t] += evaluate(table, i);
    }
  }
  return Array.from({ length: count }, (_, i) => Math.max(...totals.subarray(i * PLANS, (i + 1) * PLANS)) / st.samples + (st.noise ? st.noise * normal(random) : 0));
}
const normal = (random) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const pickBest = (list, totals) => list[totals.indexOf(Math.max(...totals))];

export function thinkBid(v, random = Math.random, st = LEVELS[v.level]) {
  const rough = estimate(v.hand, v.trump, v.n), possible = [];
  for (let z = Math.max(0, Math.floor(rough) - 2); z <= Math.min(v.round, Math.ceil(rough) + 2); z++) if (z !== v.forbiddenBid) possible.push(z);
  return pickBest(possible, simulate(v, st, random, possible.length, (t, i) => { t.targets[v.me] = possible[i]; return (v.dealer + 1) % v.n; }, (t, i) => scoreFor(possible[i], t.tricks[v.me])));
}

/** A second coffee machine never wins the trick. Throwing one in only makes sense if the other cards are enough for the bid. */
function wouldWasteCoffee(v) {
  const needed = v.bids[v.me] - v.tricks[v.me], coffee = v.hand.find(isCoffee);
  return needed > 0 && coffee !== undefined && v.trick.some((x) => isCoffee(x.card)) && estimate(v.hand.filter((k) => k !== coffee), v.trump, v.n) < needed;
}

export function thinkCard(v, random = Math.random, st = LEVELS[v.level]) {
  let moves = legalCards(v.hand, v.trick.map((x) => x.card)).filter((k, i, a) => k < 52 || a.findIndex((x) => SLOT[x] === SLOT[k]) === i); // bosses are all equal, and so are coffee machines
  if (moves.length > 1 && wouldWasteCoffee(v)) moves = moves.filter((k) => !isCoffee(k));
  if (moves.length === 1) return moves[0];
  const { me, n } = v;
  return pickBest(moves, simulate(v, st, random, moves.length,
    (t, i) => { const f = SLOT[moves[i]], w = BIT[moves[i]]; t.take(me, f, w); t.place(me, f, w); return (me + 1) % n; },
    (t) => { let others = 0; for (let j = 0; j < n; j++) if (j !== me) others += scoreFor(v.bids[j], t.tricks[j]); return scoreFor(v.bids[me], t.tricks[me]) - others / (n - 1) * 0.25; }));
}

/** The trump that makes the own hand strongest */
export function thinkTrump(v) {
  const w = [0, 1, 2, 3].map((f) => estimate(v.hand, f, v.n) + v.hand.filter((k) => suit(k) === f).length * 0.05);
  return w.indexOf(Math.max(...w));
}

const move = (v, random, st) => (v.phase === "trump" ? thinkTrump(v) : v.phase === "bid" ? thinkBid(v, random, st) : thinkCard(v, random, st));
export const think = (v, random = Math.random) => move(v, random);

/** Gets by with very little computing time: steps in on the server when no phone can compute */
const EMERGENCY = { samples: 25, trust: 1, noise: 0 };
export const thinkFast = (v, random = Math.random) => move(v, random, EMERGENCY);
