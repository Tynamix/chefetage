// Spielt übers Netz gegen den echten Server, ohne Anzeige: node werkzeug/netztest.cjs
// Gegen den Server im Internet: ADRESSE=https://… node werkzeug/netztest.cjs
const assert = require("node:assert/strict"), path = require("path"), { pathToFileURL } = require("url");
const { starteServer } = require("./server.cjs"), l = (f) => import(pathToFileURL(path.join(__dirname, "..", f)).href);
const ORIGIN = process.env.ADRESSE ? "https://chefetage.gh.implement.software" : "https://erlaubt.test", warte = (ms) => new Promise((f) => setTimeout(f, ms));
(async () => {
  const { fuelle, uebernimm } = await l("src/netz/spiegel.js"), { denke, sicht } = await l("src/ki/gegner.js"), { raeumeAb } = await l("src/regeln/spiel.js");
  const s = process.env.ADRESSE ? { adresse: process.env.ADRESSE, stoppe() {} } : await starteServer(), ws = s.adresse.replace("http", "ws");
  const auf = (pfad, headers = { Origin: ORIGIN }) => new Promise((f) => { const w = new WebSocket(ws + pfad, { headers }); w.onopen = () => f(w); w.onerror = () => f(null); });
  class Handy {
    constructor(name) { this.name = name; this.schluessel = "schluessel-geheim-" + name; this.fehler = []; this.zuege = 0; }
    async verbinde(pfad) {
      const w = this.w = await auf(pfad); assert.ok(w, "Verbindung");
      w.onmessage = ({ data }) => { if (data !== "pong") this.nimm(JSON.parse(data)); else this.pong = true; }; w.onclose = (e) => { if (this.w === w) this.zu = e.code; };
      this.sag({ t: "hallo", schluessel: this.schluessel, name: this.name }); return this;
    }
    sag(m) { this.w?.send(JSON.stringify(m)); }
    nimm(m) {
      if (m.t === "raum") this.raum = m; if (m.t === "fehler") this.fehler.push(m.art);
      if (m.t === "stand") { this.S = fuelle(m.S); this.nr = m.nr; this.ich = m.ich; if (m.zwingend) this.zwang = true; }
      if (m.t === "zug") { assert.equal(m.nr, this.nr + 1); assert.ok(uebernimm(this.S, m.antwort).ok); this.nr++; if (this.S.phase === "stich") raeumeAb(this.S); }
      if (m.t === "rechne") return this.sag({ t: "rechnung", nr: m.nr, antwort: denke(m.v) });
      if (m.t !== "stand" && m.t !== "zug" || this.stumm) return;
      if (this.S.phase === "abrechnung") this.sag({ t: "weiter" });
      else if (this.S.phase !== "ende" && this.S.dran === this.ich) { this.zuege++; this.sag({ t: "zug", nr: this.nr + 1, antwort: denke({ ...sicht(this.S), staerke: "leicht" }) }); }
    }
  }
  const bis = async (f, was) => { for (let i = 0; i < 1600; i++) { if (f()) return; await warte(25); } throw new Error("Dauert zu lange: " + was); };
  try {
    assert.equal(await auf("/neu", { Origin: "https://fremd.test" }), null, "fremde Seite abgewiesen"); assert.equal(await auf("/neu", {}), null);
    assert.equal(await (await fetch(s.adresse)).text(), "Chefetage: Der Server läuft.");
    const falsch = await new Handy("Kim").verbinde("/raum/ZZZZZ"); await bis(() => falsch.zu, "unbekannter Raum"); assert.deepEqual([falsch.fehler, falsch.zu], [["unbekannt"], 4004]);
    const kim = await new Handy("Kim").verbinde("/neu"); await bis(() => kim.raum, "Raum"); const { code } = kim.raum; assert.match(code, /^[A-Z]{5}$/);
    const alex = await new Handy("Alex").verbinde("/raum/" + code.toLowerCase()), toni = await new Handy("Toni").verbinde("/raum/" + code);
    await bis(() => kim.raum.plaetze.length === 3, "alle da"); kim.sag({ t: "computer" }); await bis(() => alex.raum.plaetze.length === 4, "Computer");
    kim.w.send("ping"); await bis(() => kim.pong, "Lebenszeichen"); kim.w.send("kein json"); kim.w.send("x".repeat(5000));
    const t = Date.now(); kim.sag({ t: "start", laenge: "mittel" });
    await bis(() => kim.S?.runde === 3, "Runde 3"); toni.stumm = true; toni.w.close();
    await bis(() => kim.raum.plaetze[2].da === false, "Abwesenheit"); await warte(500); const nr = kim.nr; await warte(300); assert.equal(kim.nr, nr, "wartet auf Toni"); toni.stumm = false;
    const spaet = await new Handy("Neu").verbinde("/raum/" + code); await bis(() => spaet.fehler.length, "zu spät"); assert.deepEqual(spaet.fehler, ["laeuft"]);
    await toni.verbinde("/raum/" + code); await bis(() => kim.S.runde >= 5, "geht weiter");
    const alt = alex.w; const zwei = new Handy("Alex"); alex.w = null; await zwei.verbinde("/raum/" + code); await bis(() => alt.readyState === 3, "altes Fenster zu"); 
    for (const h of [kim, zwei, toni]) h.fertig = () => h.S.phase === "ende"; await bis(() => [kim, zwei, toni].every((h) => h.fertig()), "Ende");
    assert.ok(alex.fehler.includes("woanders")); assert.deepEqual(kim.S.spieler.map((x) => x.punkte), toni.S.spieler.map((x) => x.punkte)); assert.ok(![kim, toni].some((h) => h.zwang));
    console.log("Partie über 10 Runden in", Date.now() - t, "ms, Züge", kim.nr);
    await bis(() => !kim.raum.laeuft, "Warteraum"); for (const h of [kim, zwei, toni]) h.sag({ t: "tschuess" }); await bis(() => kim.zu && zwei.zu && toni.zu, "Abschied");
    const weg = await new Handy("Kim").verbinde("/raum/" + code); await bis(() => weg.zu, "Raum gelöscht"); assert.deepEqual(weg.fehler, ["unbekannt"]);
    console.log("Alles gut");
  } finally { await s.stoppe(); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
