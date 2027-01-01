// 60 cards: 4 suits (departments) with ranks 1 to 13, plus 4 bosses (always lose) and 4 coffee machines (always win).
export const SUITS = ["Rechenzentrum", "Vertrieb", "Werbung", "Buchhaltung"];
export const RANK_TITLES = [null, "Praktikant", "Lehrling", "Bote", "Tippkraft", "Telefonzentrale", "Sachbearbeitung", "Sekretariat", "Außendienst", "Fachkraft", "Abteilungsleitung", "Prokura", "Direktion", "Vorstand"];
export const CARD_COUNT = 60;
/** Names of the computer players */
export const COMPUTER_NAMES = ["Gisela", "Herbert", "Renate", "Dieter", "Ingrid", "Günter"];

export const isBoss = (k) => k >= 52 && k < 56;
export const isCoffee = (k) => k >= 56;
/** Suit 0 to 3, special cards have none */
export const suit = (k) => (k < 52 ? Math.floor(k / 13) : null);
export const rank = (k) => (k < 52 ? (k % 13) + 1 : null);
export const card = (f, w) => f * 13 + w - 1;
export const name = (k) => (isCoffee(k) ? "Kaffeemaschine" : isBoss(k) ? "Der Chef" : `${SUITS[suit(k)]} ${rank(k)}`);

/** Order in the hand: bosses, suits, trump, coffee machines */
export function sortHand(hand, trump = null) {
  const seat = (k) => (isBoss(k) ? k - 100 : isCoffee(k) ? 1000 + k : (suit(k) === trump ? 500 : 0) + k);
  return hand.slice().sort((a, b) => seat(a) - seat(b));
}

export function shuffled(random = Math.random) {
  const d = Array.from({ length: CARD_COUNT }, (_, i) => i);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
