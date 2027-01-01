// Zeigt eine Partie auf der Bühne: Hand, Plätze, Stich, Prognosen, Bilanz. Entscheidet keine Regeln, fragt sie nur ab.
import { darf, rangliste, verboten } from "../regeln/spiel.js";
import { ABTEILUNGEN, farbe, istChef, istKaffee, name as kartenname } from "../regeln/karten.js";
import { gefordert, gewinner } from "../regeln/stich.js";
import { flach, kartenbild } from "../szene/karten.js";
import { Quaternion, V } from "../szene/buehne.js";
import { ABTEILUNGSTON, TON } from "../szene/stoffe.js";
import { Vector2, Vector3 } from "../fremd/three.js";
import * as klang from "../klang.js";
import { letzterStich } from "./dialoge.js";
import { $, el, zeichen } from "./dom.js";

const SITZE = {
  2: [[-3.7, -2.3], [3.7, -2.3]],
  3: [[-3.8, -1.5], [0, -4.9], [3.8, -1.5]],
  4: [[-3.8, -0.6], [-1.5, -5], [1.5, -5], [3.8, -0.6]],
  5: [[-3.8, 0], [-3.7, -3.3], [0, -5], [3.7, -3.3], [3.8, 0]],
};
/** Wo die gespielten Karten liegen, so dass keine eine andere verdeckt. Zuletzt die eigene. */
const STICH = {
  2: [[-1.2, -2.5], [1.2, -2.5], [0, 0.3]],
  3: [[-1.72, -1], [0, -2.95], [1.72, -1], [0, 0.35]],
  4: [[-1.72, -0.5], [-0.88, -3.1], [0.88, -3.1], [1.72, -0.5], [0, 0.35]],
  5: [[-1.72, -0.6], [-1.72, -3.12], [0, -3.12], [1.72, -3.12], [1.72, -0.6], [0, 0.35]],
};
const STICHGROESSE = { 2: 1.8, 3: 1.7, 4: 1.66, 5: 1.64 };
const ICH = [0, 3.45];
/** Querformat und Computer: mehr Platz neben der Hand, dafür weniger darüber */
const quer = () => innerWidth > innerHeight * 1.1;
export const TEMPO = { ruhig: 1.6, normal: 1, flott: 0.5 };
/** So breit ist der Rahmen um die Trumpfkarte, in Bildpunkten */
const RAND = innerWidth < 340 ? 4 : 6;
/** Umriss der Kopfleiste, um d nach innen versetzt. Mit Karte reicht sie links weiter nach unten (bis kr, ku), dort stehen auch die Ansagen. */
const leistenform = (d, w, h, kr, ku) => {
  const r = 14 - d, a = (dx, dy, innen) => `a${innen ? 10 + d : r} ${innen ? 10 + d : r} 0 0 ${innen ? 0 : 1} ${dx} ${dy}`;
  const kopf = `M${d + r} ${d}H${w - d - r}${a(r, r)}V${h - d - r}${a(-r, r)}`;
  if (!kr || ku - h < 24) return `${kopf}H${d + r}${a(-r, -r)}V${d + r}${a(r, -r)}Z`;
  return `${kopf}H${kr + 10}${a(-10 - d, 10 + d, true)}V${ku - d - r}${a(-r, r)}H${d + r}${a(-r, -r)}V${d + r}${a(r, -r)}Z`;
};
const Z = new Vector3(0, 0, 1), Y = new Vector3(0, 1, 0);
const rolle = (w) => new Quaternion().setFromAxisAngle(Z, w);
const ZUR_KAMERA_VERDECKT = new Quaternion().setFromAxisAngle(Y, Math.PI);

export class Ansicht {
  constructor(buehne, karten) {
    this.b = buehne; this.karten = karten; this.partie = null; this.tempo = "normal";
    this.hand = []; this.gewaehlt = null; this.zug = null; this.taub = 0; this.marken = [];
    buehne.proBild = (dt) => this.jedesBild(dt);
    this.baueEingabe();
  }
  get S() { return this.partie.S; }
  /** Ab Runde 11 braucht die Hand am Handy zwei Reihen. Dann rückt auf dem Tisch alles etwas nach hinten. */
  get eng() { return this.S.runde > 10 && innerWidth < 700 && !quer() ? 0.35 : 0; }
  get tisch() { return quer() ? "tischquer" : "tisch"; }
  /** Die Trumpfkarte fliegt oben links in den Rahmen der Kopfleiste. Dort liegt sie dann als gerades Bild. */
  get trumpflage() {
    const e = $("leiste").getBoundingClientRect(), l = (e.left || 8) + RAND, o = (e.top || 10) + RAND, nr = `t${innerWidth}x${innerHeight}x${l}x${o}`;
    if (this.lage?.nr === nr) return this.lage;
    const breit = Math.round(quer() ? Math.min(innerWidth * 0.09, innerHeight * 0.18, 100) : Math.min(innerWidth * 0.185, innerHeight * 0.1, 120)), hoch = breit * 1.5;
    return this.lage = this.inTischsicht((b) => {
      const p = b.zuTisch(l + breit / 2, o + hoch / 2), s = breit / (b.zuPixel(V(p.x + 0.5, 0, p.z))[0] - b.zuPixel(V(p.x - 0.5, 0, p.z))[0]);
      return { nr, x: p.x, z: p.z, s, breit, hoch };
    });
  }
  get trumpfort() { const { x, z } = this.trumpflage; return [x, z]; }
  get trumpfziel() { const { nr, x, z, s } = this.trumpflage; return { nr, p: V(x, 0.03, z), q: flach(0), s }; }
  get stapelort() { return this.trumpfort; } // von hier werden die Karten gegeben
  get faktor() { return TEMPO[this.tempo]; }

  // ---------- Plätze ----------

  /** Tischplatz eines Spielers, vom Betrachter aus gesehen */
  sitz(i) {
    const n = this.S.spieler.length, r = (i - this.partie.blick + n) % n;
    if (!r) return ICH;
    const [x, z] = SITZE[n - 1][r - 1]; return [x, z > 0 || z < -4 ? z - this.eng : z]; // hinten auch, sonst verdecken die Fächer dort die gespielten Karten
  }
  stichort(i) {
    const n = this.S.spieler.length, r = (i - this.partie.blick + n) % n, [x, z] = STICH[n - 1][(r || n) - 1];
    return { x, z: z - this.eng, w: x * -0.035 };
  }
  stichziel(i) { const o = this.stichort(i); return { p: V(o.x, 0.04 + (o.z + 4) * 0.012, o.z), q: flach(o.w), s: STICHGROESSE[this.S.spieler.length - 1] }; }

  // ---------- Hand ----------

  /** Bildschirmplätze der Handkarten. Viele Karten auf schmalen Schirmen: zwei Reihen. */
  ordneHand() {
    const S = this.S, ids = S.spieler[this.partie.blick].hand, W = innerWidth, H = innerHeight, n = ids.length;
    if (!ids.includes(this.gewaehlt)) this.gewaehlt = null; // gespielt, oder das Handy hat jetzt jemand anders
    const breit = Math.min(W * 0.27, H * 0.145, 150), hoch = breit * 1.5, reihen = n > 10 && W < 700 ? 2 : 1, platz = Math.min(W - (quer() ? 230 : 12), 980);
    const jeReihe = Math.ceil(n / reihen), rand = Math.max(8, parseFloat(getComputedStyle(document.body).getPropertyValue("--unten")) || 0);
    this.hand = ids.map((id, i) => {
      const reihe = reihen === 2 && i < n - Math.floor(n / 2) ? 1 : 0, inReihe = reihen === 1 ? n : reihe ? n - Math.floor(n / 2) : Math.floor(n / 2);
      const k = reihen === 1 || reihe ? i : i - (n - Math.floor(n / 2)), schritt = Math.min(breit * 0.9, jeReihe > 1 ? (platz - breit) / (jeReihe - 1) : 0), u = k - (inReihe - 1) / 2;
      const m = inReihe > 1 ? u / ((inReihe - 1) / 2) : 0;
      return { id, x: W / 2 + u * schritt, y: H - rand - hoch / 2 - 4 - reihe * hoch * 0.46 + m * m * hoch * 0.05, roll: -m * Math.min(0.09, inReihe * 0.014), breit, hoch, nr: i, reihe, schritt, platz };
    });
    this.hub = reihen === 2 ? 0.16 : 0.3; // so weit rutscht eine angehobene Karte hoch, in Kartenhöhen
    this.schildOben = H - rand - hoch - 4 - (reihen - 1) * hoch * 0.46 - hoch * (this.hub + 0.03) - 38; // darüber ist Platz für das eigene Schild
    this.handRechts = Math.max(...this.hand.map((h) => h.x), W / 2) + breit / 2;
    this.handOben = H - rand - hoch - 4 - (reihen - 1) * hoch * 0.46;
    document.body.style.setProperty("--hand", `${H - this.handOben}px`);
  }
  /** Die angehobene Karte bekommt mehr Platz, die anderen rücken zusammen. So verdeckt sie keine Nachbarin. */
  ruecke() {
    const g = this.hand.find((h) => h.id === this.gewaehlt), nr = `${this.gewaehlt}`;
    if (this.hand.geruecktFuer === nr) return;
    this.hand.geruecktFuer = nr; for (const h of this.hand) h.sx = h.x;
    if (!g) return;
    const reihe = this.hand.filter((h) => h.reihe === g.reihe), n = reihe.length, i = reihe.indexOf(g), { breit, schritt, platz } = g;
    if (n < 3 || i === n - 1) return;
    const viel = Math.max(schritt, breit * 0.74), s = Math.min(schritt, (platz - breit - viel) / (n - 2));
    let x = innerWidth / 2 - (viel + s * (n - 2)) / 2; for (const h of reihe) { h.sx = x; x += h === g ? viel : s; }
  }
  jedesBild(dt) {
    const b = this.b; this.ruecke();
    if (this.partie && !this.inBilanz) for (const h of this.hand) {
      const k = this.karten[h.id];
      if (h.ab > b.zeit) continue;
      const zieht = this.zug && this.zug.id === h.id && this.zug.aktiv, hoch = this.gewaehlt === h.id, m = zieht ? 1.16 : hoch ? 1.05 : 1;
      const x = zieht ? this.zug.x : h.sx, y = zieht ? this.zug.y - h.hoch * 0.35 : h.y - (hoch ? h.hoch * this.hub : 0);
      const tief = 6.6 - h.nr * 0.03 - (zieht ? 0.75 : 0), o = b.vorKamera(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, tief);
      const q = o.q.multiply(rolle(hoch || zieht ? 0 : h.roll)); if (this.partie.verdeckt) q.multiply(ZUR_KAMERA_VERDECKT);
      const s = o.breite * h.breit * m / innerWidth, f = b.ruhig ? 1 : 1 - Math.exp(-dt * (zieht ? 30 : 13) * Math.max(1, b.tempo));
      k.g.position.lerp(o.p, f); k.g.quaternion.slerp(q, f); k.g.scale.setScalar(k.g.scale.x + (s - k.g.scale.x) * f); k.biege(0.05);
    }
    for (const m of this.marken) { const [x, y] = b.zuPixel(m.p); m.e.style.transform = `translate(-50%,-100%) translate(${x}px,${y - 6}px)`; }
  }

  // ---------- Alles an seinen Platz ----------

  zeige({ sofort = false } = {}) {
    const { S, partie } = this, b = this.b;
    this.ordneHand();
    const eigen = new Set(this.hand.map((h) => h.id)), sichtbar = new Set(eigen);
    for (const id of eigen) { const k = this.karten[id]; if (!k.g.visible) { k.zeige(); if (sofort || partie.verdeckt) k.setze({ p: V(0, -3, 12), q: flach(0, partie.verdeckt), s: 1, w: 0 }); } k.halt(); k.ziel = null; }
    const setze = (id, ziel, o) => { const k = this.karten[id]; sichtbar.add(id); const da = k.g.visible; k.zeige(); if (k.ziel !== ziel.nr || !da) { k.ziel = ziel.nr; k.bewege(ziel, { sofort: sofort || !da, dauer: 0.35, bogen: 0.4, ...o }); } };
    S.spieler.forEach((s, i) => {
      if (i === partie.blick) return;
      const [x, z] = this.sitz(i), da = Math.min(s.hand.length, 6);
      s.hand.slice(0, da).forEach((id, j) => setze(id, { nr: `p${partie.blick}-${i}-${j}-${da}`, p: V(x + (j - (da - 1) / 2) * 0.17, 0.03 + j * 0.012, z), q: flach(-(j - (da - 1) / 2) * 0.09, true), s: 0.66 }));
    });
    S.stich.forEach(({ wer, karte }) => setze(karte, { nr: `s${partie.blick}-${wer}`, ...this.stichziel(wer) }));
    if (S.trumpfKarte !== null) setze(S.trumpfKarte, this.trumpfziel);
    this.karten.forEach((k, id) => { if (!sichtbar.has(id)) { k.verstecke(); k.ziel = null; } if (!eigen.has(id)) k.hellZiel = 1; });
    if (sofort) { this.zeigeMuenzen(); this.zeigeStimmung(); b.fahre(this.tisch, b.ansicht === this.tisch ? 0 : 0.8); }
    this.dimme(); this.zeigeLeiste(); this.zeigePlaetze();
  }
  dimme() {
    const S = this.S, wartet = this.offen && S.phase === "spielen", ok = wartet ? new Set(darf(S)) : null;
    for (const h of this.hand) this.karten[h.id].hellZiel = ok && !ok.has(h.id) ? 0.42 : 1;
  }
  zeigeMuenzen() {
    this.b.raeumeMuenzen();
    this.S.spieler.forEach((s, i) => { for (let n = 0; n < s.stiche; n++) this.b.muenze(...this.muenzort(i), n, true); });
  }
  muenzort(i) { const [x, z] = this.sitz(i); if (quer()) { if (i === this.partie.blick) return [7, 1.8]; if (Math.abs(x) > 3) return [Math.sign(x) * 2.75, z + 1]; }
    return i === this.partie.blick ? [2.5, 2.8] : Math.abs(x) > 3 ? [x < 0 ? -3.7 : 3.1, z + 2.3] : [x === 0 ? 1.05 : x < 0 ? x - 1.3 : x + 1, z + 0.1]; }
  zeigeStimmung() { const S = this.S; this.b.farbig = S.trumpf !== null; this.b.stimmung(S.phase === "trumpf" ? "gold" : S.trumpf); }

  zeigeLeiste() {
    const S = this.S, e = $("leiste"), { breit, hoch } = this.trumpflage, kr = breit + 2 * RAND, ku = hoch + 2 * RAND, stil = document.body.style;
    const art = this.deckt ? "" : S.phase === "trumpf" ? "kaffee" : S.trumpf === null ? "keiner" : S.trumpf, mitKarte = this.deckt ? this.deckt === "karte" : S.trumpfKarte !== null;
    const text = art === "" ? "…" : art === "kaffee" ? "wird gewählt" : art === "keiner" ? "keiner" : ABTEILUNGEN[art];
    stil.setProperty("--rahmenb", `${kr}px`); stil.setProperty("--rahmenh", `${ku}px`);
    e.dataset.art = art; e.classList.toggle("mitkarte", mitKarte);
    const bild = $("trumpfbild"); bild.hidden = !mitKarte || !!this.deckt;
    if (!bild.hidden) { bild.ariaLabel = `Trumpfkarte: ${kartenname(S.trumpfKarte)}`; Object.assign(bild.style, kartenbild(S.trumpfKarte), { left: `${RAND}px`, top: `${RAND}px`, width: `${breit}px`, height: `${hoch}px` }); }
    $("trumpf").replaceChildren(mitKarte || art === "" ? "" : zeichen(art), el("span", {}, el("small", {}, "Trumpf"), el("b", {}, text)));
    $("runde").replaceChildren(el("span", {}, el("small", {}, "Runde"), el("b", {}, `${S.runde} von ${S.runden}`)));
    const summe = S.spieler.reduce((a, s) => a + (s.prognose ?? 0), 0);
    $("angesagt").replaceChildren(el("span", {}, el("small", {}, "Angesagt"), el("b", {}, `${summe} von ${S.runde}`)));
    const w = e.offsetWidth, h = e.offsetHeight; stil.setProperty("--leisteh", `${h}px`);
    const form = (d) => leistenform(d, w, h, mitKarte && !quer() && kr, ku + $("angesagt").offsetHeight), [flaeche, rand] = e.querySelectorAll(":scope > svg > path"), i = RAND + 1;
    flaeche.setAttribute("d", form(0) + (mitKarte ? `M${i} ${i}H${kr - i}V${ku - i}H${i}Z` : "")); rand.setAttribute("d", form(1)); // Loch für die Karte im Flug
  }
  zeigePlaetze() {
    const { S, partie } = this, knapp = this.eng || innerHeight < 620;
    $("plaetze").replaceChildren(...S.spieler.map((s, i) => {
      const [x, z] = this.sitz(i), ich = i === partie.blick, hinten = z < -4 && !quer(), dran = S.dran === i && !["stich", "abrechnung", "ende"].includes(S.phase);
      const e = el("div", { class: `platz${ich ? " ich" : ""}${dran ? " dran" : ""}${hinten ? " hinten" : ""}${partie.fort?.(i) ? " fort" : ""}` }, el("b", {}, ich && !partie.mehrereMenschen ? "Du" : s.name),
        s.prognose === null ? el("span", {}, dran && !ich && (partie.netz || s.typ === "computer") ? "überlegt" : S.geber === i ? (this.istDu(i) ? "gibst" : "gibt") : "–")
          : el("span", { class: s.stiche === s.prognose ? "genau" : s.stiche > s.prognose ? "drueber" : "", "aria-label": `${s.stiche} von ${s.prognose} Stichen` }, `${s.stiche} von ${s.prognose}`));
      if (ich && quer()) { e.style.left = `${Math.min(this.handRechts + 62, innerWidth - 58)}px`; e.style.top = `${innerHeight - 58}px`; return e; }
      if (!ich && Math.abs(x) > 3) { // außen: am Rand entlang, damit die Schilder nicht in die Karten ragen
        const drueber = !quer() && knapp && z > -1.6; // sonst käme ihm das eigene Schild in die Quere
        if (drueber) e.classList.add("drueberhin");
        const [px, py] = this.tischpunkt(quer() ? Math.sign(x) * 5.2 : x, quer() ? z - 0.95 : drueber ? z - 0.55 : z + 0.62);
        e.classList.add("aussen"); e.style.top = `${py}px`;
        if (quer()) e.style.left = `${px}px`; else e.style[x < 0 ? "left" : "right"] = ".3rem";
        return e;
      }
      if (z < -4 && quer()) { this.platziere(e, [x + (x > 0 ? 2.5 : -2.5), z - 1]); return e; }
      this.platziere(e, ich ? [0, 3.35] : [x, z - 0.62]);
      if (hinten) e.style.top = `max(${e.style.top}, calc(var(--oben) + var(--leisteh, 3.1rem) + 2.8rem))`; // auf kurzen Schirmen nicht in die Kopfleiste
      if (ich) e.style.top = `${Math.min(parseFloat(e.style.top), this.schildOben)}px`;
      if (ich && knapp) e.classList.add("rechts");
      return e;
    }));
  }
  platziere(e, [x, z]) {
    const [px, py] = this.tischpunkt(x, z);
    e.style.left = `clamp(3.1rem, ${px}px, calc(100vw - 3.1rem))`; e.style.top = `${py}px`;
  }
  /** Punkt auf dem Tisch in der Spielansicht, auch wenn die Kamera noch unterwegs ist */
  tischpunkt(x, z) { return this.inTischsicht((b) => b.zuPixel(V(x, 0, z))); }
  inTischsicht(tu) {
    const b = this.b, alt = { ...b.blick }, { ruhig, versatz } = b; b.ruhig = true; b.versatz = new Vector2(); b.setzeBlick(this.tisch); b.stelleKamera();
    const p = tu(b);
    Object.assign(b.blick, alt); b.ruhig = ruhig; b.versatz = versatz; b.stelleKamera(); return p;
  }

  // ---------- Runde geben ----------

  async gib() {
    const { S, partie, b } = this;
    b.tempo = 1 / this.faktor;
    b.raeumeMuenzen(); b.farbig = false; b.stimmung(null); b.fahre(this.tisch, b.ansicht === this.tisch ? 0.5 : 1);
    this.gewaehlt = null; $("plaetze").replaceChildren();
    klang.spiele("geben");
    const trumpf = S.trumpfKarte; S.trumpfKarte = null; // noch verdeckt
    this.karten.forEach((k) => { k.verstecke(); k.ziel = null; });
    const stapel = { p: V(this.stapelort[0], 0.4, this.stapelort[1]), q: flach(0, true), s: 0.95, w: 0 };
    S.spieler.forEach((s) => s.hand.forEach((id) => { this.karten[id].setze(stapel); this.karten[id].zeige(); }));
    this.deckt = trumpf === null ? "leer" : "karte"; // der Trumpf ist noch geheim, der Rahmen steht schon
    this.zeige();
    S.spieler.forEach((s, i) => { if (i !== partie.blick) s.hand.slice(0, 6).forEach((id, j) => { const w = this.karten[id].weg; if (w) { w.t = -(i * 0.04 + j * 0.05); w.bogen = 1.1; } }); });
    const schritt = Math.min(0.05, 0.5 / this.hand.length); this.hand.forEach((h, j) => { h.ab = b.zeit + (0.12 + j * schritt) * this.faktor; });
    S.trumpfKarte = trumpf;
    await this.pause(0.55 + Math.min(0.3, S.runde * 0.05)); if (!this.partie) return;
    if (trumpf !== null) {
      const k = this.karten[trumpf]; k.setze(stapel); k.zeige(); k.ziel = this.trumpfziel.nr;
      await k.bewege(this.trumpfziel, { dauer: 0.45, bogen: 2.6, flug: "salto" });
      if (!this.partie) return;
    }
    this.trumpfAuftritt(trumpf);
  }
  trumpfAuftritt(karte) {
    const { S, b } = this;
    this.deckt = null; this.zeigeStimmung(); this.zeigeLeiste();
    const p = V(this.trumpfort[0], 0.3, this.trumpfort[1]);
    if (S.phase === "trumpf") { klang.spiele("kaffee"); b.raum.bruehe(); b.spruehe(p, ["#ffd257", "#fff2c4"], 20, 4); this.melde("Kaffeemaschine! Der Geber wählt den Trumpf."); }
    else if (S.trumpf !== null) { klang.spiele("trumpf"); b.spruehe(p, [ABTEILUNGSTON[S.trumpf], TON.creme], 16, 3.6); this.melde(`Trumpf ist ${ABTEILUNGEN[S.trumpf]}.`); }
    else this.melde(karte === null ? "Letzte Runde: kein Trumpf." : "Der Chef liegt oben: kein Trumpf.");
  }
  async trumpfGewaehlt(wer) {
    const { S, b } = this;
    this.zeigeStimmung(); this.zeige(); klang.spiele("trumpf");
    b.spruehe(V(this.trumpfort[0], 0.3, this.trumpfort[1]), [ABTEILUNGSTON[S.trumpf], TON.creme], 16, 3.6);
    this.melde(`${this.nenne(wer)} ${this.istDu(wer) ? "wählst" : "wählt"} ${ABTEILUNGEN[S.trumpf]}.`);
    await this.pause(0.5);
  }
  istDu(i) { return i === this.partie.blick && !this.partie.mehrereMenschen; }
  nenne(i) { return this.istDu(i) ? "Du" : this.S.spieler[i].name; }
  prognoseGesagt() { klang.spiele("taste"); this.zeigeLeiste(); this.zeigePlaetze(); }

  // ---------- Stiche ----------

  async karteGespielt(wer, id) {
    const { b, S } = this, k = this.karten[id], ziel = this.stichziel(wer);
    if (wer === this.partie.blick) this.gewaehlt = null; // spielen andere, bleibt meine vorgemerkte Karte oben
    this.hinweis("");
    if (!k.g.visible) { const [x, z] = this.sitz(wer); k.setze({ p: V(x, 0.06, z), q: flach(0, true), s: 0.66, w: 0 }); } // große Hände liegen nicht ganz aus
    k.zeige(); k.hellZiel = 1; k.ziel = `s${this.partie.blick}-${wer}`;
    const flug = istChef(id) ? k.bewege(ziel, { dauer: 0.8, bogen: 2, flug: "segeln" }) : istKaffee(id) ? k.bewege(ziel, { dauer: 0.5, bogen: 2.8, flug: "salto" }) : k.bewege(ziel, { dauer: 0.36, bogen: 1.2 });
    if (istChef(id)) klang.spiele("chef");
    if (istKaffee(id)) b.raum.bruehe();
    this.zeige();
    await flug; if (!this.partie) return;
    if (istKaffee(id)) {
      klang.spiele("kaffee"); b.glanz.position.set(ziel.p.x, 2.4, ziel.p.z); b.leuchte(TON.senf, 45, 1); b.spruehe(ziel.p, ["#ffd257", "#fff2c4", "#e0a526"], 34, 5.5);
      for (const x of S.stich) if (x.karte !== id) { const o = this.karten[x.karte].g.position, dx = o.x - ziel.p.x, dz = o.z - ziel.p.z, l = Math.hypot(dx, dz) || 1; this.karten[x.karte].schubse(dx / l * 0.45, dz / l * 0.45); }
    } else if (istChef(id)) b.spruehe(ziel.p, ["#f5e9d0", "#e3a79a"], 7, 2);
    else klang.spiele("legen");
  }
  /** Zwei verdeckte Karten tauschen unbemerkt den Platz: Im Internetspiel steht erst beim Ausspielen fest, welche es ist. */
  tausche(a, b) {
    const x = this.karten[a], y = this.karten[b], lage = (k) => ({ p: k.g.position.clone(), q: k.g.quaternion.clone(), s: k.g.scale.x, w: k.woelbung, da: k.g.visible, ziel: k.weg ? null : k.ziel });
    const l = lage(x), m = lage(y);
    for (const [k, n] of [[x, m], [y, l]]) { k.halt(); k.setze(n); k.g.visible = n.da; k.ziel = n.ziel; }
  }
  async zeigeStich() {
    const S = this.S, g = S.stich[gewinner(S.stich.map((x) => x.karte), S.trumpf)], ziel = this.stichziel(g.wer);
    ziel.p.y += 0.7; ziel.s *= 1.14;
    this.melde(`${this.nenne(g.wer)} ${this.istDu(g.wer) ? "machst" : "macht"} den Stich.`);
    this.karten[g.karte].bewege(ziel, { dauer: 0.22, bogen: 0 });
    for (const x of S.stich) if (x !== g) this.karten[x.karte].hellZiel = 0.6;
    await this.pause(0.95);
  }
  async raeumeStich(wer) {
    const { S, b } = this, [x, z] = this.sitz(wer);
    klang.spiele("stich");
    const nr = S.spieler[wer].stiche - 1;
    b.muenze(...this.muenzort(wer), nr);
    this.zeigePlaetze();
    await Promise.all(S.letzter.karten.map(({ karte }, i) => this.karten[karte].bewege({ p: V(x, 0.5, z), q: flach(i * 0.4), s: 0.15 }, { dauer: 0.26, verzug: i * 0.02, bogen: 0.8 })));
    if (!this.partie) return;
    S.letzter.karten.forEach(({ karte }) => { this.karten[karte].verstecke(); this.karten[karte].ziel = null; });
  }

  // ---------- Fragen an den Menschen ----------

  frage(S) {
    this.b.tempo = 1 / this.faktor;
    return new Promise((fertig) => {
      this.offen = (x) => { this.offen = null; this.gewaehlt = null; $("frage").hidden = true; this.hinweis(""); this.dimme(); fertig(x); };
      if (S.phase === "spielen" && !this.zug && this.spieleVorgemerkte()) return;
      klang.spiele("dran");
      if (S.phase === "trumpf") this.frageTrumpf(); else if (S.phase === "prognose") this.fragePrognose(); else this.frageKarte();
    });
  }
  /** Wer im ersten Stich wann an der Reihe ist. In derselben Reihenfolge wird auch angesagt. */
  reihenfolge() {
    const S = this.S, n = S.spieler.length, folge = S.spieler.map((_, i) => (S.geber + 1 + i) % n), platz = folge.indexOf(S.dran) + 1;
    return {
      satz: platz === 1 ? "Du spielst aus" : `${S.spieler[folge[0]].name} spielt aus`,
      liste: el("ol", { class: "folge", "data-n": n, "aria-label": "Reihenfolge im ersten Stich" }, folge.map((i) => {
        const s = S.spieler[i], ich = i === S.dran;
        return el("li", { class: ich ? "ich" : "" }, el("span", {}, ich ? "Du" : s.name), el("b", {}, s.prognose === null ? (ich ? "?" : "–") : String(s.prognose)));
      })),
    };
  }
  frageTrumpf() {
    $("frage").replaceChildren(el("h2", {}, "Welche Abteilung ist Trumpf?"), el("p", {}, this.reihenfolge().satz),
      el("div", { class: "abteilungen" }, ABTEILUNGEN.map((n, f) => el("button", { type: "button", "data-art": f, onclick: () => this.offen?.(f) }, zeichen(f), n))));
    $("frage").hidden = false;
  }
  fragePrognose() {
    const S = this.S, nein = verboten(S), { satz, liste } = this.reihenfolge();
    $("frage").replaceChildren(el("h2", {}, S.runde === 1 ? "Machst du den Stich?" : "Wie viele Stiche?"),
      el("p", { class: "info" }, satz), liste,
      el("div", { class: S.runde > 11 ? "zahlen viele" : "zahlen" }, Array.from({ length: S.runde + 1 }, (_, i) => el("button", { type: "button", disabled: i === nein, title: i === nein ? "Geht nicht, sonst gehen die Prognosen auf" : null, onclick: () => this.offen?.(i) }, String(i)))));
    $("frage").hidden = false;
  }
  frageKarte() {
    const S = this.S, ok = darf(S), f = gefordert(S.stich.map((x) => x.karte)), muss = f !== null && S.spieler[S.dran].hand.some((k) => farbe(k) === f);
    this.hinweis(muss ? `Bediene ${ABTEILUNGEN[f]}` : S.stich.length ? "Freie Wahl" : "Du spielst aus");
    if (!ok.includes(this.gewaehlt) && !this.zug) this.gewaehlt = null; // vorgemerkt, passt aber nicht zum Stich
    if (ok.length === 1 && !this.zug) this.gewaehlt = ok[0];
    this.dimme();
  }
  /** Die Karte, die schon vor dem eigenen Zug angehoben wurde. Passt sie nicht zum Stich, wird ganz normal gefragt. */
  spieleVorgemerkte() {
    const id = this.gewaehlt; if (id === null || !darf(this.S).includes(id)) return false;
    this.taub = this.b.zeit + 0.4; // wer gerade noch tippt, hebt sonst aus Versehen die Nachbarkarte an
    this.offen(id); return true;
  }
  spieleGewaehlte(id) {
    if (!this.offen || this.S.phase !== "spielen") return;
    if (!darf(this.S).includes(id)) {
      klang.spiele("fehler"); this.karten[id].schubse(0.12, 0);
      this.melde(`Du musst ${ABTEILUNGEN[gefordert(this.S.stich.map((x) => x.karte))]} bedienen.`, true); return;
    }
    this.offen(id);
  }

  baueEingabe() {
    // Am Zug: erster Tipp hebt an, zweiter spielt aus. Davor: erster Tipp merkt vor, zweiter steckt zurück.
    const f = this.b.leinwand, amZug = () => !!this.offen && this.S.phase === "spielen", an = () => this.partie && !this.inBilanz && !this.partie.verdeckt;
    const unter = (x, y) => { const k = this.b.finde(x, y, this.hand.map((h) => this.karten[h.id])); return k ? k.id : null; };
    f.addEventListener("pointerdown", (e) => {
      if (!an() || e.button || this.b.zeit < this.taub) return;
      const id = unter(e.clientX, e.clientY);
      if (id === null) { this.gewaehlt = null; return; }
      this.zug = { id, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, war: this.gewaehlt === id, aktiv: false, amZug: amZug(), zeiger: e.pointerId };
      if (this.gewaehlt !== id) klang.spiele("heben");
      this.gewaehlt = id; f.setPointerCapture(e.pointerId);
    });
    f.addEventListener("pointermove", (e) => {
      const z = this.zug; if (!z || z.zeiger !== e.pointerId) return;
      z.x = e.clientX; z.y = e.clientY;
      if (!z.aktiv && z.y0 - z.y > 34 && amZug()) z.aktiv = true;
      if (!z.aktiv && Math.abs(z.x - z.x0) > 9) { // seitlich über die Karten streichen
        const h = this.hand.find((h) => h.id === z.id), reihe = this.hand.filter((x) => Math.abs(x.y - h.y) < h.hoch * 0.25);
        const n = reihe.reduce((a, x) => (x.x - x.breit * 0.5 <= z.x ? x : a), reihe[0]);
        if (n.id !== z.id) { z.id = n.id; z.x0 = z.x - 10; z.war = false; this.gewaehlt = n.id; klang.spiele("heben"); }
      }
    });
    const los = (e, ab) => {
      const z = this.zug; if (!z || z.zeiger !== e.pointerId) return; this.zug = null;
      if (ab || !an()) return;
      if (z.aktiv) { if (z.y < this.handOben) this.spieleGewaehlte(z.id); }
      else if (z.amZug) { if (z.war) this.spieleGewaehlte(z.id); }
      else if (z.war) { if (z.y0 - z.y <= 34) this.gewaehlt = null; } // nach oben gezogen ist kein Zurückstecken
      else if (amZug()) this.spieleVorgemerkte(); // der Zug kam, während der Finger noch lag
    };
    f.addEventListener("pointerup", (e) => los(e, false)); f.addEventListener("pointercancel", (e) => los(e, true));
    addEventListener("keydown", (e) => {
      if (!an() || !this.offen || this.S.phase !== "spielen" || document.querySelector("dialog[open]")) return;
      const ids = this.hand.map((h) => h.id), i = ids.indexOf(this.gewaehlt);
      if (e.key === "ArrowRight") this.gewaehlt = ids[(i + 1) % ids.length]; else if (e.key === "ArrowLeft") this.gewaehlt = ids[(i - 1 + ids.length) % ids.length];
      else if ((e.key === "Enter" || e.key === " ") && i >= 0 && !e.target.closest("button")) this.spieleGewaehlte(ids[i]); else return;
      e.preventDefault(); if (this.gewaehlt !== null) $("ansage").textContent = kartenname(this.gewaehlt);
    });
  }

  // ---------- Warten, Melden ----------

  /** Wartet. Das Tempo kommt nur aus den Einstellungen, Tippen beschleunigt nichts. Nur wer die Partie verlässt, beendet das Warten sofort. */
  pause(s) {
    return new Promise((f) => { const uhr = setTimeout(() => { this.wecker = null; f(); }, s * this.faktor * 1000); this.wecker = () => { clearTimeout(uhr); this.wecker = null; f(); }; });
  }
  hinweis(t) { const e = $("hinweis"); if (t) e.textContent = t; e.classList.toggle("weg", !t); }
  melde(t, fehler = false) {
    const e = $("meldung"); e.textContent = t; e.className = fehler ? "fehler" : ""; clearTimeout(this.meldeuhr);
    this.meldeuhr = setTimeout(() => e.classList.add("weg"), fehler ? 1900 : 1250);
  }
  /** Zettel über der verdeckten Hand. Der Tisch bleibt frei: Was dort liegt, dürfen alle sehen. */
  uebergib(i, verpasst) {
    const S = this.S, { name } = S.spieler[i], l = verpasst ? S.letzter : null;
    this.b.tempo = 1 / this.faktor; this.hinweis(""); this.zeigeMuenzen();
    return new Promise((f) => {
      const auf = el("button", { type: "button", class: "haupt", disabled: true, onclick: () => { $("schutz").hidden = true; f(); } }, "Karten aufdecken");
      $("schutz").replaceChildren(el("p", {}, "Handy an ", el("b", {}, name)), auf,
        l && el("button", { type: "button", class: "rueckblick", onclick: () => letzterStich(S) }, el("span", {}, "Letzter Stich: ", el("b", {}, S.spieler[l.wer].name)), el("u", {}, "ansehen")) || "");
      $("schutz").hidden = false;
      setTimeout(() => { auf.disabled = false; }, 450); // wer gerade noch tippt, deckt sonst fremde Karten auf
    });
  }

  // ---------- Bilanz nach jeder Runde ----------

  /** @param beiWeiter im Internetspiel: Der Zettel bleibt nach dem Tipp liegen, bis alle so weit sind */
  bilanz(ende, { beiWeiter } = {}) {
    const { S, b } = this, runde = S.verlauf.at(-1), liste = rangliste(S), hoch = Math.max(...liste.map((x) => x.punkte)), tief = Math.min(0, ...liste.map((x) => x.punkte));
    this.inBilanz = true; this.hand = []; this.karten.forEach((k) => { k.verstecke(); k.ziel = null; }); b.stapel(...this.stapelort, 0);
    b.raeumeMuenzen(); $("plaetze").replaceChildren(); this.hinweis(""); $("meldung").classList.add("weg");
    b.tempo = 1; klang.spiele(ende ? "sieg" : "bilanz");
    const orte = b.zeigeBalken(S.spieler.map((s) => ({ anteil: hoch === tief ? 0 : (s.punkte - tief) / (hoch - tief), spitze: s.punkte === hoch, minus: s.punkte < 0 })));
    this.marken = orte.map((p, i) => { const e = el("div", { class: "marke" }, el("b", {}, String(S.spieler[i].punkte)), this.nenne(i)); return { e, p: p.clone().setY(p.y + 0.1) }; });
    $("marken").replaceChildren(...this.marken.map((m) => m.e));
    if (ende) { const i = S.spieler.findIndex((s) => s.punkte === hoch); let n = 0; const feuer = () => { if (!this.inBilanz || n++ > 5) return; b.spruehe(orte[i].clone().setY(orte[i].y + 0.4), ["#ffd257", "#f5e9d0", TON.tomate, "#2f8088"], 26, 5); setTimeout(feuer, 480); }; setTimeout(feuer, 600); }
    const sieger = liste.filter((x) => x.platz === 1).map((x) => this.nenne(x.i));
    return new Promise((f) => {
      const zu = (w) => { $("bilanz").hidden = true; this.raeumeBilanz(); f(w); };
      $("bilanz").replaceChildren(
        el("h2", {}, ende ? `${sieger.join(" und ")} ${sieger.length > 1 ? "gewinnen" : sieger[0] === "Du" ? "gewinnst" : "gewinnt"}!` : `Bilanz Runde ${S.runde}`),
        el("table", {}, el("thead", {}, el("tr", {}, ["", "Angesagt", "Gemacht", "Runde", "Gesamt"].map((t) => el("th", { scope: "col" }, t)))),
          el("tbody", {}, liste.map(({ i, platz, punkte }) => { const r = runde[i]; return el("tr", { class: r.plus > 0 ? "gut" : "" }, el("th", { scope: "row" }, `${platz}. ${this.nenne(i)}`), el("td", {}, String(r.prognose)), el("td", {}, String(r.stiche)), el("td", { class: "plus" }, (r.plus > 0 ? "+" : "") + r.plus), el("td", {}, el("b", {}, String(punkte)))); }))),
        ende ? el("div", { class: "knoepfe" }, el("button", { type: "button", onclick: () => zu("menue") }, "Zum Start"), el("button", { type: "button", class: "haupt", onclick: () => zu("nochmal") }, "Noch mal"))
          : el("div", { class: "knoepfe eins" }, el("button", { type: "button", class: "haupt", onclick: () => (beiWeiter ? beiWeiter() : zu("weiter")) }, `Weiter zu Runde ${S.runde + 1}`)));
      $("bilanz").hidden = false; this.passeBilanzAn(0.7);
    });
  }
  warteAuf(namen) {
    const k = $("bilanz").querySelector(".haupt"); if (!k) return;
    k.disabled = true; k.textContent = !namen.length ? "Moment …" : namen.length < 3 ? `Warte auf ${namen.join(" und ")}` : `Warte auf ${namen.length} andere`;
  }
  /** Die Säulen bekommen den Platz, den die Tabelle frei lässt: hochkant darüber, quer links daneben */
  passeBilanzAn(dauer = 0.4) {
    const z = $("bilanz"), q = quer(), schild = Math.max(...this.marken.map((m) => m.e.offsetHeight)) + 14, sicher = parseFloat(getComputedStyle($("leiste")).top) || 0;
    this.b.rahme(q ? "bilanzquer" : "bilanz", { links: 0, oben: schild + sicher, rechts: innerWidth - (q ? z.offsetWidth : 0), unten: innerHeight - (q ? 0 : z.offsetHeight) }, dauer);
  }
  raeumeBilanz() { this.b.versatzZiel.set(0, 0); this.inBilanz = false; this.marken = []; $("marken").replaceChildren(); this.b.raeumeBalken(); }

  /** Partie verlassen: alles vom Tisch */
  brichAb() {
    this.offen = null; this.wecker?.(); this.partie = null; this.hand = []; this.zug = null; this.gewaehlt = null;
    this.karten.forEach((k) => { k.verstecke(); k.ziel = null; k.hellZiel = 1; }); this.b.raeumeMuenzen(); this.b.stapel(...this.stapelort, 0); this.raeumeBilanz();
    this.deckt = null; for (const id of ["frage", "schutz", "bilanz"]) $(id).hidden = true;
    $("plaetze").replaceChildren(); this.hinweis(""); $("meldung").classList.add("weg"); this.b.farbig = false; this.b.stimmung(null); this.b.tempo = 1;
  }
  passeAn() { if (this.inBilanz) this.passeBilanzAn(); else if (this.partie) { if (this.b.ansicht !== this.tisch) this.b.fahre(this.tisch, 0); this.zeige(); } }
}
