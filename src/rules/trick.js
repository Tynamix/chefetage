// What may be played, and who wins? `trick` is the list of played cards in order.
import { suit, isBoss, isCoffee, rank } from "./cards.js";

/** Suit that has to be followed. null: free choice. */
export function requiredSuit(trick) {
  for (const k of trick) {
    if (isBoss(k)) continue;
    return isCoffee(k) ? null : suit(k);
  }
  return null;
}
export function legalCards(hand, trick) {
  const f = requiredSuit(trick);
  if (f === null || !hand.some((k) => suit(k) === f)) return hand.slice();
  return hand.filter((k) => suit(k) === f || suit(k) === null);
}
/** Index of the winning card in the trick */
export function winningIndex(trick, trump) {
  let pickBest = 0;
  for (let i = 0; i < trick.length; i++) {
    const k = trick[i], b = trick[pickBest];
    if (isCoffee(k)) return i;
    if (i === 0 || isBoss(k)) continue;
    if (isBoss(b)) { pickBest = i; continue; }
    const fk = suit(k), fb = suit(b);
    if (fk === fb ? rank(k) > rank(b) : fk === trump) pickBest = i;
  }
  return pickBest;
}
