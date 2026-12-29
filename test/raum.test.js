import test from "node:test";
import assert from "node:assert/strict";
import { FRIST, neuerRaum, Raum } from "../server/raum.js";
import { fuelle, uebernimm } from "../src/netz/spiegel.js";
import { denke } from "../src/ki/gegner.js";
import { darf, raeumeAb, verboten } from "../src/regeln/spiel.js";

const wuerfel = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

/** Ein Raum mit gedachten Handys. Jedes führt seinen eigenen Spielstand, wie das echte. */
function runde({ saat = 1, handys = {} } = {}) {
  let uhr = 1e6; const post = [], zufall = wuerfel(saat);
  let raum = new Raum(neuerRaum("TESTE", uhr), { sende: (id, m) => post.push([id, JSON.parse(JSON.stringify(m))]), jetzt: () => uhr, zufall });
  const o = { handys, log: [], zufall, get raum() { return raum; }, vor(ms) { uhr += ms; raum.wecke(); }, neustart() { raum = new Raum(JSON.parse(JSON.stringify(raum.d)), { sende: raum.sende, jetzt: raum.jetzt, zufall }); } };
  o.bei = (name) => { const r = raum.trittBei("s-" + name, name); if (r.id) handys[r.id] ??= { id: r.id, name }; return r; };
  o.sag = (id, m) => raum.nachricht(id, JSON.parse(JSON.stringify(m)));
  o.leere = () => { while (post.length) { const [id, m] = post.shift(); o.log.push([id, m]); o.empfange(id, m); } };
  o.empfange = (id, m) => {
    const h = handys[id]; if (!h) return;
    if (m.t === "raum") h.raum = m;
    if (m.t === "fehler") h.fehler = m.art;
    if (m.t === "stand") { h.S = fuelle(m.S); h.nr = m.nr; h.ich = m.ich; }
    if (m.t === "zug") { assert.equal(m.nr, h.nr + 1, "keine Lücke"); assert.equal(m.wer, h.S.dran); const e = uebernimm(h.S, m.antwort); assert.ok(e.ok, e.fehler); if (h.S.phase === "stich") raeumeAb(h.S); h.nr++; }
    if (m.t === "rechne" && !h.faul) o.sag(id, { t: "rechnung", nr: m.nr, antwort: denke(m.v, zufall) });
  };
  /** Wer am Zug ist, spielt nach dem, was sein eigenes Handy weiß */
  o.zug = () => {
    const { S, plaetze } = raum.d, h = handys[plaetze[S.dran].id], p = h.S; assert.equal(p.dran, h.ich, "das Handy weiß, dass es dran ist");
    const w = (x) => x[Math.floor(zufall() * x.length)], a = p.phase === "trumpf" ? w([0, 1, 2, 3]) : p.phase === "prognose" ? w([0, 1, 2].filter((x) => x <= p.runde && x !== verboten(p))) : w(darf(p));
    o.sag(h.id, { t: "zug", nr: h.nr + 1, antwort: a });
  };
  return o;
}
/** Jedes Handy hat denselben Stand wie der Server, fremde Karten ausgenommen */
function gleich(o) {
  const nackt = (S, ich) => JSON.stringify({ ...S, spieler: S.spieler.map((s, i) => ({ ...s, hand: i === ich ? s.hand : s.hand.length })) });
  for (const h of Object.values(o.handys)) if (o.raum.platz(h.id)?.da) { assert.equal(nackt(h.S, h.ich), nackt(o.raum.d.S, h.ich)); assert.equal(new Set(h.S.spieler.flatMap((s) => s.hand)).size, h.S.spieler.reduce((a, s) => a + s.hand.length, 0), "keine Karte doppelt"); }
}
function spieleBis(o, fertig, je = () => {}) {
  for (let i = 0; i < 3000; i++) {
    o.leere(); if (fertig()) return; je(i); o.leere(); if (fertig()) return;
    const { d } = o.raum;
    if (d.S.phase === "abrechnung") { for (const p of o.raum.anwesend) o.sag(p.id, { t: "weiter" }); continue; }
    const p = d.plaetze[d.S.dran]; if (p.typ === "mensch" && p.da) o.zug(); else o.vor(FRIST.vertreten);
  }
  assert.fail("wird nicht fertig");
}

test("Internetspiel: ganze Partien, alle Handys bleiben gleich", () => {
  for (const [menschen, computer, saat] of [[2, 1, 3], [3, 0, 4], [4, 2, 5], [1, 5, 6]]) {
    const o = runde({ saat });
    for (let i = 0; i < menschen; i++) assert.ok(o.bei("M" + i).id);
    for (let i = 0; i < computer; i++) o.sag(1, { t: "computer" });
    o.sag(1, { t: "regeln", staerke: "leicht", reibung: true });
    o.sag(1, { t: "start", laenge: "mittel" }); assert.ok(o.raum.d.laeuft);
    spieleBis(o, () => !o.raum.d.laeuft, (i) => { if (i % 7 === 0) o.neustart(); if (o.raum.d.S.phase !== "ende") gleich(o); });
    assert.equal(o.raum.d.S.verlauf.length, 10);
  }
});
test("Kein Handy bekommt fremde Karten, außer der Rechner die der Computer", () => {
  const o = runde({ saat: 9 }); for (const n of ["Kim", "Alex", "Toni"]) o.bei(n); o.sag(1, { t: "computer" }); o.sag(1, { t: "start", laenge: "mittel" });
  spieleBis(o, () => !o.raum.d.laeuft, () => {});
  for (const [id, m] of o.log) {
    const ich = id - 1;
    if (m.t === "stand") m.S.spieler.forEach((s, i) => assert.ok(s.hand.every((k) => (i === ich ? k !== null : k === null))));
    else if (m.t === "rechne") assert.equal(m.v.ich, 3, "nur die Hand des Computers");
    else assert.ok(!JSON.stringify(m).includes("hand") && !JSON.stringify(m).includes("s-"), "weder Hände noch Schlüssel: " + JSON.stringify(m));
  }
});
test("Verbotene, doppelte und fremde Züge ändern nichts", () => {
  const o = runde({ saat: 2 }); for (const n of ["Kim", "Alex", "Toni"]) o.bei(n); o.sag(1, { t: "start" }); o.leere();
  const { d } = o.raum, dran = d.plaetze[d.S.dran].id, anderer = (dran % 3) + 1, vorher = JSON.stringify(d.S);
  for (const [id, m] of [[anderer, { nr: d.nr + 1, antwort: 0 }], [dran, { nr: d.nr, antwort: 0 }], [dran, { nr: d.nr + 1, antwort: 99 }], [dran, { nr: d.nr + 1, antwort: "0" }], [dran, { nr: d.nr + 1 }], [dran, { nr: d.nr + 1, antwort: { a: 1 } }]]) o.sag(id, { t: "zug", ...m });
  for (const id of [2, 3]) for (const t of ["start", "computer", "regeln", "raus", "weiter", "rechnung", "quatsch"]) o.sag(id, { t, id: 1, staerke: "__proto__", nr: d.nr });
  assert.equal(JSON.stringify(d.S), vorher); assert.equal(d.plaetze.length, 3);
});
test("Ohne Verbindung übernimmt der Computer, danach geht es selbst weiter", () => {
  const o = runde({ saat: 8 }); for (const n of ["Kim", "Alex", "Toni"]) o.bei(n); o.sag(1, { t: "start", laenge: "mittel" }); o.leere();
  spieleBis(o, () => o.raum.d.S.runde === 3); o.raum.geht(2); o.leere();
  const nr = o.raum.d.nr; o.vor(1000);
  spieleBis(o, () => o.raum.d.S.runde === 4); assert.ok(o.raum.platz(2).vertreten); assert.ok(o.raum.d.nr > nr);
  assert.equal(o.bei("Alex").id, 2); o.leere(); assert.ok(!o.raum.platz(2).vertreten); gleich(o);
  // anderer Browser, gleicher Name: nur solange der Platz verwaist ist
  assert.deepEqual(o.raum.trittBei("fremd", "Alex"), { fehler: "laeuft" });
  o.raum.geht(2); assert.equal(o.raum.trittBei("neu", "alex").id, 2); o.leere(); gleich(o);
  spieleBis(o, () => !o.raum.d.laeuft);
});
test("Sind alle weg, wartet die Partie", () => {
  const o = runde({ saat: 5 }); for (const n of ["Kim", "Alex"]) o.bei(n); o.sag(1, { t: "computer" }); o.sag(1, { t: "start" }); o.leere();
  o.raum.geht(1); o.raum.geht(2); const { nr } = o.raum.d; o.vor(3600e3); o.vor(3600e3); assert.equal(o.raum.d.nr, nr); assert.equal(o.raum.d.frist, null);
  assert.ok(!o.raum.abgelaufen); o.bei("Kim"); o.leere(); gleich(o); o.raum.geht(1); o.vor(FRIST.loeschen); assert.ok(o.raum.abgelaufen);
});
test("Rechnet das Handy nicht, springt der Server ein", () => {
  const o = runde({ saat: 7 }); o.bei("Kim"); for (let i = 0; i < 2; i++) o.sag(1, { t: "computer" }); o.handys[1].faul = true; o.sag(1, { t: "start", laenge: "kurz" });
  for (let i = 0; i < 2000 && o.raum.d.laeuft; i++) { o.leere(); const { d } = o.raum; if (d.S.phase === "abrechnung") o.sag(1, { t: "weiter" }); else if (d.S.dran === 0) o.zug(); else o.vor(FRIST.rechnen); }
  o.leere(); assert.ok(!o.raum.d.laeuft);
});
test("Warteraum: Namen, Plätze, Leitung", () => {
  const o = runde(); o.bei("Kim"); assert.equal(o.raum.trittBei("s-2", "  kim ").id, 2); assert.equal(o.raum.platz(2).name, "kim 2");
  assert.deepEqual(o.raum.trittBei("s-3", " \n "), { fehler: "name" }); assert.equal(o.raum.trittBei("s-4", "Ein viel zu langer Name").id, 3); assert.ok(o.raum.platz(3).name.length <= 12);
  for (let i = 0; i < 5; i++) o.sag(1, { t: "computer" }); assert.equal(o.raum.d.plaetze.length, 6); assert.deepEqual(o.raum.trittBei("s-5", "Toni"), { fehler: "voll" });
  o.sag(1, { t: "raus", id: 3 }); assert.equal(o.raum.d.plaetze.length, 5); o.sag(1, { t: "raus", id: 1 }); assert.ok(o.raum.platz(1));
  o.raum.geht(1); assert.equal(o.raum.d.leitung, 1, "kurz weg, zum Beispiel um den Link zu verschicken"); o.vor(FRIST.leitung); assert.equal(o.raum.d.leitung, 2);
  o.sag(2, { t: "tschuess" }); assert.equal(o.raum.d.leitung, 1); o.raum.verlaesst(1); assert.ok(o.raum.leer && o.raum.abgelaufen);
});
