// Rules, score sheet and game menu as real dialogs.
import { SUITS, name as cardName } from "../rules/cards.js";
import { cardImage } from "../scene/card.js";
import * as sound from "../sound.js";
import { el, icon } from "./dom.js";

function showDialog(title, content, footer = []) {
  const d = el("dialog", { "aria-label": title });
  const close = () => d.close();
  d.append(el("header", {}, el("h2", {}, title), el("button", { type: "button", class: "close", "aria-label": "Schließen", onclick: close }, "×")), el("div", { class: "content" }, content), ...footer);
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", (e) => { if (e.target === d) close(); });
  document.body.append(d); d.showModal();
  return close;
}
export const choice = (name, options, now, onChange) => el("div", { class: "choice", role: "radiogroup", "aria-label": name }, options.map(([w, t]) => {
  const b = el("button", { type: "button", role: "radio", "aria-checked": String(w === now), onclick: () => { b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", String(x === b))); sound.play("click"); onChange(w); } }, t);
  return b;
}));
export const settingRow = (name, w) => el("div", { class: "setting" }, el("span", {}, name), w);

export function showRules() {
  const p = (...t) => el("p", {}, t), h = (t) => el("h3", {}, t);
  showDialog("Spielregeln", [
    p("Sag vor jeder Runde voraus, wie viele Stiche du machst. Nur eine genaue Prognose bringt Punkte."),
    h("Ablauf"), p("In Runde 1 bekommt jeder eine Karte, in Runde 2 zwei und so weiter, bis alle 60 Karten verteilt sind. Das sind 20 Runden zu dritt, 15 zu viert, 12 zu fünft und 10 zu sechst. Danach wird eine Karte aufgedeckt: Ihre Abteilung ist Trumpf und schlägt alle anderen. Dann sagen alle reihum ihre Prognose an. Wer nach dem Geber sitzt, sagt als Erstes an und spielt auch die erste Karte aus."),
    h("Stiche"), p("Wer an der Reihe ist, muss die zuerst gespielte Abteilung bedienen. Wer keine passende Karte hat, legt eine beliebige. Der höchste Trumpf gewinnt, sonst die höchste Karte der geforderten Abteilung."),
    el("div", { class: "suits small" }, SUITS.map((n, f) => el("span", { "data-kind": f }, icon(f), n))),
    h("Kaffeemaschine"), p("Gewinnt immer. Liegen mehrere im Stich, zählt die erste. Wird sie als Erstes gespielt, muss niemand bedienen."),
    h("Der Chef"), p("Verliert immer. Spielt jemand ihn als Erstes aus, bestimmt die nächste normale Karte, was bedient werden muss. Liegen nur Chefs im Stich, gewinnt der erste."),
    p("Beide darfst du jederzeit spielen, auch wenn du bedienen könntest."),
    h("Trumpf"), p("Liegt der Chef oben, gibt es keinen Trumpf. Liegt die Kaffeemaschine oben, wählt der Geber. In einer Runde, in der alle Karten verteilt sind, gibt es keinen Trumpf."),
    h("Punkte"), p("Prognose genau getroffen: 20 Punkte und 10 für jeden Stich. Daneben: 10 Punkte Abzug für jeden Stich zu viel oder zu wenig."),
  ]);
}
export function showScoreSheet(S) {
  showDialog("Punkte", S.history.length ? el("div", { class: "scroll" }, el("table", { class: "sheet" },
    el("thead", {}, el("tr", {}, el("th", {}, "Runde"), S.players.map((s) => el("th", { scope: "col" }, s.name)))),
    el("tbody", {}, S.history.map((r, i) => el("tr", {}, el("th", { scope: "row" }, String(i + 1)), r.map((x) => el("td", { class: x.delta > 0 ? "good" : "" }, el("b", {}, String(x.score)), el("small", {}, `${x.tricks} von ${x.bid}`)))))))) : el("p", {}, "Nach der ersten Runde stehen hier die Punkte."));
}
/** The most recently collected trick in the order it was played */
export function showLastTrick(S) {
  showDialog("Letzter Stich", S.lastTrick ? el("ol", { class: "trick-cards", "data-n": S.lastTrick.cards.length }, S.lastTrick.cards.map(({ player, card }) => {
    const image = el("div", { class: "card-image", role: "img", "aria-label": cardName(card) }); Object.assign(image.style, cardImage(card));
    return el("li", { class: player === S.lastTrick.player ? "winner" : "" }, image, el("b", {}, S.players[player].name), el("small", {}, player === S.lastTrick.player ? "macht den Stich" : ""));
  })) : el("p", {}, "In dieser Runde ist noch kein Stich gespielt."));
}
export function openMenu({ S, tempo, onTempo, onSound, quit, network }) {
  const close = showDialog("Pause", [
    settingRow("Tempo", choice("Tempo", [["calm", "ruhig"], ["normal", "normal"], ["fast", "flott"]], tempo, onTempo)),
    settingRow("Ton", choice("Ton", [[false, "an"], [true, "aus"]], sound.isMuted(), onSound)),
    el("p", { class: "tip" }, "Tippst du eine Karte an, bevor du dran bist, wird sie an deinem Zug von selbst gespielt. Noch ein Tipp darauf oder daneben steckt sie zurück."),
    el("div", { class: "stack" }, el("button", { type: "button", onclick: () => { close(); showScoreSheet(S()); } }, "Punkte ansehen"), el("button", { type: "button", onclick: () => { close(); showLastTrick(S()); } }, "Letzter Stich"), el("button", { type: "button", onclick: () => { close(); showRules(); } }, "Spielregeln"),
      el("button", { type: "button", onclick: () => { close(); quit(); } }, network ? "Spiel verlassen" : "Zum Startbild")),
  ]);
}
