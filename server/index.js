// Relay for the online game on Cloudflare. Every room runs its own small program (Durable Object)
// that sleeps as long as nobody does anything. The game rules live in room.js and src/rules.
import { DurableObject } from "cloudflare:workers";
import { newRoom, Room } from "./room.js";

const LETTERS = "ABCDEFGHJKLMNPRSTUVWXYZ", CODE = /^[A-Z]{5}$/; // without I, O and Q: too easy to mix up
const SILENCE_LIMIT = 50000; // this long without a sign of life and the connection counts as dead. Phones check in every 15 seconds.
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const newCode = () => Array.from({ length: 5 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join("");

export default {
  /** /new opens a room, /room/ABCDE enters it. Both directly as a WebSocket. */
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response(path === "/" ? "Chefetage: the server is running." : "Not found", { status: path === "/" ? 200 : 404 });
    if (!env.ALLOWED_ORIGINS.split(" ").includes(request.headers.get("Origin"))) return new Response("This site may not use the server.", { status: 403 });
    const room = (code) => env.ROOM.get(env.ROOM.idFromName(code), { locationHint: "weur" });
    if (path === "/new") {
      for (let i = 0; i < 5; i++) { const code = newCode(), r = room(code); if (await r.openRoom(code)) return r.fetch(request); }
      return new Response("No free room", { status: 503 });
    }
    const code = path.match(/^\/room\/([A-Za-z]{5})$/)?.[1].toUpperCase();
    return code && CODE.test(code) ? room(code).fetch(request) : new Response("Not found", { status: 404 });
  },
};

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong")); // does not wake up the room
    const d = ctx.storage.kv.get("room"); this.room = d ? this.revive(d) : null;
  }
  revive(d) { return new Room(d, { random, send: (id, m) => { const t = JSON.stringify(m); for (const ws of this.sockets(id)) this.sendTo(ws, t); } }); }
  sockets(id) { return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN && ws.deserializeAttachment()?.id === id); }
  sendTo(ws, t) { try { ws.send(t); } catch { /* just closed, webSocketClose reports that */ } }
  closeSocket(ws, code, reason) { ws.serializeAttachment(null); try { ws.close(code, reason); } catch { /* already closed */ } }

  openRoom(code) {
    if (this.room) return false;
    this.room = this.revive(newRoom(code, Date.now()));
    return true;
  }
  fetch() {
    const { 0: phone, 1: local } = new WebSocketPair();
    this.ctx.acceptWebSocket(local);
    if (!this.room) { this.sendTo(local, '{"t":"error","kind":"unknown"}'); this.closeSocket(local, 4004, "unknown"); }
    return new Response(null, { status: 101, webSocket: phone });
  }

  async webSocketMessage(ws, text) {
    let m; try { m = typeof text === "string" && text.length < 600 ? JSON.parse(text) : null; } catch { m = null; }
    if (!m || typeof m !== "object") return;
    if (!this.room) { this.sendTo(ws, '{"t":"error","kind":"unknown"}'); this.closeSocket(ws, 4004, "unknown"); return; }
    const id = ws.deserializeAttachment()?.id;
    if (m.t === "hello") {
      if (id || typeof m.token !== "string" || m.token.length < 16) return;
      const { room } = this, num = room.idFor(m.token, m.name);
      for (const x of this.sockets(num)) { this.sendTo(x, '{"t":"error","kind":"elsewhere"}'); this.closeSocket(x, 4001, "elsewhere"); }
      ws.serializeAttachment({ id: num, since: Date.now() });
      const e = room.joinRoom(m.token, m.name);
      if (e.error) { this.sendTo(ws, JSON.stringify({ t: "error", kind: e.error })); this.closeSocket(ws, 4003, e.error); }
    } else if (id) {
      this.room.handleMessage(id, m);
      if (m.t === "bye") this.closeSocket(ws, 1000, "bye");
    }
    await this.save();
  }
  async webSocketClose(ws) { await this.handleDisconnect(ws); }
  async webSocketError(ws) { await this.handleDisconnect(ws); }
  async handleDisconnect(ws) {
    const id = ws.deserializeAttachment()?.id; if (!id || !this.room) return;
    ws.serializeAttachment(null);
    if (this.sockets(id).length) return; // has reconnected in the meantime
    this.room.goesOffline(id); await this.save();
  }

  async alarm() {
    if (!this.room) { await this.ctx.storage.deleteAll(); return; } // left over from an older version
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment(); if (!a?.id) continue;
      const lastSeen = Math.max(a.since, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0);
      if (now - lastSeen > SILENCE_LIMIT && this.room.seat(a.id)?.online) { this.closeSocket(ws, 4008, "silent"); if (!this.sockets(a.id).length) this.room.goesOffline(a.id); }
    }
    this.room.wake();
    await this.save();
  }
  /** After every change: write everything to disk, set the alarm. Abandoned rooms disappear completely. */
  async save() {
    if (this.room.expired) {
      for (const ws of this.ctx.getWebSockets()) this.closeSocket(ws, 4004, "unknown");
      this.room = null; await this.ctx.storage.deleteAll(); return;
    }
    this.ctx.storage.kv.put("room", this.room.d);
    await this.ctx.storage.setAlarm(this.room.nextWake);
  }
}
