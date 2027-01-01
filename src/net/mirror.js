// The game state on the phone in an online game. The server sends other hands only as a number,
// so arbitrary unknown cards stand in for them here. At most six of them lie on the table, and only their backs are visible.
import * as R from "../rules/game.js";

/** Fills other hands with placeholders */
export function fillHands(S) {
  const known = new Set(S.played); if (S.trumpCard !== null) known.add(S.trumpCard);
  for (const s of S.players) for (const k of s.hand) if (k !== null) known.add(k);
  const unseen = Array.from({ length: 60 }, (_, k) => k).filter((k) => !known.has(k));
  for (const s of S.players) s.hand = s.hand.map((k) => k ?? unseen.pop());
  return S;
}
/** The player on turn plays k. If k is a placeholder elsewhere, it swaps places: `swap` is told which two cards. */
export function reveal(S, k, swap = () => {}) {
  const hand = S.players[S.turn].hand; if (hand.includes(k)) return;
  const j = Math.min(hand.length, 6) - 1, old = hand[j], elsewhere = S.players.find((s) => s.hand.includes(k));
  if (elsewhere) elsewhere.hand[elsewhere.hand.indexOf(k)] = old;
  hand[j] = k; swap(k, old);
}
/** Applies a move that the server has checked */
export function applyServerMove(S, answer, swap) {
  if (S.phase === "trump") return R.chooseTrump(S, answer);
  if (S.phase === "bid") return R.placeBid(S, answer);
  if (S.phase !== "play") return { ok: false, error: "Gerade ist niemand am Zug." };
  reveal(S, answer, swap);
  return R.place(S, answer);
}
