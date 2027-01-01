// Course of the game. The state is plain JSON and can be saved.
import { suit, shuffled, isBoss, isCoffee, sortHand } from "./cards.js";
import { legalCards, winningIndex } from "./trick.js";

export const GAME_LENGTHS = { short: 6, medium: 10, full: 60 };
export const roundCount = (n, gameLength) => Math.min(GAME_LENGTHS[gameLength], Math.floor(60 / n));
export const scoreFor = (bid, tricks) => (bid === tricks ? 20 + 10 * tricks : -10 * Math.abs(bid - tricks));

/** @param {{players: {name: string, type: "human"|"computer", level?: string}[], gameLength?: string, hookRule?: boolean}} o */
export function newGame(o, random = Math.random) {
  const n = o.players.length;
  if (n < 3 || n > 6) throw new Error("3 to 6 players");
  const S = {
    version: 1,
    gameLength: o.gameLength || "full",
    hookRule: !!o.hookRule, // bids must not add up to the number of tricks
    players: o.players.map((s) => ({ name: s.name, type: s.type, level: s.level || "medium", hand: [], bid: null, tricks: 0, score: 0 })),
    rounds: roundCount(n, o.gameLength || "full"),
    round: 0,
    dealer: Math.floor(random() * n),
    history: [], // per round: [{ bid, tricks, delta, score }, …]
  };
  newRound(S, random);
  return S;
}

export function newRound(S, random = Math.random) {
  const n = S.players.length, deck = shuffled(random);
  S.round++;
  if (S.round > 1) S.dealer = (S.dealer + 1) % n;
  S.players.forEach((s, i) => { s.hand = deck.slice(i * S.round, (i + 1) * S.round); s.bid = null; s.tricks = 0; });
  const rest = deck.slice(n * S.round);
  S.trumpCard = rest.length ? rest[0] : null;
  S.trump = S.trumpCard === null ? null : suit(S.trumpCard);
  S.trick = []; // { player, card }
  S.played = []; // all cards of the round, including those in the current trick
  S.voids = S.players.map(() => [false, false, false, false]); // who has shown to be out of a suit
  S.lastTrick = null;
  const dealerChooses = S.trumpCard !== null && isCoffee(S.trumpCard);
  S.phase = dealerChooses ? "trump" : "bid";
  S.turn = dealerChooses ? S.dealer : (S.dealer + 1) % n;
  sortHands(S);
}
const sortHands = (S) => S.players.forEach((s) => { s.hand = sortHand(s.hand, S.trump); });

export function chooseTrump(S, f) {
  if (S.phase !== "trump") return { ok: false, error: "Jetzt wird kein Trumpf gewählt." };
  if (![0, 1, 2, 3].includes(f)) return { ok: false, error: "Diese Abteilung gibt es nicht." };
  S.trump = f;
  S.phase = "bid";
  S.turn = (S.dealer + 1) % S.players.length;
  sortHands(S);
  return { ok: true };
}

/** The number the last player may not bid, otherwise null */
export function forbiddenBid(S) {
  if (!S.hookRule || S.phase !== "bid" || S.turn !== S.dealer) return null;
  const rest = S.round - S.players.reduce((a, s) => a + (s.bid || 0), 0);
  return rest >= 0 ? rest : null;
}
export function placeBid(S, bid) {
  if (S.phase !== "bid") return { ok: false, error: "Jetzt wird keine Prognose abgegeben." };
  if (!Number.isInteger(bid) || bid < 0 || bid > S.round) return { ok: false, error: `Möglich sind 0 bis ${S.round}.` };
  if (bid === forbiddenBid(S)) return { ok: false, error: `${bid} geht nicht, sonst gehen alle Prognosen auf.` };
  S.players[S.turn].bid = bid;
  if (S.turn === S.dealer) S.phase = "play";
  S.turn = (S.turn + 1) % S.players.length;
  return { ok: true };
}

export const playable = (S) => (S.phase === "play" ? legalCards(S.players[S.turn].hand, S.trick.map((x) => x.card)) : []);

export function playCard(S, k) {
  if (S.phase !== "play") return { ok: false, error: "Gerade kann keine Karte gespielt werden." };
  const s = S.players[S.turn];
  if (!s.hand.includes(k)) return { ok: false, error: "Diese Karte ist nicht auf der Hand." };
  if (!playable(S).includes(k)) return { ok: false, error: "Du musst bedienen." };
  return place(S, k);
}
/** Without checks: in an online game the server has already checked, and other hands are only placeholders here. */
export function place(S, k) {
  const s = S.players[S.turn];
  const onTable = S.trick.map((x) => x.card), f = onTable.find((x) => !isBoss(x));
  if (f !== undefined && !isCoffee(f) && suit(k) !== null && suit(k) !== suit(f)) S.voids[S.turn][suit(f)] = true;
  s.hand = s.hand.filter((x) => x !== k);
  S.trick.push({ player: S.turn, card: k });
  S.played.push(k);
  if (S.trick.length === S.players.length) S.phase = "trick";
  else S.turn = (S.turn + 1) % S.players.length;
  return { ok: true };
}

/** Collects a full trick. Then play goes on or the round is scored. */
export function collectTrick(S) {
  if (S.phase !== "trick") return { ok: false, error: "Der Stich ist noch nicht voll." };
  const player = S.trick[winningIndex(S.trick.map((x) => x.card), S.trump)].player;
  S.players[player].tricks++;
  S.lastTrick = { cards: S.trick, player };
  S.trick = [];
  S.turn = player;
  if (S.players[player].hand.length) { S.phase = "play"; return { ok: true, player }; }
  S.history.push(S.players.map((s) => {
    const delta = scoreFor(s.bid, s.tricks);
    s.score += delta;
    return { bid: s.bid, tricks: s.tricks, delta, score: s.score };
  }));
  S.phase = S.round >= S.rounds ? "ended" : "scoring";
  return { ok: true, player };
}

/** Places by score, ties share a place */
export function ranking(S) {
  return S.players.map((s, i) => ({ i, name: s.name, score: s.score, place: 1 + S.players.filter((t) => t.score > s.score).length }))
    .sort((a, b) => b.score - a.score);
}
