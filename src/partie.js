// Führt durch ein Spiel: wer ist dran, wann zieht der Computer, wann wird das Handy weitergereicht, was wird gespeichert.
import * as R from "./regeln/spiel.js";
import { merkeSpiel } from "./speicher.js";

export class Partie {
  constructor(ansicht, denker) { this.ansicht = ansicht; this.denker = denker; this.lauf = 0; this.S = null; }

  beginne(optionen) {
    this.S = R.neuesSpiel(optionen);
    this.blick = this.S.spieler.findIndex((s) => s.typ === "mensch");
    this.verdeckt = this.mehrereMenschen;
    this.neu = true;
    return this.laufe();
  }
  setzeFort({ S, blick }) {
    this.S = S; this.blick = blick; this.verdeckt = this.mehrereMenschen; this.neu = false;
    return this.laufe();
  }
  verlasse() { this.lauf++; this.ansicht.brichAb(); }
  get mehrereMenschen() { return this.S.spieler.filter((s) => s.typ === "mensch").length > 1; }
  get spieler() { return this.S.spieler[this.S.dran]; }
  merke() { merkeSpiel(this.S.phase === "ende" ? null : { S: this.S, blick: this.blick }); }

  async laufe() {
    const lauf = ++this.lauf, { ansicht } = this, vorbei = () => lauf !== this.lauf;
    ansicht.partie = this;
    if (!this.neu) ansicht.zeige({ sofort: true });
    for (;;) {
      const { S } = this;
      if (this.neu) {
        this.neu = false; this.merke();
        await ansicht.gib(); if (vorbei()) return;
      }
      if (S.phase === "abrechnung" || S.phase === "ende") {
        this.merke();
        const weiter = await ansicht.bilanz(S.phase === "ende"); if (vorbei()) return;
        if (S.phase === "ende") return ansicht.beimBeenden(weiter);
        R.neueRunde(S); this.neu = true; this.verdeckt = this.mehrereMenschen;
        continue;
      }
      if (S.phase === "stich") {
        await ansicht.zeigeStich(); if (vorbei()) return;
        const { wer } = R.raeumeAb(S); this.merke();
        await ansicht.raeumeStich(wer); if (vorbei()) return;
        continue;
      }
      let antwort;
      if (this.spieler.typ === "computer") {
        ansicht.zeige();
        const denkt = this.denker.frage(S);
        await ansicht.pause(S.phase === "spielen" ? 0.42 : 0.5);
        antwort = await denkt; if (vorbei()) return;
      } else {
        if (this.verdeckt || this.blick !== S.dran) {
          this.verdeckt = true; this.blick = S.dran; ansicht.zeige();
          if (this.mehrereMenschen) await ansicht.sichtschutz(this.spieler.name);
          if (vorbei()) return;
          this.verdeckt = false;
        }
        ansicht.zeige();
        antwort = await ansicht.frage(S); if (vorbei()) return;
      }
      const wer = S.dran, phase = S.phase, mensch = this.spieler.typ === "mensch";
      const e = phase === "trumpf" ? R.waehleTrumpf(S, antwort) : phase === "prognose" ? R.sagePrognose(S, antwort) : R.spieleKarte(S, antwort);
      if (!e.ok) { ansicht.melde(e.fehler, true); continue; }
      this.merke();
      if (phase === "trumpf") await ansicht.trumpfGewaehlt(wer);
      else if (phase === "prognose") ansicht.prognoseGesagt(wer);
      else await ansicht.karteGespielt(wer, antwort);
      if (vorbei()) return;
      if (mensch && this.mehrereMenschen && S.phase !== "stich") { this.verdeckt = true; ansicht.zeige(); }
    }
  }
}
