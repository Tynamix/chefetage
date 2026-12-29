// Startzettel fürs Internetspiel: Raum eröffnen, beitreten, warten.
import { encode } from "../fremd/qr.js";
import { linkZu } from "../netz/netz.js";
import { rundenZahl } from "../regeln/spiel.js";
import { regeln, wahl, zeile } from "./dialoge.js";
import { el } from "./dom.js";
import { STAERKE } from "./start.js";

function qr(text) {
  const { size, data } = encode(text, { border: 2 }), e = el("div", { class: "qr", role: "img", "aria-label": "QR-Code zum Mitspielen" });
  let d = ""; data.forEach((zeile, y) => zeile.forEach((an, x) => { if (an) d += `M${x} ${y}h1v1h-1z`; }));
  e.innerHTML = `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path d="${d}"/></svg>`; // nur Zahlen, kein fremder Text
  return e;
}

export class Warteraum {
  constructor(netz) { this.netz = netz; this.laenge = "voll"; }
  inhalt() { const { netz } = this; return netz.raum ? this.raum(netz.raum) : netz.aktiv ? this.verbindet() : this.eingang(); }

  verbindet() {
    return [el("p", { class: "verbinde" }, this.netz.verbunden === false && this.netz.verbindung?.versuch > 1 ? "Der Server antwortet nicht. Ich versuche es weiter." : "Verbinde …"),
      el("div", { class: "knoepfe eins" }, el("button", { type: "button", onclick: () => this.netz.beende("", true) }, "Abbrechen"))];
  }
  eingang() {
    const { netz } = this, { einladung } = netz, bereit = () => !!netz.name.trim();
    const los = el("button", { type: "button", class: "haupt", disabled: !bereit(), onclick: () => (einladung ? netz.trittBei(einladung) : netz.eroeffne()) }, einladung ? "Mitspielen" : "Spiel eröffnen");
    const bei = el("button", { type: "button", disabled: true, onclick: () => netz.trittBei(code.value.toUpperCase()) }, "Beitreten");
    const pruefe = () => { los.disabled = !bereit(); bei.disabled = !bereit() || !/^[a-z]{5}$/i.test(code.value); };
    const name = el("input", { type: "text", maxlength: 12, autocomplete: "off", placeholder: "Dein Name", "aria-label": "Dein Name", value: netz.name, oninput: () => { netz.merkeName(name.value); pruefe(); }, onkeydown: (e) => { if (e.key === "Enter" && bereit()) los.click(); } });
    const code = el("input", { type: "text", maxlength: 5, autocomplete: "off", autocapitalize: "characters", spellcheck: "false", placeholder: "Code", "aria-label": "Code vom Raum", oninput: pruefe, onkeydown: (e) => { if (e.key === "Enter" && !bei.disabled) bei.click(); } });
    return [
      netz.fehler && el("p", { class: "netzfehler", role: "alert" }, netz.fehler) || "",
      einladung && el("p", {}, "Du bist eingeladen in den Raum ", el("b", {}, einladung), ".") || "",
      el("div", { class: "feld" }, name),
      einladung ? "" : el("div", { class: "feld mitcode" }, code, bei),
      el("div", { class: "knoepfe" }, einladung ? el("button", { type: "button", onclick: () => netz.beende("", true) }, "Abbrechen") : el("button", { type: "button", onclick: regeln }, "Regeln"), los)];
  }
  raum(r) {
    const { netz } = this, n = r.plaetze.length, leitet = r.leitung === r.ich, fehlen = 3 - n, chef = r.plaetze.find((p) => p.id === r.leitung)?.name, link = linkZu(r.code);
    if (!this.name) this.name = el("input", { type: "text", maxlength: 12, autocomplete: "off", "aria-label": "Dein Name", oninput: () => { netz.merkeName(this.name.value); clearTimeout(this.uhr); this.uhr = setTimeout(() => netz.sende({ t: "name", name: this.name.value }), 400); } });
    if (document.activeElement !== this.name) this.name.value = r.plaetze.find((p) => p.id === r.ich).name;
    const teilen = el("button", { type: "button", class: "haupt", onclick: async () => {
      try { if (navigator.share) await navigator.share({ title: "Chefetage", text: "Spiel mit!", url: link }); else { await navigator.clipboard.writeText(link); teilen.textContent = "Link kopiert"; } } catch { /* abgebrochen */ }
    } }, navigator.share ? "Link teilen" : "Link kopieren");
    if (this.qrFuer !== link) { this.qr = qr(link); this.qrFuer = link; }
    const einst = (m) => netz.sende({ t: "regeln", ...m }), computer = r.plaetze.some((p) => p.typ === "computer");
    return [
      el("div", { class: "einladen" }, this.qr, el("div", {}, el("small", {}, "Raum"), el("b", { class: "code" }, r.code), teilen)),
      el("ul", { class: "besetzung", "aria-label": "Mitspieler" }, r.plaetze.map((p) => el("li", { class: p.typ + (p.da ? "" : " fort") },
        p.id === r.ich ? this.name : el("span", {}, p.name), el("small", {}, p.id === r.ich ? "Du" : p.typ === "computer" ? "Computer" : p.da ? "Mensch" : "offline"),
        leitet && p.id !== r.ich && el("button", { type: "button", class: "weg", "aria-label": `${p.name} entfernen`, onclick: () => netz.sende({ t: "raus", id: p.id }) }, "×"))),
        leitet && n < 6 && el("li", { class: "dazu nureiner" }, el("button", { type: "button", onclick: () => netz.sende({ t: "computer" }) }, el("b", {}, "+"), "Computer"))),
      leitet && computer && zeile("Computer", wahl("Stärke der Computer", STAERKE, r.staerke, (staerke) => einst({ staerke }))) || "",
      leitet ? zeile("Prognosen dürfen aufgehen", wahl("Dürfen die Prognosen zusammen aufgehen?", [[false, "ja"], [true, "nein"]], r.reibung, (reibung) => einst({ reibung }))) : el("p", {}, `Prognosen dürfen ${r.reibung ? "nicht " : ""}aufgehen.`),
      el("div", { class: "knoepfe" }, el("button", { type: "button", onclick: () => netz.verlasse() }, "Verlassen"),
        el("button", { type: "button", class: "haupt", disabled: !leitet || fehlen > 0, onclick: () => netz.sende({ t: "start", laenge: this.laenge }) }, fehlen > 0 ? `Noch ${fehlen} Mitspieler` : leitet ? `${rundenZahl(n, this.laenge)} Runden spielen` : `${chef} startet`)),
    ];
  }
}
