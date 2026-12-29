// Leitung zum Server. Bricht sie ab, verbindet sie sich von selbst neu, bis man das Spiel verlässt.
import { server } from "./adresse.js";

const PULS = 15000, GEDULD = 5000; // Lebenszeichen, und wie lange auf die Antwort gewartet wird

export class Verbindung {
  /** @param {{pfad: () => string, hallo: () => object, beiNachricht: (m: object) => void, beiStatus: (da: boolean) => void}} o */
  constructor(o) {
    Object.assign(this, o); this.versuch = 0; this.ende = false;
    this.beiSicht = () => { if (document.hidden) this.sende({ t: "weg" }); else if (this.offen) { this.sende({ t: "da" }); this.puls(); } else this.oeffne(); };
    this.beiNetz = () => { if (!this.offen) this.oeffne(); };
    this.beiWeg = () => this.sende({ t: "weg" });
    document.addEventListener("visibilitychange", this.beiSicht); addEventListener("online", this.beiNetz); addEventListener("pagehide", this.beiWeg);
    this.oeffne();
  }
  get offen() { return this.ws?.readyState === WebSocket.OPEN; }
  oeffne() {
    if (this.ende) return;
    this.loese(); clearTimeout(this.uhr);
    const ws = this.ws = new WebSocket(server().replace(/^http/, "ws") + this.pfad());
    this.uhr = setTimeout(() => this.abgerissen(), 10000);
    ws.onopen = () => { clearTimeout(this.uhr); this.sende(this.hallo()); if (document.hidden) this.sende({ t: "weg" }); this.uhr = setTimeout(() => this.puls(), PULS); };
    ws.onmessage = ({ data }) => {
      if (data === "pong") { clearTimeout(this.uhr); this.uhr = setTimeout(() => this.puls(), PULS); return; }
      if (this.versuch || !this.da) { this.versuch = 0; this.da = true; this.beiStatus(true); }
      this.beiNachricht(JSON.parse(data));
    };
    ws.onclose = ({ code }) => { if (code >= 4001 && code <= 4004) this.beende(); else this.abgerissen(); };
  }
  puls() { clearTimeout(this.uhr); if (!this.offen) return; this.ws.send("ping"); this.uhr = setTimeout(() => this.abgerissen(), GEDULD); }
  abgerissen() {
    if (this.ende) return;
    this.loese(); clearTimeout(this.uhr); this.da = false; this.beiStatus(false);
    this.uhr = setTimeout(() => this.oeffne(), Math.min(8000, 500 * 2 ** this.versuch++));
  }
  /** Alte Leitung nicht mehr anhören. Eine tote meldet ihr Ende sonst erst Minuten später. */
  loese() { const w = this.ws; this.ws = null; if (!w) return; w.onopen = w.onmessage = w.onclose = null; try { w.close(); } catch { /* war nie offen */ } }
  sende(m) { if (!this.offen) return false; this.ws.send(JSON.stringify(m)); return true; }
  beende() {
    this.ende = true; clearTimeout(this.uhr); this.loese();
    document.removeEventListener("visibilitychange", this.beiSicht); removeEventListener("online", this.beiNetz); removeEventListener("pagehide", this.beiWeg);
  }
}
