// Online game on the phone: enters a room, remembers it and dispatches what the server sends.
import { loadSettings, loadRoom, saveSettings, saveRoom } from "../storage.js";
import { OnlineGame } from "./online-game.js";
import { Connection } from "./connection.js";

const ERRORS = {
  unknown: "Diesen Raum gibt es nicht mehr.", running: "Die Partie läuft schon. Danach kannst du mitspielen.", full: "Der Raum ist voll.",
  name: "Bitte gib deinen Namen ein.", kick: "Du bist nicht mehr in diesem Raum.", elsewhere: "Du spielst in einem anderen Fenster weiter.",
};
const codeFromLink = () => location.hash.match(/^#room=([a-z]{5})$/i)?.[1].toUpperCase() ?? null;
export const linkTo = (code) => `${location.origin}${location.pathname}#room=${code}`;

export class Network {
  room = null; connection = null; game = null; connected = false; error = "";
  /** @param {{view, thinker, showStart: () => void, showGame: () => void, redraw: () => void}} o */
  constructor(o) {
    Object.assign(this, o);
    const e = loadSettings(); this.name = e.name || "";
    this.token = e.device || Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
    if (!e.device) saveSettings({ device: this.token });
    this.invite = codeFromLink();
    addEventListener("hashchange", () => { const c = codeFromLink(); if (!c || c === this.code) return; if (this.connection) this.leave(); this.invite = c; this.showStart(); });
    // The phone should only go to sleep once nobody has tapped here for a while
    addEventListener("pointerdown", () => { this.tapped = Date.now(); this.keepAwake(); }, { capture: true });
  }
  get active() { return !!this.connection; }
  /** The room this phone was in last */
  get remembered() { return loadRoom(); }
  saveName(n) { this.name = n; saveSettings({ name: n }); }

  openRoom() { this.connect(null); }
  joinRoom(code) { this.connect(code); }
  connect(code) {
    this.connection?.disconnect(); this.code = code; this.room = null; this.error = ""; this.connected = false;
    this.connection = new Connection({
      path: () => (this.code ? `/room/${this.code}` : "/new"), hello: () => ({ t: "hello", token: this.token, name: this.name.trim() }),
      onMessage: (m) => this.receive(m), onStatus: (online) => { this.connected = online; document.body.classList.toggle("disconnected", !online && !!this.room); if (!this.game) this.redraw(); },
    });
    this.redraw();
  }
  send(m) { return !!this.connection?.send(m); }

  receive(m) {
    if (m.t === "room") {
      this.room = m; this.code = m.code; this.invite = null; saveRoom({ code: m.code, time: Date.now() });
      if (codeFromLink() !== m.code) history.replaceState(null, "", linkTo(m.code));
      // The game ended while this phone had no connection
      if (this.game && !m.running && !this.game.isAt(m.num)) this.toRoom();
      else if (!this.game) this.redraw(); else if (m.running) this.game.setPresence(m.seats);
    }
    if (m.t === "state") {
      if (!this.game) { this.game = new OnlineGame(this.view, (x) => this.send(x)); this.showGame(); this.keepAwake(); }
      this.game.seats = this.room.seats; this.game.applyState(m);
    }
    if (m.t === "move") this.game?.move(m);
    if (m.t === "waiting") this.game?.waiting(m.waitingFor);
    if (m.t === "compute") this.thinker.compute(m.v).then((answer) => this.send({ t: "computed", num: m.num, answer }));
    if (m.t === "error") this.disconnect(ERRORS[m.kind] || "Das hat nicht geklappt.", m.kind === "elsewhere" || m.kind === "running");
  }
  /** Game over, the room stays */
  toRoom() { this.game?.leave(); this.game = null; this.showStart(); }
  /** Leave on purpose. In a running game the computer takes over, coming back is possible at any time. */
  leave() { this.send({ t: "bye" }); this.disconnect("", !!this.room?.running); }
  disconnect(error, remember) {
    this.connection?.disconnect(); this.connection = null; this.room = null; this.error = error; this.invite = null; document.body.classList.remove("disconnected");
    if (!remember) saveRoom(null);
    this.code = null; if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    this.toRoom(); this.wakeLock?.release().catch(() => {}); this.wakeLock = null;
  }
  async keepAwake() {
    if (!this.game || !navigator.wakeLock || document.hidden) return;
    clearTimeout(this.awakeTimer); this.awakeTimer = setTimeout(() => { this.wakeLock?.release().catch(() => {}); this.wakeLock = null; }, 5 * 60e3);
    if (this.wakeLock && !this.wakeLock.released) return;
    try { this.wakeLock = await navigator.wakeLock.request("screen"); } catch { this.wakeLock = null; }
  }
}
