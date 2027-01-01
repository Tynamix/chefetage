// A room of the online game: who is in, what is allowed, who may see which cards.
// Knows neither Cloudflare nor the network. `d` is plain JSON and survives every restart.
import * as R from "../src/rules/game.js";
import { COMPUTER_NAMES } from "../src/rules/cards.js";
import { thinkFast, observe, LEVELS } from "../src/ai/opponent.js";

/** Milliseconds */
export const TIMEOUTS = {
  compute: 6000, // how long a phone may think on behalf of a computer player
  standIn: 45000, // then the computer plays for someone without a connection
  host: 90000, // then someone else becomes host of the lobby
  recheck: 60000, // how often to check whether everyone is still there
  purge: 24 * 3600e3,
};
const MAX = 6;

export const newRoom = (code, now) => ({ version: 1, code, seats: [], nextId: 1, host: null, level: "medium", hookRule: false, running: false, gameNo: 0, num: 0, S: null, ready: [], computing: null, deadline: null, lastActive: now });

/** The game state as seat `me` may see it: of other hands only the number of cards */
export const redact = (S, me) => ({ ...S, players: S.players.map((s, i) => (i === me ? s : { ...s, hand: s.hand.map(() => null) })) });

const clean = (name) => (typeof name === "string" ? name.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 12).trim() : "");

export class Room {
  /** @param {{send: (id: number, m: object) => void, now?: () => number, random?: () => number}} o */
  constructor(d, { send, now = Date.now, random = Math.random }) { this.d = d; this.send = send; this.now = now; this.random = random; }

  get humans() { return this.d.seats.filter((p) => p.type === "human"); }
  get present() { return this.humans.filter((p) => p.online); }
  seat(id) { return this.d.seats.find((p) => p.id === id); }
  get isEmpty() { return !this.humans.length; }
  broadcast(m) { for (const p of this.present) this.send(p.id, typeof m === "function" ? m(p) : m); }

  // ---------- Coming and going ----------

  /** Opening the same link in another browser yields a new token: then the name counts, but only while the seat is orphaned. */
  orphaned(name) { return this.humans.find((x) => !x.online && x.name.toLowerCase() === name.toLowerCase()); }
  /** Which id would someone with this token and name get? That way the socket is in place before the first message goes out. */
  idFor(token, name) { return (this.d.seats.find((x) => x.token === token) || this.orphaned(clean(name)))?.id ?? this.d.nextId; }
  /** @returns {{id: number} | {error: "name"|"running"|"full"}} */
  joinRoom(token, name) {
    const { d } = this; name = clean(name);
    let p = d.seats.find((x) => x.token === token) || this.orphaned(name);
    if (!p) {
      if (d.running) return { error: "running" };
      if (d.seats.length >= MAX) return { error: "full" };
      if (!name) return { error: "name" };
      p = { id: d.nextId++, type: "human", name: this.freeName(name) };
      d.seats.push(p); d.host ??= p.id;
    }
    p.token = token;
    this.comesOnline(p.id);
    return { id: p.id };
  }
  freeName(name, except) {
    const taken = (n) => this.d.seats.some((p) => p.id !== except && p.name.toLowerCase() === n.toLowerCase());
    if (!taken(name)) return name;
    for (let i = 2; ; i++) { const n = `${name.slice(0, 10)} ${i}`; if (!taken(n)) return n; }
  }
  comesOnline(id) {
    const p = this.seat(id); if (!p) return;
    p.online = true; p.standIn = false; p.since = this.now();
    this.sendRoom(); if (this.d.running) this.sendState(p);
    this.advance();
  }
  /** Connection lost or phone locked */
  goesOffline(id) {
    const p = this.seat(id); if (!p || !p.online) return;
    p.online = false; p.since = this.now();
    this.sendRoom(); this.advance();
  }
  /** Left on purpose: free the seat right away */
  leaves(id) {
    const { d } = this, p = this.seat(id); if (!p) return;
    p.online = false; p.since = this.now();
    if (d.running) p.standIn = true;
    else { d.seats = d.seats.filter((x) => x !== p); if (d.host === id) d.host = (this.present[0] || this.humans[0])?.id ?? null; }
    this.sendRoom(); this.advance();
  }

  // ---------- Messages from the phone ----------

  handleMessage(id, m) {
    const { d } = this, p = this.seat(id); if (!p) return;
    const isHost = d.host === id && !d.running;
    switch (m.t) {
      case "back": this.comesOnline(id); return;
      case "away": this.goesOffline(id); return;
      case "bye": this.leaves(id); return;
      case "name": { const n = clean(m.name); if (d.running || !n) return; p.name = this.freeName(n, id); break; }
      case "computer": if (!isHost || d.seats.length >= MAX) return; d.seats.push({ id: d.nextId++, type: "computer", name: COMPUTER_NAMES.find((k) => this.freeName(k) === k) }); break;
      case "kick": if (!isHost || m.id === id || !this.seat(m.id)) return; if (this.seat(m.id).online) this.send(m.id, { t: "error", kind: "kick" }); d.seats = d.seats.filter((x) => x.id !== m.id); break;
      case "rules": if (!isHost) return; if (Object.hasOwn(LEVELS, m.level)) d.level = m.level; if (typeof m.hookRule === "boolean") d.hookRule = m.hookRule; break;
      case "start": if (isHost) this.begin(Object.hasOwn(R.GAME_LENGTHS, m.gameLength) ? m.gameLength : "full"); return;
      case "move": this.move(p, m); return;
      case "computed": if (d.running && d.computing?.num === m.num && d.computing.helper === id) { if (!this.applyMove(m.answer)) this.applyMove(thinkFast(observe(d.S))); this.advance(); } return;
      case "state": if (d.running) this.sendState(p, { forced: true }); return;
      case "continue": if (d.running && d.S.phase === "scoring" && !d.ready.includes(id)) { d.ready.push(id); this.advance(); } return;
      default: return;
    }
    this.sendRoom();
  }
  move(p, m) {
    const { d } = this;
    const turn = d.running && ["trump", "bid", "play"].includes(d.S.phase) && d.seats[d.S.turn] === p;
    // Too late, duplicate or forbidden: the phone gets the real state and recovers
    if (!turn || m.num !== d.num + 1 || !this.applyMove(m.answer)) { if (d.running) this.sendState(p, { forced: true }); return; }
    this.advance();
  }

  // ---------- Game ----------

  begin(gameLength) {
    const { d } = this, n = d.seats.length; if (n < 3 || n > MAX) return;
    d.running = true; d.gameNo++; d.num++; d.ready = []; d.computing = null;
    for (const p of d.seats) p.standIn = false;
    d.S = R.newGame({ gameLength, hookRule: d.hookRule, players: d.seats.map((p) => ({ name: p.name, type: p.type, level: d.level })) }, this.random);
    this.sendRoom(); for (const p of this.present) this.sendState(p, { isNew: true });
    this.advance();
  }
  applyMove(answer) {
    const { d } = this, { S } = d, player = S.turn;
    const e = S.phase === "trump" ? R.chooseTrump(S, answer) : S.phase === "bid" ? R.placeBid(S, answer) : R.playCard(S, answer);
    if (!e.ok) return false;
    d.num++; d.computing = null; d.lastActive = this.now();
    this.broadcast({ t: "move", num: d.num, player, answer });
    if (S.phase === "trick") R.collectTrick(S);
    if (S.phase === "ended") { d.running = false; this.sendRoom(); }
    return true;
  }
  /** Moves the game on to the point where somebody is asked, and remembers when to check again */
  advance() {
    const { d } = this, schedule = (kind, until) => { d.deadline = { kind, until }; }, t = this.now();
    for (;;) {
      d.deadline = null;
      if (!this.present.length) { d.computing = null; return; } // nobody is watching: pause
      if (!d.running) { const l = this.seat(d.host); if (l && !l.online) schedule("host", l.since + TIMEOUTS.host); return; }
      const { S } = d;
      if (S.phase === "scoring") {
        const waiting = this.present.filter((p) => !d.ready.includes(p.id));
        if (waiting.length) { this.broadcast({ t: "waiting", waitingFor: waiting.map((p) => d.seats.indexOf(p)) }); schedule("recheck", t + TIMEOUTS.recheck); return; }
        R.newRound(S, this.random); d.num++; d.ready = [];
        for (const p of this.present) this.sendState(p, { isNew: true });
        continue;
      }
      const p = d.seats[S.turn];
      if (p.type === "human" && !p.standIn) {
        if (p.online) schedule("recheck", t + TIMEOUTS.recheck); else schedule("standIn", p.since + TIMEOUTS.standIn);
        return;
      }
      // For absent humans the server computes the move itself: their cards are none of any other phone's business.
      if (p.type === "human") { this.applyMove(thinkFast(observe(S))); continue; }
      const old = d.computing, helper = this.present.find((x) => x.id === old?.helper) || this.present.find((x) => x.id === d.host) || this.present[0];
      if (!old || old.num !== d.num || old.helper !== helper.id) { d.computing = { num: d.num, helper: helper.id, until: t + TIMEOUTS.compute }; this.send(helper.id, { t: "compute", num: d.num, v: observe(S) }); }
      schedule("compute", d.computing.until); return;
    }
  }
  /** A deadline has passed */
  wake() {
    const { d } = this, f = d.deadline; if (!f || f.until > this.now()) return;
    if (f.kind === "compute") this.applyMove(thinkFast(observe(d.S)));
    if (f.kind === "standIn") { d.seats[d.S.turn].standIn = true; this.sendRoom(); }
    if (f.kind === "host") { d.host = this.present[0].id; this.sendRoom(); }
    this.advance();
  }
  get expired() { return this.now() >= this.d.lastActive + TIMEOUTS.purge || this.isEmpty; }
  get nextWake() { return Math.min(this.d.deadline?.until ?? Infinity, this.d.lastActive + TIMEOUTS.purge); }

  // ---------- Reporting ----------

  sendRoom() {
    const { d } = this; d.lastActive = this.now();
    this.broadcast((me) => ({ t: "room", code: d.code, me: me.id, host: d.host, running: d.running, num: d.num, level: d.level, hookRule: d.hookRule, seats: d.seats.map(({ id, type, name, online, standIn }) => ({ id, type, name, online: type === "computer" || !!online, standIn: !!standIn })) }));
  }
  sendState(p, { isNew = false, forced = false } = {}) {
    const { d } = this, me = d.seats.indexOf(p);
    this.send(p.id, { t: "state", gameNo: d.gameNo, num: d.num, me, isNew, forced, S: redact(d.S, me), ready: d.ready.includes(p.id) });
  }
}
