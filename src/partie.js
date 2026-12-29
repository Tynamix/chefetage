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
    this.verpasst = new Set();
    return this.laufe();
  }
  setzeFort({ S, blick }) {
    this.S = S; this.blick = blick; this.verdeckt = this.mehrereMenschen; this.neu = false; this.uebergabe = null;
    this.verpasst = new Set(S.letzter ? this.menschen : []);
    return this.laufe();
  }
  verlasse() { this.lauf++; this.ansicht.brichAb(); }
  get menschen() { return this.S.spieler.flatMap((s, i) => (s.typ === "mensch" ? [i] : [])); }
  get mehrereMenschen() { return this.menschen.length > 1; }
  /** Wer braucht das Handy als Nächstes? null, wenn das erst der Stich entscheidet. */
  get naechsterMensch() {
    const { S } = this, n = S.spieler.length, offen = S.phase === "spielen" ? n - S.stich.length : n;
    for (let k = 0; k < offen; k++) { const i = (S.dran + k) % n; if (S.spieler[i].typ === "mensch") return i; }
    return null;
  }
  /** Handy an Spieler i: Der Tisch dreht sich, die Hand bleibt verdeckt, bis i sie aufdeckt. Computer spielen solange weiter. */
  gibWeiter(i) {
    const lauf = this.lauf;
    this.blick = i; this.verdeckt = true; this.ansicht.zeige();
    this.uebergabe = this.ansicht.uebergib(i, this.verpasst.has(i)).then(() => {
      if (lauf !== this.lauf) return;
      this.verpasst.delete(i); this.verdeckt = false; this.ansicht.zeige();
    });
  }
  get spieler() { return this.S.spieler[this.S.dran]; }
  merke() { merkeSpiel(this.S.phase === "ende" ? null : { S: this.S, blick: this.blick }); }

  async laufe() {
    const lauf = ++this.lauf, { ansicht } = this, vorbei = () => lauf !== this.lauf;
    ansicht.partie = this;
    if (!this.neu) ansicht.zeige({ sofort: true });
    for (;;) {
      const { S } = this;
      if (this.neu) {
        this.neu = false; this.uebergabe = null; this.verpasst.clear();
        if (this.mehrereMenschen) this.blick = this.naechsterMensch;
        this.merke();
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
        for (const i of this.menschen) if (i !== this.blick) this.verpasst.add(i);
        await ansicht.raeumeStich(wer); if (vorbei()) return;
        continue;
      }
      if (this.mehrereMenschen) {
        const i = this.naechsterMensch;
        if (i !== null && (i !== this.blick || (this.verdeckt && !this.uebergabe))) this.gibWeiter(i);
      }
      let antwort;
      if (this.spieler.typ === "computer") {
        ansicht.zeige();
        const denkt = this.denker.frage(S);
        await ansicht.pause(S.phase === "spielen" ? 0.42 : 0.5);
        antwort = await denkt; if (vorbei()) return;
      } else {
        await this.uebergabe; if (vorbei()) return;
        ansicht.zeige();
        antwort = await ansicht.frage(S); if (vorbei()) return;
      }
      const wer = S.dran, phase = S.phase;
      const e = phase === "trumpf" ? R.waehleTrumpf(S, antwort) : phase === "prognose" ? R.sagePrognose(S, antwort) : R.spieleKarte(S, antwort);
      if (!e.ok) { ansicht.melde(e.fehler, true); continue; }
      this.merke();
      if (phase === "trumpf") await ansicht.trumpfGewaehlt(wer);
      else if (phase === "prognose") ansicht.prognoseGesagt(wer);
      else await ansicht.karteGespielt(wer, antwort);
      if (vorbei()) return;
    }
  }
}
