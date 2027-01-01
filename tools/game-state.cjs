// Builds a game state in the middle of a game, the way the game itself saves it. Until then moves are random but legal.
const path = require("path"), { pathToFileURL } = require("url");
const build = async ({ names = ["Kim", "Gisela", "Herbert", "Renate", "Dieter", "Ingrid"], n = 4, humans = 1, gameLength = "full", round = 1, until = () => true, hookRule = false }) => {
  const l = (f) => import(pathToFileURL(path.join(__dirname, "../src", f)).href), R = await l("rules/game.js");
  const S = R.newGame({ gameLength, hookRule, players: names.slice(0, n).map((name, i) => ({ name, type: i < humans ? "human" : "computer", level: "easy" })) });
  for (;;) {
    if (S.round > round) return null;
    if (S.round === round && until(S)) return { "chefetage-game": { S, viewer: 0 } };
    if (S.phase === "ended") return null;
    if (S.phase === "scoring") R.newRound(S); else if (S.phase === "trick") R.collectTrick(S);
    else { const w = (x) => x[Math.floor(Math.random() * x.length)], a = S.phase === "trump" ? w([0, 1, 2, 3]) : S.phase === "bid" ? w([0, 1, 2, 3].filter((x) => x <= S.round && x !== R.forbiddenBid(S))) : w(R.playable(S)); (S.phase === "trump" ? R.chooseTrump : S.phase === "bid" ? R.placeBid : R.playCard)(S, a); }
  }
};
exports.makeState = async (o) => { for (let i = 0; i < 200; i++) { const s = await build(o); if (s) return s; } throw new Error("State not reached"); };
