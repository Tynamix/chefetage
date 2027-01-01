import test from "node:test";
import assert from "node:assert/strict";
import { TIMEOUTS, newRoom, Room } from "../server/room.js";
import { fillHands, applyServerMove } from "../src/net/mirror.js";
import { think } from "../src/ai/opponent.js";
import { playable, collectTrick, forbiddenBid } from "../src/rules/game.js";

const seededRandom = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

/** A room with imaginary phones. Each keeps its own game state, like the real one. */
function setup({ seed = 1, phones = {} } = {}) {
  let clock = 1e6; const outbox = [], random = seededRandom(seed);
  let room = new Room(newRoom("TESTS", clock), { send: (id, m) => outbox.push([id, JSON.parse(JSON.stringify(m))]), now: () => clock, random });
  const o = { phones, log: [], random, get room() { return room; }, advanceTime(ms) { clock += ms; room.wake(); }, restart() { room = new Room(JSON.parse(JSON.stringify(room.d)), { send: room.send, now: room.now, random }); } };
  o.join = (name) => { const r = room.joinRoom("s-" + name, name); if (r.id) phones[r.id] ??= { id: r.id, name }; return r; };
  o.say = (id, m) => room.handleMessage(id, JSON.parse(JSON.stringify(m)));
  o.drain = () => { while (outbox.length) { const [id, m] = outbox.shift(); o.log.push([id, m]); o.receive(id, m); } };
  o.receive = (id, m) => {
    const h = phones[id]; if (!h) return;
    if (m.t === "room") h.room = m;
    if (m.t === "error") h.error = m.kind;
    if (m.t === "state") { h.S = fillHands(m.S); h.num = m.num; h.me = m.me; }
    if (m.t === "move") { assert.equal(m.num, h.num + 1, "no gap"); assert.equal(m.player, h.S.turn); const e = applyServerMove(h.S, m.answer); assert.ok(e.ok, e.error); if (h.S.phase === "trick") collectTrick(h.S); h.num++; }
    if (m.t === "compute" && !h.lazy) o.say(id, { t: "computed", num: m.num, answer: think(m.v, random) });
  };
  /** Whoever is on turn plays by what their own phone knows */
  o.move = () => {
    const { S, seats } = room.d, h = phones[seats[S.turn].id], p = h.S; assert.equal(p.turn, h.me, "the phone knows it is its turn");
    const w = (x) => x[Math.floor(random() * x.length)], a = p.phase === "trump" ? w([0, 1, 2, 3]) : p.phase === "bid" ? w([0, 1, 2].filter((x) => x <= p.round && x !== forbiddenBid(p))) : w(playable(p));
    o.say(h.id, { t: "move", num: h.num + 1, answer: a });
  };
  return o;
}
/** Every phone has the same state as the server, except for the cards of others */
function assertInSync(o) {
  const stripped = (S, me) => JSON.stringify({ ...S, players: S.players.map((s, i) => ({ ...s, hand: i === me ? s.hand : s.hand.length })) });
  for (const h of Object.values(o.phones)) if (o.room.seat(h.id)?.online) { assert.equal(stripped(h.S, h.me), stripped(o.room.d.S, h.me)); assert.equal(new Set(h.S.players.flatMap((s) => s.hand)).size, h.S.players.reduce((a, s) => a + s.hand.length, 0), "no card twice"); }
}
function playUntil(o, done, each = () => {}) {
  for (let i = 0; i < 3000; i++) {
    o.drain(); if (done()) return; each(i); o.drain(); if (done()) return;
    const { d } = o.room;
    if (d.S.phase === "scoring") { for (const p of o.room.present) o.say(p.id, { t: "continue" }); continue; }
    const p = d.seats[d.S.turn]; if (p.type === "human" && p.online) o.move(); else o.advanceTime(TIMEOUTS.standIn);
  }
  assert.fail("never finishes");
}

test("Online game: whole games, all phones stay in sync", () => {
  for (const [humans, computer, seed] of [[2, 1, 3], [3, 0, 4], [4, 2, 5], [1, 5, 6]]) {
    const o = setup({ seed });
    for (let i = 0; i < humans; i++) assert.ok(o.join("M" + i).id);
    for (let i = 0; i < computer; i++) o.say(1, { t: "computer" });
    o.say(1, { t: "rules", level: "easy", hookRule: true });
    o.say(1, { t: "start", gameLength: "medium" }); assert.ok(o.room.d.running);
    playUntil(o, () => !o.room.d.running, (i) => { if (i % 7 === 0) o.restart(); if (o.room.d.S.phase !== "ended") assertInSync(o); });
    assert.equal(o.room.d.S.history.length, 10);
  }
});
test("No phone gets cards of others, except the helper those of the computers", () => {
  const o = setup({ seed: 9 }); for (const n of ["Kim", "Alex", "Toni"]) o.join(n); o.say(1, { t: "computer" }); o.say(1, { t: "start", gameLength: "medium" });
  playUntil(o, () => !o.room.d.running, () => {});
  for (const [id, m] of o.log) {
    const me = id - 1;
    if (m.t === "state") m.S.players.forEach((s, i) => assert.ok(s.hand.every((k) => (i === me ? k !== null : k === null))));
    else if (m.t === "compute") assert.equal(m.v.me, 3, "only the computer's hand");
    else assert.ok(!JSON.stringify(m).includes("hand") && !JSON.stringify(m).includes("s-"), "neither hands nor tokens: " + JSON.stringify(m));
  }
});
test("Forbidden, duplicate and foreign moves change nothing", () => {
  const o = setup({ seed: 2 }); for (const n of ["Kim", "Alex", "Toni"]) o.join(n); o.say(1, { t: "start" }); o.drain();
  const { d } = o.room, turn = d.seats[d.S.turn].id, other = (turn % 3) + 1, before = JSON.stringify(d.S);
  for (const [id, m] of [[other, { num: d.num + 1, answer: 0 }], [turn, { num: d.num, answer: 0 }], [turn, { num: d.num + 1, answer: 99 }], [turn, { num: d.num + 1, answer: "0" }], [turn, { num: d.num + 1 }], [turn, { num: d.num + 1, answer: { a: 1 } }]]) o.say(id, { t: "move", ...m });
  for (const id of [2, 3]) for (const t of ["start", "computer", "rules", "kick", "continue", "computed", "nonsense"]) o.say(id, { t, id: 1, level: "__proto__", num: d.num });
  assert.equal(JSON.stringify(d.S), before); assert.equal(d.seats.length, 3);
});
test("Without a connection the computer takes over, afterwards the player continues", () => {
  const o = setup({ seed: 8 }); for (const n of ["Kim", "Alex", "Toni"]) o.join(n); o.say(1, { t: "start", gameLength: "medium" }); o.drain();
  playUntil(o, () => o.room.d.S.round === 3); o.room.goesOffline(2); o.drain();
  const num = o.room.d.num; o.advanceTime(1000);
  playUntil(o, () => o.room.d.S.round === 4); assert.ok(o.room.seat(2).standIn); assert.ok(o.room.d.num > num);
  assert.equal(o.join("Alex").id, 2); o.drain(); assert.ok(!o.room.seat(2).standIn); assertInSync(o);
  // another browser, same name: only while the seat is orphaned
  assert.deepEqual(o.room.joinRoom("stranger", "Alex"), { error: "running" });
  o.room.goesOffline(2); assert.equal(o.room.joinRoom("new", "alex").id, 2); o.drain(); assertInSync(o);
  playUntil(o, () => !o.room.d.running);
});
test("If everyone is gone, the game waits", () => {
  const o = setup({ seed: 5 }); for (const n of ["Kim", "Alex"]) o.join(n); o.say(1, { t: "computer" }); o.say(1, { t: "start" }); o.drain();
  o.room.goesOffline(1); o.room.goesOffline(2); const { num } = o.room.d; o.advanceTime(3600e3); o.advanceTime(3600e3); assert.equal(o.room.d.num, num); assert.equal(o.room.d.deadline, null);
  assert.ok(!o.room.expired); o.join("Kim"); o.drain(); assertInSync(o); o.room.goesOffline(1); o.advanceTime(TIMEOUTS.purge); assert.ok(o.room.expired);
});
test("If the phone does not compute, the server steps in", () => {
  const o = setup({ seed: 7 }); o.join("Kim"); for (let i = 0; i < 2; i++) o.say(1, { t: "computer" }); o.phones[1].lazy = true; o.say(1, { t: "start", gameLength: "short" });
  for (let i = 0; i < 2000 && o.room.d.running; i++) { o.drain(); const { d } = o.room; if (d.S.phase === "scoring") o.say(1, { t: "continue" }); else if (d.S.turn === 0) o.move(); else o.advanceTime(TIMEOUTS.compute); }
  o.drain(); assert.ok(!o.room.d.running);
});
test("Lobby: names, seats, host", () => {
  const o = setup(); o.join("Kim"); assert.equal(o.room.joinRoom("s-2", "  kim ").id, 2); assert.equal(o.room.seat(2).name, "kim 2");
  assert.deepEqual(o.room.joinRoom("s-3", " \n "), { error: "name" }); assert.equal(o.room.joinRoom("s-4", "A name that is far too long").id, 3); assert.ok(o.room.seat(3).name.length <= 12);
  for (let i = 0; i < 5; i++) o.say(1, { t: "computer" }); assert.equal(o.room.d.seats.length, 6); assert.deepEqual(o.room.joinRoom("s-5", "Toni"), { error: "full" });
  o.say(1, { t: "kick", id: 3 }); assert.equal(o.room.d.seats.length, 5); o.say(1, { t: "kick", id: 1 }); assert.ok(o.room.seat(1));
  o.room.goesOffline(1); assert.equal(o.room.d.host, 1, "gone briefly, for example to send the link"); o.advanceTime(TIMEOUTS.host); assert.equal(o.room.d.host, 2);
  o.say(2, { t: "bye" }); assert.equal(o.room.d.host, 1); o.room.leaves(1); assert.ok(o.room.isEmpty && o.room.expired);
});
