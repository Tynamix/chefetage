// Start screen: who plays, how strong.
import { COMPUTER_NAMES } from "../rules/cards.js";
import { roundCount } from "../rules/game.js";
import { loadSettings, loadGame, saveSettings } from "../storage.js";
import * as sound from "../sound.js";
import { showRules, choice, settingRow } from "./dialogs.js";
import { server } from "../net/server-url.js";
import { $, el } from "./dom.js";
import { Lobby } from "./lobby.js";

export const LEVEL_LABELS = [["easy", "Azubi"], ["medium", "Profi"], ["hard", "Fuchs"]];

export class Start {
  constructor({ begin, resume, network }) {
    this.begin = begin; this.resume = resume; this.network = network; this.lobby = new Lobby(network);
    const e = loadSettings(); this.kind = server() && (network.invite || e.kind === "online") ? "online" : "device";
    this.o = { players: [{ type: "human", name: "" }, { type: "computer", name: "Gisela" }, { type: "computer", name: "Herbert" }, { type: "computer", name: "Renate" }], level: "medium", hookRule: false, ...e.start };
  }
  /** As in Wizard: as many rounds as it takes to deal all 60 cards. Only tests shorten this. */
  gameLength = "full";
  save() { saveSettings({ start: this.o }); }
  options() {
    let num = 0;
    return { gameLength: this.gameLength, hookRule: this.o.hookRule, players: this.o.players.map((s) => (s.type === "human" ? { type: "human", name: s.name.trim() || `Spieler ${++num}` } : { type: "computer", name: s.name, level: this.o.level })) };
  }
  show() {
    const { network } = this, header = [];
    if (server()) {
      if (network.active || network.invite || network.error) this.kind = "online";
      const r = !network.active && network.remembered;
      if (r && r.code !== network.invite) header.push(el("button", { type: "button", class: "resume", onclick: () => { this.kind = "online"; network.joinRoom(r.code); } }, el("b", {}, "Zurück ins Internetspiel"), `Raum ${r.code}`));
      if (!network.active && !network.invite) header.push(choice("Spielart", [["device", "An einem Gerät"], ["online", "Übers Internet"]], this.kind, (w) => { this.kind = w; network.error = ""; saveSettings({ kind: w }); this.show(); }));
      if (this.kind === "online") {
        const field = document.activeElement, focused = field && $("start").contains(field) && field.tagName === "INPUT" ? field : null, cursor = focused?.selectionStart;
        $("start").replaceChildren(...header, ...this.lobby.content());
        if (focused?.isConnected) { focused.focus(); focused.setSelectionRange(cursor, cursor); } // someone joins while I am typing my name
        return;
      }
    }
    const { o } = this, old = loadGame(), n = o.players.length, humans = o.players.filter((s) => s.type === "human").length, missing = 3 - n;
    const refresh = () => { this.save(); sound.play("click"); this.show(); };
    const addPlayer = (type) => { o.players.push(type === "human" ? { type, name: "" } : { type, name: COMPUTER_NAMES.find((k) => !o.players.some((s) => s.name === k)) }); refresh(); };
    $("start").replaceChildren(...header,
      old && el("button", { type: "button", class: "resume", onclick: () => this.resume(old) }, el("b", {}, "Weiterspielen"), `Runde ${old.S.round} von ${old.S.rounds}, ${old.S.players.map((s) => s.name).join(", ")}`) || "",
      el("ul", { class: "roster", "aria-label": "Mitspieler" }, o.players.map((s, i) => el("li", { class: s.type },
        s.type === "human" ? el("input", { type: "text", maxlength: 12, autocomplete: "off", "aria-label": `Name von Mensch ${i + 1}`, placeholder: humans === 1 ? "Dein Name" : "Name", value: s.name, oninput: (e) => { s.name = e.target.value; this.save(); } }) : el("span", {}, s.name),
        el("small", {}, s.type === "human" ? "Mensch" : "Computer"),
        (s.type === "computer" || humans > 1) && el("button", { type: "button", class: "remove", "aria-label": `${s.name || "Mensch"} entfernen`, onclick: () => { o.players.splice(i, 1); refresh(); } }, "×"))),
        n < 6 && el("li", { class: "add" }, el("button", { type: "button", onclick: () => addPlayer("human") }, el("b", {}, "+"), "Mensch"), el("button", { type: "button", onclick: () => addPlayer("computer") }, el("b", {}, "+"), "Computer"))),
      humans < n && settingRow("Computer", choice("Stärke der Computer", LEVEL_LABELS, o.level, (w) => { o.level = w; this.save(); })) || "",
      settingRow("Prognosen dürfen aufgehen", choice("Dürfen die Prognosen zusammen aufgehen?", [[false, "ja"], [true, "nein"]], o.hookRule, (w) => { o.hookRule = w; this.save(); })),
      el("div", { class: "actions" }, el("button", { type: "button", onclick: showRules }, "Regeln"), el("button", { type: "button", class: "primary", disabled: missing > 0, onclick: () => this.begin(this.options()) }, missing > 0 ? `Noch ${missing} Mitspieler` : `${roundCount(n, this.gameLength)} Runden spielen`)));
  }
}
