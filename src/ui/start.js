// Startbild: wer spielt mit, wie stark.
import { KOLLEGEN } from "../regeln/karten.js";
import { rundenZahl } from "../regeln/spiel.js";
import { ladeEinstellungen, ladeSpiel, merkeEinstellungen } from "../speicher.js";
import * as klang from "../klang.js";
import { regeln, wahl, zeile } from "./dialoge.js";
import { server } from "../netz/adresse.js";
import { $, el } from "./dom.js";
import { Warteraum } from "./warteraum.js";

export const STAERKE = [["leicht", "Azubi"], ["mittel", "Profi"], ["schwer", "Fuchs"]];

export class Start {
  constructor({ beginne, fortsetzen, netz }) {
    this.beginne = beginne; this.fortsetzen = fortsetzen; this.netz = netz; this.warteraum = new Warteraum(netz);
    const e = ladeEinstellungen(); this.art = server() && (netz.einladung || e.art === "netz") ? "netz" : "geraet";
    this.o = { spieler: [{ typ: "mensch", name: "" }, { typ: "computer", name: "Gisela" }, { typ: "computer", name: "Herbert" }, { typ: "computer", name: "Renate" }], staerke: "mittel", reibung: false, ...e.start };
  }
  /** Wie bei Wizard: so viele Runden, bis alle 60 Karten verteilt sind. Nur Tests kürzen das ab. */
  laenge = "voll";
  merke() { merkeEinstellungen({ start: this.o }); }
  optionen() {
    let nr = 0;
    return { laenge: this.laenge, reibung: this.o.reibung, spieler: this.o.spieler.map((s) => (s.typ === "mensch" ? { typ: "mensch", name: s.name.trim() || `Spieler ${++nr}` } : { typ: "computer", name: s.name, staerke: this.o.staerke })) };
  }
  zeige() {
    const { netz } = this, kopf = [];
    if (server()) {
      if (netz.aktiv || netz.einladung || netz.fehler) this.art = "netz";
      const r = !netz.aktiv && netz.gemerkt;
      if (r && r.code !== netz.einladung) kopf.push(el("button", { type: "button", class: "fortsetzen", onclick: () => { this.art = "netz"; netz.trittBei(r.code); } }, el("b", {}, "Zurück ins Internetspiel"), `Raum ${r.code}`));
      if (!netz.aktiv && !netz.einladung) kopf.push(wahl("Spielart", [["geraet", "An einem Gerät"], ["netz", "Übers Internet"]], this.art, (w) => { this.art = w; netz.fehler = ""; merkeEinstellungen({ art: w }); this.zeige(); }));
      if (this.art === "netz") {
        const feld = document.activeElement, war = feld && $("start").contains(feld) && feld.tagName === "INPUT" ? feld : null, stelle = war?.selectionStart;
        $("start").replaceChildren(...kopf, ...this.warteraum.inhalt());
        if (war?.isConnected) { war.focus(); war.setSelectionRange(stelle, stelle); } // jemand tritt bei, während ich meinen Namen tippe
        return;
      }
    }
    const { o } = this, alt = ladeSpiel(), n = o.spieler.length, menschen = o.spieler.filter((s) => s.typ === "mensch").length, fehlen = 3 - n;
    const neu = () => { this.merke(); klang.spiele("taste"); this.zeige(); };
    const dazu = (typ) => { o.spieler.push(typ === "mensch" ? { typ, name: "" } : { typ, name: KOLLEGEN.find((k) => !o.spieler.some((s) => s.name === k)) }); neu(); };
    $("start").replaceChildren(...kopf,
      alt && el("button", { type: "button", class: "fortsetzen", onclick: () => this.fortsetzen(alt) }, el("b", {}, "Weiterspielen"), `Runde ${alt.S.runde} von ${alt.S.runden}, ${alt.S.spieler.map((s) => s.name).join(", ")}`) || "",
      el("ul", { class: "besetzung", "aria-label": "Mitspieler" }, o.spieler.map((s, i) => el("li", { class: s.typ },
        s.typ === "mensch" ? el("input", { type: "text", maxlength: 12, autocomplete: "off", "aria-label": `Name von Mensch ${i + 1}`, placeholder: menschen === 1 ? "Dein Name" : "Name", value: s.name, oninput: (e) => { s.name = e.target.value; this.merke(); } }) : el("span", {}, s.name),
        el("small", {}, s.typ === "mensch" ? "Mensch" : "Computer"),
        (s.typ === "computer" || menschen > 1) && el("button", { type: "button", class: "weg", "aria-label": `${s.name || "Mensch"} entfernen`, onclick: () => { o.spieler.splice(i, 1); neu(); } }, "×"))),
        n < 6 && el("li", { class: "dazu" }, el("button", { type: "button", onclick: () => dazu("mensch") }, el("b", {}, "+"), "Mensch"), el("button", { type: "button", onclick: () => dazu("computer") }, el("b", {}, "+"), "Computer"))),
      menschen < n && zeile("Computer", wahl("Stärke der Computer", STAERKE, o.staerke, (w) => { o.staerke = w; this.merke(); })) || "",
      zeile("Prognosen dürfen aufgehen", wahl("Dürfen die Prognosen zusammen aufgehen?", [[false, "ja"], [true, "nein"]], o.reibung, (w) => { o.reibung = w; this.merke(); })),
      el("div", { class: "knoepfe" }, el("button", { type: "button", onclick: regeln }, "Regeln"), el("button", { type: "button", class: "haupt", disabled: fehlen > 0, onclick: () => this.beginne(this.optionen()) }, fehlen > 0 ? `Noch ${fehlen} Mitspieler` : `${rundenZahl(n, this.laenge)} Runden spielen`)));
  }
}
