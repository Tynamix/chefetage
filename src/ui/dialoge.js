// Regeln, Punkteblock und Spielmenü als echte Dialoge.
import { ABTEILUNGEN, name as kartenname } from "../regeln/karten.js";
import { kartenbild } from "../szene/karten.js";
import * as klang from "../klang.js";
import { el, zeichen } from "./dom.js";

function zeige(titel, inhalt, fuss = []) {
  const d = el("dialog", { "aria-label": titel });
  const zu = () => d.close();
  d.append(el("header", {}, el("h2", {}, titel), el("button", { type: "button", class: "zu", "aria-label": "Schließen", onclick: zu }, "×")), el("div", { class: "inhalt" }, inhalt), ...fuss);
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", (e) => { if (e.target === d) zu(); });
  document.body.append(d); d.showModal();
  return zu;
}
export const wahl = (name, werte, jetzt, bei) => el("div", { class: "wahl", role: "radiogroup", "aria-label": name }, werte.map(([w, t]) => {
  const b = el("button", { type: "button", role: "radio", "aria-checked": String(w === jetzt), onclick: () => { b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", String(x === b))); klang.spiele("taste"); bei(w); } }, t);
  return b;
}));
export const zeile = (name, w) => el("div", { class: "zeile" }, el("span", {}, name), w);

export function regeln() {
  const p = (...t) => el("p", {}, t), h = (t) => el("h3", {}, t);
  zeige("Spielregeln", [
    p("Sag vor jeder Runde voraus, wie viele Stiche du machst. Nur eine genaue Prognose bringt Punkte."),
    h("Ablauf"), p("In Runde 1 bekommt jeder eine Karte, in Runde 2 zwei und so weiter, bis alle 60 Karten verteilt sind. Das sind 20 Runden zu dritt, 15 zu viert, 12 zu fünft und 10 zu sechst. Danach wird eine Karte aufgedeckt: Ihre Abteilung ist Trumpf und schlägt alle anderen. Dann sagen alle reihum ihre Prognose an. Wer nach dem Geber sitzt, sagt als Erstes an und spielt auch die erste Karte aus."),
    h("Stiche"), p("Wer an der Reihe ist, muss die zuerst gespielte Abteilung bedienen. Wer keine passende Karte hat, legt eine beliebige. Der höchste Trumpf gewinnt, sonst die höchste Karte der geforderten Abteilung."),
    el("div", { class: "abteilungen klein" }, ABTEILUNGEN.map((n, f) => el("span", { "data-art": f }, zeichen(f), n))),
    h("Kaffeemaschine"), p("Gewinnt immer. Liegen mehrere im Stich, zählt die erste. Wird sie als Erstes gespielt, muss niemand bedienen."),
    h("Der Chef"), p("Verliert immer. Spielt jemand ihn als Erstes aus, bestimmt die nächste normale Karte, was bedient werden muss. Liegen nur Chefs im Stich, gewinnt der erste."),
    p("Beide darfst du jederzeit spielen, auch wenn du bedienen könntest."),
    h("Trumpf"), p("Liegt der Chef oben, gibt es keinen Trumpf. Liegt die Kaffeemaschine oben, wählt der Geber. In einer Runde, in der alle Karten verteilt sind, gibt es keinen Trumpf."),
    h("Punkte"), p("Prognose genau getroffen: 20 Punkte und 10 für jeden Stich. Daneben: 10 Punkte Abzug für jeden Stich zu viel oder zu wenig."),
  ]);
}
export function punkteblock(S) {
  zeige("Punkte", S.verlauf.length ? el("div", { class: "rollen" }, el("table", { class: "block" },
    el("thead", {}, el("tr", {}, el("th", {}, "Runde"), S.spieler.map((s) => el("th", { scope: "col" }, s.name)))),
    el("tbody", {}, S.verlauf.map((r, i) => el("tr", {}, el("th", { scope: "row" }, String(i + 1)), r.map((x) => el("td", { class: x.plus > 0 ? "gut" : "" }, el("b", {}, String(x.punkte)), el("small", {}, `${x.stiche} von ${x.prognose}`)))))))) : el("p", {}, "Nach der ersten Runde stehen hier die Punkte."));
}
/** Der zuletzt abgeräumte Stich in der Reihenfolge, in der gespielt wurde */
export function letzterStich(S) {
  zeige("Letzter Stich", S.letzter ? el("ol", { class: "stichbild", "data-n": S.letzter.karten.length }, S.letzter.karten.map(({ wer, karte }) => {
    const bild = el("div", { class: "kartenbild", role: "img", "aria-label": kartenname(karte) }); Object.assign(bild.style, kartenbild(karte));
    return el("li", { class: wer === S.letzter.wer ? "sieger" : "" }, bild, el("b", {}, S.spieler[wer].name), el("small", {}, wer === S.letzter.wer ? "macht den Stich" : ""));
  })) : el("p", {}, "In dieser Runde ist noch kein Stich gespielt."));
}
export function menue({ S, tempo, beiTempo, beiTon, beenden, netz }) {
  const zu = zeige("Pause", [
    zeile("Tempo", wahl("Tempo", [["ruhig", "ruhig"], ["normal", "normal"], ["flott", "flott"]], tempo, beiTempo)),
    zeile("Ton", wahl("Ton", [[false, "an"], [true, "aus"]], klang.istStumm(), beiTon)),
    el("p", { class: "tipp" }, "Tippst du eine Karte an, bevor du dran bist, wird sie an deinem Zug von selbst gespielt. Noch ein Tipp darauf oder daneben steckt sie zurück."),
    el("div", { class: "stapel" }, el("button", { type: "button", onclick: () => { zu(); punkteblock(S()); } }, "Punkte ansehen"), el("button", { type: "button", onclick: () => { zu(); letzterStich(S()); } }, "Letzter Stich"), el("button", { type: "button", onclick: () => { zu(); regeln(); } }, "Spielregeln"),
      el("button", { type: "button", onclick: () => { zu(); beenden(); } }, netz ? "Spiel verlassen" : "Zum Startbild")),
  ]);
}
