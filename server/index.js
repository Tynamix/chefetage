// Vermittlung für das Internetspiel auf Cloudflare. Je Raum läuft ein eigenes kleines Programm (Durable Object),
// das schläft, solange niemand etwas tut. Die Spielregeln stehen in raum.js und src/regeln.
import { DurableObject } from "cloudflare:workers";
import { neuerRaum, Raum } from "./raum.js";

const BUCHSTABEN = "ABCDEFGHJKLMNPRSTUVWXYZ", CODE = /^[A-Z]{5}$/; // ohne I, O und Q: zu leicht zu verwechseln
const STUMM = 50000; // so lange ohne Lebenszeichen, dann gilt die Verbindung als tot. Handys melden sich alle 15 Sekunden.
const zufall = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const neuerCode = () => Array.from({ length: 5 }, () => BUCHSTABEN[Math.floor(zufall() * BUCHSTABEN.length)]).join("");

export default {
  /** /neu eröffnet einen Raum, /raum/ABCDE betritt ihn. Beides direkt als WebSocket. */
  async fetch(anfrage, env) {
    const pfad = new URL(anfrage.url).pathname;
    if (anfrage.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response(pfad === "/" ? "Chefetage: Der Server läuft." : "Nicht gefunden", { status: pfad === "/" ? 200 : 404 });
    if (!env.ERLAUBT.split(" ").includes(anfrage.headers.get("Origin"))) return new Response("Diese Seite darf den Server nicht benutzen.", { status: 403 });
    const raum = (code) => env.RAUM.get(env.RAUM.idFromName(code), { locationHint: "weur" });
    if (pfad === "/neu") {
      for (let i = 0; i < 5; i++) { const code = neuerCode(), r = raum(code); if (await r.eroeffne(code)) return r.fetch(anfrage); }
      return new Response("Kein freier Raum", { status: 503 });
    }
    const code = pfad.match(/^\/raum\/([A-Za-z]{5})$/)?.[1].toUpperCase();
    return code && CODE.test(code) ? raum(code).fetch(anfrage) : new Response("Nicht gefunden", { status: 404 });
  },
};

export class Spielraum extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong")); // weckt den Raum nicht auf
    const d = ctx.storage.kv.get("raum"); this.raum = d ? this.belebe(d) : null;
  }
  belebe(d) { return new Raum(d, { zufall, sende: (id, m) => { const t = JSON.stringify(m); for (const ws of this.leitungen(id)) this.schicke(ws, t); } }); }
  leitungen(id) { return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN && ws.deserializeAttachment()?.id === id); }
  schicke(ws, t) { try { ws.send(t); } catch { /* gerade zugegangen, das meldet webSocketClose */ } }
  schliesse(ws, code, grund) { ws.serializeAttachment(null); try { ws.close(code, grund); } catch { /* schon zu */ } }

  eroeffne(code) {
    if (this.raum) return false;
    this.raum = this.belebe(neuerRaum(code, Date.now()));
    return true;
  }
  fetch() {
    const { 0: handy, 1: hier } = new WebSocketPair();
    this.ctx.acceptWebSocket(hier);
    if (!this.raum) { this.schicke(hier, '{"t":"fehler","art":"unbekannt"}'); this.schliesse(hier, 4004, "unbekannt"); }
    return new Response(null, { status: 101, webSocket: handy });
  }

  async webSocketMessage(ws, text) {
    let m; try { m = typeof text === "string" && text.length < 600 ? JSON.parse(text) : null; } catch { m = null; }
    if (!m || typeof m !== "object") return;
    if (!this.raum) { this.schicke(ws, '{"t":"fehler","art":"unbekannt"}'); this.schliesse(ws, 4004, "unbekannt"); return; }
    const id = ws.deserializeAttachment()?.id;
    if (m.t === "hallo") {
      if (id || typeof m.schluessel !== "string" || m.schluessel.length < 16) return;
      const { raum } = this, nr = raum.nummer(m.schluessel, m.name);
      for (const x of this.leitungen(nr)) { this.schicke(x, '{"t":"fehler","art":"woanders"}'); this.schliesse(x, 4001, "woanders"); }
      ws.serializeAttachment({ id: nr, seit: Date.now() });
      const e = raum.trittBei(m.schluessel, m.name);
      if (e.fehler) { this.schicke(ws, JSON.stringify({ t: "fehler", art: e.fehler })); this.schliesse(ws, 4003, e.fehler); }
    } else if (id) {
      this.raum.nachricht(id, m);
      if (m.t === "tschuess") this.schliesse(ws, 1000, "tschuess");
    }
    await this.merke();
  }
  async webSocketClose(ws) { await this.getrennt(ws); }
  async webSocketError(ws) { await this.getrennt(ws); }
  async getrennt(ws) {
    const id = ws.deserializeAttachment()?.id; if (!id || !this.raum) return;
    ws.serializeAttachment(null);
    if (this.leitungen(id).length) return; // hat sich inzwischen neu verbunden
    this.raum.geht(id); await this.merke();
  }

  async alarm() {
    if (!this.raum) return;
    const jetzt = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment(); if (!a?.id) continue;
      const zuletzt = Math.max(a.seit, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0);
      if (jetzt - zuletzt > STUMM && this.raum.platz(a.id)?.da) { this.schliesse(ws, 4008, "stumm"); if (!this.leitungen(a.id).length) this.raum.geht(a.id); }
    }
    this.raum.wecke();
    await this.merke();
  }
  /** Nach jeder Änderung: alles auf die Platte, Wecker stellen. Verlassene Räume verschwinden ganz. */
  async merke() {
    if (this.raum.abgelaufen) {
      for (const ws of this.ctx.getWebSockets()) this.schliesse(ws, 4004, "unbekannt");
      this.raum = null; await this.ctx.storage.deleteAll(); return;
    }
    this.ctx.storage.kv.put("raum", this.raum.d);
    await this.ctx.storage.setAlarm(this.raum.wann);
  }
}
