// Line to the server. If it breaks, it reconnects by itself until the game is left.
import { server } from "./server-url.js";

const PING_INTERVAL = 15000, PONG_TIMEOUT = 5000; // sign of life, and how long to wait for the answer

export class Connection {
  /** @param {{path: () => string, hello: () => object, onMessage: (m: object) => void, onStatus: (online: boolean) => void}} o */
  constructor(o) {
    Object.assign(this, o); this.attempt = 0; this.closed = false;
    this.onVisibility = () => { if (document.hidden) this.send({ t: "away" }); else if (this.isOpen) { this.send({ t: "back" }); this.ping(); } else this.open(); };
    this.onOnline = () => { if (!this.isOpen) this.open(); };
    this.onPageHide = () => this.send({ t: "away" });
    document.addEventListener("visibilitychange", this.onVisibility); addEventListener("online", this.onOnline); addEventListener("pagehide", this.onPageHide);
    this.open();
  }
  get isOpen() { return this.ws?.readyState === WebSocket.OPEN; }
  open() {
    if (this.closed) return;
    this.detach(); clearTimeout(this.timer);
    const ws = this.ws = new WebSocket(server().replace(/^http/, "ws") + this.path());
    this.timer = setTimeout(() => this.handleDrop(), 10000);
    ws.onopen = () => { clearTimeout(this.timer); this.send(this.hello()); if (document.hidden) this.send({ t: "away" }); this.timer = setTimeout(() => this.ping(), PING_INTERVAL); };
    ws.onmessage = ({ data }) => {
      if (data === "pong") { clearTimeout(this.timer); this.timer = setTimeout(() => this.ping(), PING_INTERVAL); return; }
      if (this.attempt || !this.online) { this.attempt = 0; this.online = true; this.onStatus(true); }
      this.onMessage(JSON.parse(data));
    };
    ws.onclose = ({ code }) => { if (code >= 4001 && code <= 4004) this.disconnect(); else this.handleDrop(); };
  }
  ping() { clearTimeout(this.timer); if (!this.isOpen) return; this.ws.send("ping"); this.timer = setTimeout(() => this.handleDrop(), PONG_TIMEOUT); }
  handleDrop() {
    if (this.closed) return;
    this.detach(); clearTimeout(this.timer); this.online = false; this.onStatus(false);
    this.timer = setTimeout(() => this.open(), Math.min(8000, 500 * 2 ** this.attempt++));
  }
  /** Stop listening to the old line. A dead one otherwise reports its end only minutes later. */
  detach() { const w = this.ws; this.ws = null; if (!w) return; w.onopen = w.onmessage = w.onclose = null; try { w.close(); } catch { /* was never open */ } }
  send(m) { if (!this.isOpen) return false; this.ws.send(JSON.stringify(m)); return true; }
  disconnect() {
    this.closed = true; clearTimeout(this.timer); this.detach();
    document.removeEventListener("visibilitychange", this.onVisibility); removeEventListener("online", this.onOnline); removeEventListener("pagehide", this.onPageHide);
  }
}
