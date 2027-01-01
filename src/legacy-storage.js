// Before the code became English, settings and saved games were stored under German names. This takes them over once.
// The German words here are data from old versions, they have to stay.
const KEYS = {
  geraet: "device", stumm: "muted", art: "kind", spieler: "players", typ: "type", staerke: "level", laenge: "gameLength", reibung: "hookRule",
  blick: "viewer", prognose: "bid", stiche: "tricks", punkte: "score", plus: "delta", runden: "rounds", runde: "round", geber: "dealer", verlauf: "history",
  trumpf: "trump", trumpfKarte: "trumpCard", stich: "trick", karte: "card", karten: "cards", wer: "player", gelegt: "played", blank: "voids", letzter: "lastTrick", dran: "turn",
};
const VALUES = {
  typ: { mensch: "human" }, art: { netz: "online", geraet: "device" }, tempo: { ruhig: "calm", flott: "fast" },
  staerke: { leicht: "easy", mittel: "medium", schwer: "hard" }, laenge: { kurz: "short", mittel: "medium", voll: "full" },
  phase: { trumpf: "trump", prognose: "bid", spielen: "play", stich: "trick", abrechnung: "scoring", ende: "ended" },
};
export function translate(x, key) {
  if (Array.isArray(x)) return x.map((e) => translate(e));
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [KEYS[k] ?? k, translate(v, k)]));
  return typeof x === "string" ? VALUES[key]?.[x] ?? x : x;
}

/** @param {Storage} storage */
export function migrate(storage) {
  for (const [from, to] of [["chefetage-einstellungen", "chefetage-settings"], ["chefetage-spiel", "chefetage-game"]]) {
    const old = storage.getItem(from); if (old === null) continue;
    if (storage.getItem(to) === null) try { storage.setItem(to, JSON.stringify(translate(JSON.parse(old)))); } catch { /* unreadable: start fresh */ }
    storage.removeItem(from);
  }
  storage.removeItem("chefetage-raum"); // rooms from before no longer exist on the server
}
