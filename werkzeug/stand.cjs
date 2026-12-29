// Baut einen Spielstand mitten in der Partie, so wie ihn das Spiel selbst speichert. Gespielt wird bis dahin zufällig, aber regelgerecht.
const pfad = require("path"), { pathToFileURL } = require("url");
const baue = async ({ namen = ["Kim", "Gisela", "Herbert", "Renate", "Dieter", "Ingrid"], n = 4, menschen = 1, laenge = "voll", runde = 1, bis = () => true, reibung = false }) => {
  const l = (f) => import(pathToFileURL(pfad.join(__dirname, "../src", f)).href), R = await l("regeln/spiel.js");
  const S = R.neuesSpiel({ laenge, reibung, spieler: namen.slice(0, n).map((name, i) => ({ name, typ: i < menschen ? "mensch" : "computer", staerke: "leicht" })) });
  for (;;) {
    if (S.runde > runde) return null;
    if (S.runde === runde && bis(S)) return { "chefetage-spiel": { S, blick: 0 } };
    if (S.phase === "ende") return null;
    if (S.phase === "abrechnung") R.neueRunde(S); else if (S.phase === "stich") R.raeumeAb(S);
    else { const w = (x) => x[Math.floor(Math.random() * x.length)], a = S.phase === "trumpf" ? w([0, 1, 2, 3]) : S.phase === "prognose" ? w([0, 1, 2, 3].filter((x) => x <= S.runde && x !== R.verboten(S))) : w(R.darf(S)); (S.phase === "trumpf" ? R.waehleTrumpf : S.phase === "prognose" ? R.sagePrognose : R.spieleKarte)(S, a); }
  }
};
exports.stand = async (o) => { for (let i = 0; i < 200; i++) { const s = await baue(o); if (s) return s; } throw new Error("Stand nicht erreicht"); };
