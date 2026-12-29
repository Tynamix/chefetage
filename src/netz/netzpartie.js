// Führt am Handy durch eine Partie im Internetspiel. Der Server entscheidet, hier wird nachgespielt und angezeigt.
// Gegenstück zu partie.js, die Ansicht merkt fast keinen Unterschied.
import * as R from "../regeln/spiel.js";
import { fuelle, uebernimm } from "./spiegel.js";

const FREMD = Symbol("Der Server hat für mich gespielt");
const ZURUECK = 3; // hinkt die Anzeige weiter hinterher, springt sie direkt zum aktuellen Stand

export class NetzPartie {
  netz = true; verdeckt = false; mehrereMenschen = false;
  S = null; nr = 0; partie = 0; blick = 0; lauf = 0;
  schlange = []; // Züge vom Server, die noch nicht gezeigt wurden
  plaetze = []; wartetAuf = [];
  constructor(ansicht, sende) { this.ansicht = ansicht; this.sende = sende; }

  // ---------- Vom Server ----------

  stand(m) {
    const bekannt = this.S && !m.neu && !m.zwingend && m.partie === this.partie && m.nr === this.nr + this.schlange.length;
    if (bekannt && this.schlange.length <= ZURUECK) return;
    const lauf = ++this.lauf;
    this.ansicht.brichAb();
    Object.assign(this, { S: fuelle(m.S), nr: m.nr, partie: m.partie, blick: m.ich, bereit: m.bereit, schlange: [], wartetAuf: [], meiner: null });
    setTimeout(() => { if (lauf === this.lauf) this.laufe(m.neu); }); // erst muss der alte Ablauf merken, dass er vorbei ist
  }
  zug(m) {
    if (!this.S) return;
    if (m.nr <= this.nr) { if (this.meiner?.nr === m.nr && this.meiner.antwort !== m.antwort) this.sende({ t: "stand" }); return; } // mein eigener kommt zurück
    if (m.nr !== this.nr + this.schlange.length + 1) { this.sende({ t: "stand" }); return; }
    this.schlange.push(m);
    if (this.ansicht.offen && this.S.dran === this.blick) this.ansicht.offen(FREMD); else this.klingel?.();
  }
  anwesenheit(plaetze) { this.plaetze = plaetze; if (this.ansicht.partie === this && !this.ansicht.inBilanz && this.S.phase !== "ende") { this.ansicht.zeigePlaetze(); this.zeigeWarten(); } }
  wartet(auf) { this.wartetAuf = auf; this.zeigeWarten(); }
  /** Passt der Stand hier zu dem, was der Server zuletzt gespielt hat? */
  istBei(nr) { return !!this.S && nr === this.nr + this.schlange.length; }
  fort(i) { const p = this.plaetze[i]; return !!p && !p.da; }

  zeigeWarten() {
    const { S, ansicht } = this;
    if (ansicht.inBilanz) { if (this.bereit) ansicht.warteAuf(this.wartetAuf.filter((i) => i !== this.blick).map((i) => S.spieler[i].name)); return; }
    if (S.dran !== this.blick && !this.schlange.length) ansicht.hinweis(this.fort(S.dran) && ["trumpf", "prognose", "spielen"].includes(S.phase) ? `${S.spieler[S.dran].name} ist gerade offline` : "");
  }
  verlasse() { this.lauf++; this.ansicht.brichAb(); }

  // ---------- Ablauf ----------

  async laufe(neu) {
    const lauf = this.lauf, { ansicht, S } = this, vorbei = () => lauf !== this.lauf;
    ansicht.partie = this;
    if (!neu) ansicht.zeige({ sofort: true });
    else { await ansicht.gib(); if (vorbei()) return; }
    for (;;) {
      if (S.phase === "ende") { const w = await ansicht.bilanz(true); if (!vorbei()) ansicht.beimBeenden(w); return; }
      if (S.phase === "abrechnung") { // weiter geht es mit dem nächsten Stand vom Server
        ansicht.bilanz(false, { beiWeiter: () => { this.bereit = true; this.sende({ t: "weiter" }); this.zeigeWarten(); } }); this.zeigeWarten(); return;
      }
      if (S.phase === "stich") {
        await ansicht.zeigeStich(); if (vorbei()) return;
        const { wer } = R.raeumeAb(S);
        await ansicht.raeumeStich(wer); if (vorbei()) return;
        continue;
      }
      ansicht.zeige();
      const wer = S.dran, phase = S.phase, ich = wer === this.blick;
      let antwort;
      if (this.schlange.length) {
        if (!ich) await ansicht.pause(S.spieler[wer].typ === "computer" || this.fort(wer) ? 0.42 : 0.1); if (vorbei()) return;
        ansicht.hinweis("");
        antwort = this.schlange.shift().antwort; this.nr++;
        if (!uebernimm(S, antwort, (a, b) => ansicht.tausche(a, b)).ok) { this.sende({ t: "stand" }); return; }
      } else if (ich) {
        navigator.vibrate?.(40);
        antwort = await ansicht.frage(S); if (vorbei()) return;
        if (antwort === FREMD) continue;
        const e = phase === "trumpf" ? R.waehleTrumpf(S, antwort) : phase === "prognose" ? R.sagePrognose(S, antwort) : R.spieleKarte(S, antwort);
        if (!e.ok) { ansicht.melde(e.fehler, true); continue; }
        this.meiner = { nr: ++this.nr, antwort }; this.sende({ t: "zug", ...this.meiner });
      } else {
        this.zeigeWarten();
        await new Promise((f) => { this.klingel = f; }); if (vorbei()) return;
        continue;
      }
      if (phase === "trumpf") await ansicht.trumpfGewaehlt(wer);
      else if (phase === "prognose") ansicht.prognoseGesagt(wer);
      else await ansicht.karteGespielt(wer, antwort);
      if (vorbei()) return;
    }
  }
}
