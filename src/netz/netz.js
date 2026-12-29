// Internetspiel am Handy: betritt einen Raum, merkt ihn sich und verteilt, was der Server schickt.
import { ladeEinstellungen, ladeRaum, merkeEinstellungen, merkeRaum } from "../speicher.js";
import { NetzPartie } from "./netzpartie.js";
import { Verbindung } from "./verbindung.js";

const FEHLER = {
  unbekannt: "Diesen Raum gibt es nicht mehr.", laeuft: "Die Partie läuft schon. Danach kannst du mitspielen.", voll: "Der Raum ist voll.",
  name: "Bitte gib deinen Namen ein.", raus: "Du bist nicht mehr in diesem Raum.", woanders: "Du spielst in einem anderen Fenster weiter.",
};
const codeAusLink = () => location.hash.match(/^#raum=([a-z]{5})$/i)?.[1].toUpperCase() ?? null;
export const linkZu = (code) => `${location.origin}${location.pathname}#raum=${code}`;

export class Netz {
  raum = null; verbindung = null; partie = null; verbunden = false; fehler = "";
  /** @param {{ansicht, denker, zeigeStart: () => void, zeigeSpiel: () => void, neuzeichnen: () => void}} o */
  constructor(o) {
    Object.assign(this, o);
    const e = ladeEinstellungen(); this.name = e.name || "";
    this.schluessel = e.geraet || Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
    if (!e.geraet) merkeEinstellungen({ geraet: this.schluessel });
    this.einladung = codeAusLink();
    addEventListener("hashchange", () => { const c = codeAusLink(); if (!c || c === this.code) return; if (this.verbindung) this.verlasse(); this.einladung = c; this.zeigeStart(); });
    // Schlafen soll das Handy erst, wenn hier länger niemand getippt hat
    addEventListener("pointerdown", () => { this.getippt = Date.now(); this.wachbleiben(); }, { capture: true });
  }
  get aktiv() { return !!this.verbindung; }
  /** Raum, in dem dieses Handy zuletzt war */
  get gemerkt() { return ladeRaum(); }
  merkeName(n) { this.name = n; merkeEinstellungen({ name: n }); }

  eroeffne() { this.verbinde(null); }
  trittBei(code) { this.verbinde(code); }
  verbinde(code) {
    this.verbindung?.beende(); this.code = code; this.raum = null; this.fehler = ""; this.verbunden = false;
    this.verbindung = new Verbindung({
      pfad: () => (this.code ? `/raum/${this.code}` : "/neu"), hallo: () => ({ t: "hallo", schluessel: this.schluessel, name: this.name.trim() }),
      beiNachricht: (m) => this.nimm(m), beiStatus: (da) => { this.verbunden = da; document.body.classList.toggle("getrennt", !da && !!this.raum); if (!this.partie) this.neuzeichnen(); },
    });
    this.neuzeichnen();
  }
  sende(m) { return !!this.verbindung?.sende(m); }

  nimm(m) {
    if (m.t === "raum") {
      this.raum = m; this.code = m.code; this.einladung = null; merkeRaum({ code: m.code, zeit: Date.now() });
      if (codeAusLink() !== m.code) history.replaceState(null, "", linkZu(m.code));
      // Die Partie ging zu Ende, während dieses Handy keine Verbindung hatte
      if (this.partie && !m.laeuft && !this.partie.istBei(m.nr)) this.zumRaum();
      else if (!this.partie) this.neuzeichnen(); else if (m.laeuft) this.partie.anwesenheit(m.plaetze);
    }
    if (m.t === "stand") {
      if (!this.partie) { this.partie = new NetzPartie(this.ansicht, (x) => this.sende(x)); this.zeigeSpiel(); this.wachbleiben(); }
      this.partie.plaetze = this.raum.plaetze; this.partie.stand(m);
    }
    if (m.t === "zug") this.partie?.zug(m);
    if (m.t === "wartet") this.partie?.wartet(m.auf);
    if (m.t === "rechne") this.denker.rechne(m.v).then((antwort) => this.sende({ t: "rechnung", nr: m.nr, antwort }));
    if (m.t === "fehler") this.beende(FEHLER[m.art] || "Das hat nicht geklappt.", m.art === "woanders" || m.art === "laeuft");
  }
  /** Partie vorbei, der Raum bleibt */
  zumRaum() { this.partie?.verlasse(); this.partie = null; this.zeigeStart(); }
  /** Mit Absicht gehen. In einer laufenden Partie übernimmt der Computer, zurück geht es jederzeit. */
  verlasse() { this.sende({ t: "tschuess" }); this.beende("", !!this.raum?.laeuft); }
  beende(fehler, merken) {
    this.verbindung?.beende(); this.verbindung = null; this.raum = null; this.fehler = fehler; this.einladung = null; document.body.classList.remove("getrennt");
    if (!merken) merkeRaum(null);
    this.code = null; if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    this.zumRaum(); this.sperre?.release().catch(() => {}); this.sperre = null;
  }
  async wachbleiben() {
    if (!this.partie || !navigator.wakeLock || document.hidden) return;
    clearTimeout(this.wachuhr); this.wachuhr = setTimeout(() => { this.sperre?.release().catch(() => {}); this.sperre = null; }, 5 * 60e3);
    if (this.sperre && !this.sperre.released) return;
    try { this.sperre = await navigator.wakeLock.request("screen"); } catch { this.sperre = null; }
  }
}
