// Start sheet for the online game: open a room, join, wait.
import { encode } from "../vendor/qr.js";
import { linkTo } from "../net/network.js";
import { roundCount } from "../rules/game.js";
import { showRules, choice, settingRow } from "./dialogs.js";
import { el } from "./dom.js";
import { LEVEL_LABELS } from "./start.js";

function qr(text) {
  const { size, data } = encode(text, { border: 2 }), e = el("div", { class: "qr", role: "img", "aria-label": "QR-Code zum Mitspielen" });
  let d = ""; data.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x} ${y}h1v1h-1z`; }));
  e.innerHTML = `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path d="${d}"/></svg>`; // only numbers, no foreign text
  return e;
}

export class Lobby {
  constructor(network) { this.network = network; this.gameLength = "full"; }
  content() { const { network } = this; return network.room ? this.room(network.room) : network.active ? this.connectingView() : this.entrance(); }

  connectingView() {
    return [el("p", { class: "connecting" }, this.network.connected === false && this.network.connection?.attempt > 1 ? "Der Server antwortet nicht. Ich versuche es weiter." : "Verbinde …"),
      el("div", { class: "actions single" }, el("button", { type: "button", onclick: () => this.network.disconnect("", true) }, "Abbrechen"))];
  }
  entrance() {
    const { network } = this, { invite } = network, ready = () => !!network.name.trim();
    const goButton = el("button", { type: "button", class: "primary", disabled: !ready(), onclick: () => (invite ? network.joinRoom(invite) : network.openRoom()) }, invite ? "Mitspielen" : "Spiel eröffnen");
    const joinButton = el("button", { type: "button", disabled: true, onclick: () => network.joinRoom(code.value.toUpperCase()) }, "Beitreten");
    const validate = () => { goButton.disabled = !ready(); joinButton.disabled = !ready() || !/^[a-z]{5}$/i.test(code.value); };
    const name = el("input", { type: "text", maxlength: 12, autocomplete: "off", placeholder: "Dein Name", "aria-label": "Dein Name", value: network.name, oninput: () => { network.saveName(name.value); validate(); }, onkeydown: (e) => { if (e.key === "Enter" && ready()) goButton.click(); } });
    const code = el("input", { type: "text", maxlength: 5, autocomplete: "off", autocapitalize: "characters", spellcheck: "false", placeholder: "Code", "aria-label": "Code vom Raum", oninput: validate, onkeydown: (e) => { if (e.key === "Enter" && !joinButton.disabled) joinButton.click(); } });
    return [
      network.error && el("p", { class: "network-error", role: "alert" }, network.error) || "",
      invite && el("p", {}, "Du bist eingeladen in den Raum ", el("b", {}, invite), ".") || "",
      el("div", { class: "field" }, name),
      invite ? "" : el("div", { class: "field with-code" }, code, joinButton),
      el("div", { class: "actions" }, invite ? el("button", { type: "button", onclick: () => network.disconnect("", true) }, "Abbrechen") : el("button", { type: "button", onclick: showRules }, "Regeln"), goButton)];
  }
  room(r) {
    const { network } = this, n = r.seats.length, isHost = r.host === r.me, missing = 3 - n, hostName = r.seats.find((p) => p.id === r.host)?.name, link = linkTo(r.code);
    if (!this.name) this.name = el("input", { type: "text", maxlength: 12, autocomplete: "off", "aria-label": "Dein Name", oninput: () => { network.saveName(this.name.value); clearTimeout(this.timer); this.timer = setTimeout(() => network.send({ t: "name", name: this.name.value }), 400); } });
    if (document.activeElement !== this.name) this.name.value = r.seats.find((p) => p.id === r.me).name;
    const shareButton = el("button", { type: "button", class: "primary", onclick: async () => {
      try { if (navigator.share) await navigator.share({ title: "Chefetage", text: "Spiel mit!", url: link }); else { await navigator.clipboard.writeText(link); shareButton.textContent = "Link kopiert"; } } catch { /* canceled */ }
    } }, navigator.share ? "Link teilen" : "Link kopieren");
    if (this.qrFor !== link) { this.qr = qr(link); this.qrFor = link; }
    const setRules = (m) => network.send({ t: "rules", ...m }), computer = r.seats.some((p) => p.type === "computer");
    return [
      el("div", { class: "invite" }, this.qr, el("div", {}, el("small", {}, "Raum"), el("b", { class: "code" }, r.code), shareButton)),
      el("ul", { class: "roster", "aria-label": "Mitspieler" }, r.seats.map((p) => el("li", { class: p.type + (p.online ? "" : " away") },
        p.id === r.me ? this.name : el("span", {}, p.name), el("small", {}, p.id === r.me ? "Du" : p.type === "computer" ? "Computer" : p.online ? "Mensch" : "offline"),
        isHost && p.id !== r.me && el("button", { type: "button", class: "remove", "aria-label": `${p.name} entfernen`, onclick: () => network.send({ t: "kick", id: p.id }) }, "×"))),
        isHost && n < 6 && el("li", { class: "add only-one" }, el("button", { type: "button", onclick: () => network.send({ t: "computer" }) }, el("b", {}, "+"), "Computer"))),
      isHost && computer && settingRow("Computer", choice("Stärke der Computer", LEVEL_LABELS, r.level, (level) => setRules({ level }))) || "",
      isHost ? settingRow("Prognosen dürfen aufgehen", choice("Dürfen die Prognosen zusammen aufgehen?", [[false, "ja"], [true, "nein"]], r.hookRule, (hookRule) => setRules({ hookRule }))) : el("p", {}, `Prognosen dürfen ${r.hookRule ? "nicht " : ""}aufgehen.`),
      el("div", { class: "actions" }, el("button", { type: "button", onclick: () => network.leave() }, "Verlassen"),
        el("button", { type: "button", class: "primary", disabled: !isHost || missing > 0, onclick: () => network.send({ t: "start", gameLength: this.gameLength }) }, missing > 0 ? `Noch ${missing} Mitspieler` : isHost ? `${roundCount(n, this.gameLength)} Runden spielen` : `${hostName} startet`)),
    ];
  }
}
