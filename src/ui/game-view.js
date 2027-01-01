// Shows a game on the stage: hand, seats, trick, bids, standings. Decides no rules, only queries them.
import { playable, ranking, forbiddenBid } from "../rules/game.js";
import { SUITS, suit, isBoss, isCoffee, name as cardName } from "../rules/cards.js";
import { requiredSuit, winningIndex } from "../rules/trick.js";
import { flatOnTable, cardImage } from "../scene/card.js";
import { Quaternion, V } from "../scene/stage.js";
import { SUIT_COLORS, COLORS } from "../scene/materials.js";
import { Vector2, Vector3 } from "../vendor/three.js";
import * as sound from "../sound.js";
import { showLastTrick } from "./dialogs.js";
import { $, el, icon } from "./dom.js";

const SEAT_SPOTS = {
  2: [[-3.7, -2.3], [3.7, -2.3]],
  3: [[-3.8, -1.5], [0, -4.9], [3.8, -1.5]],
  4: [[-3.8, -0.6], [-1.5, -5], [1.5, -5], [3.8, -0.6]],
  5: [[-3.8, 0], [-3.7, -3.3], [0, -5], [3.7, -3.3], [3.8, 0]],
};
/** Where the played cards lie so that none covers another. The own one last. */
const TRICK_SPOTS = {
  2: [[-1.2, -2.5], [1.2, -2.5], [0, 0.3]],
  3: [[-1.72, -1], [0, -2.95], [1.72, -1], [0, 0.35]],
  4: [[-1.72, -0.5], [-0.88, -3.1], [0.88, -3.1], [1.72, -0.5], [0, 0.35]],
  5: [[-1.72, -0.6], [-1.72, -3.12], [0, -3.12], [1.72, -3.12], [1.72, -0.6], [0, 0.35]],
};
const TRICK_CARD_SCALE = { 2: 1.8, 3: 1.7, 4: 1.66, 5: 1.64 };
const MY_SPOT = [0, 3.45];
/** Landscape and desktop: more room beside the hand, less above it */
const isWide = () => innerWidth > innerHeight * 1.1;
export const TEMPO = { calm: 1.6, normal: 1, fast: 0.5 };
/** Width of the frame around the trump card, in pixels */
const FRAME = innerWidth < 340 ? 4 : 6;
/** Outline of the top bar, inset by d. With a card it reaches further down on the left (to kr, ku), the bids are shown there, too. */
const barOutline = (d, w, h, kr, ku) => {
  const r = 14 - d, a = (dx, dy, inner) => `a${inner ? 10 + d : r} ${inner ? 10 + d : r} 0 0 ${inner ? 0 : 1} ${dx} ${dy}`;
  const header = `M${d + r} ${d}H${w - d - r}${a(r, r)}V${h - d - r}${a(-r, r)}`;
  if (!kr || ku - h < 24) return `${header}H${d + r}${a(-r, -r)}V${d + r}${a(r, -r)}Z`;
  return `${header}H${kr + 10}${a(-10 - d, 10 + d, true)}V${ku - d - r}${a(-r, r)}H${d + r}${a(-r, -r)}V${d + r}${a(r, -r)}Z`;
};
const Z = new Vector3(0, 0, 1), Y = new Vector3(0, 1, 0);
const rollBy = (w) => new Quaternion().setFromAxisAngle(Z, w);
const FACE_DOWN_TO_CAMERA = new Quaternion().setFromAxisAngle(Y, Math.PI);

export class GameView {
  constructor(stage, cards) {
    this.b = stage; this.cards = cards; this.game = null; this.tempo = "normal";
    this.hand = []; this.selected = null; this.drag = null; this.ignoreTapsUntil = 0; this.barLabels = [];
    stage.onFrame = (dt) => this.everyFrame(dt);
    this.bindInput();
  }
  get S() { return this.game.S; }
  /** From round 11 on, the hand needs two rows on a phone. Then everything on the table moves back a little. */
  get tight() { return this.S.round > 10 && innerWidth < 700 && !isWide() ? 0.35 : 0; }
  get table() { return isWide() ? "tableWide" : "table"; }
  /** The trump card flies into the frame of the top bar at the top left. There it then lies as a straight image. */
  get trumpPlacement() {
    const e = $("top-bar").getBoundingClientRect(), l = (e.left || 8) + FRAME, o = (e.top || 10) + FRAME, num = `t${innerWidth}x${innerHeight}x${l}x${o}`;
    if (this.placement?.num === num) return this.placement;
    const width = Math.round(isWide() ? Math.min(innerWidth * 0.09, innerHeight * 0.18, 100) : Math.min(innerWidth * 0.185, innerHeight * 0.1, 120)), height = width * 1.5;
    return this.placement = this.inTableView((b) => {
      const p = b.toTable(l + width / 2, o + height / 2), s = width / (b.toPixel(V(p.x + 0.5, 0, p.z))[0] - b.toPixel(V(p.x - 0.5, 0, p.z))[0]);
      return { num, x: p.x, z: p.z, s, width, height };
    });
  }
  get trumpSpot() { const { x, z } = this.trumpPlacement; return [x, z]; }
  get trumpTarget() { const { num, x, z, s } = this.trumpPlacement; return { num, p: V(x, 0.03, z), q: flatOnTable(0), s }; }
  get drawPileSpot() { return this.trumpSpot; } // cards are dealt from here
  get factor() { return TEMPO[this.tempo]; }

  // ---------- Seats ----------

  /** Table position of a player as seen by the viewer */
  seatSpot(i) {
    const n = this.S.players.length, r = (i - this.game.viewer + n) % n;
    if (!r) return MY_SPOT;
    const [x, z] = SEAT_SPOTS[n - 1][r - 1]; return [x, z > 0 || z < -4 ? z - this.tight : z]; // at the back as well, otherwise the fans there cover the played cards
  }
  trickSpot(i) {
    const n = this.S.players.length, r = (i - this.game.viewer + n) % n, [x, z] = TRICK_SPOTS[n - 1][(r || n) - 1];
    return { x, z: z - this.tight, w: x * -0.035 };
  }
  trickTarget(i) { const o = this.trickSpot(i); return { p: V(o.x, 0.04 + (o.z + 4) * 0.012, o.z), q: flatOnTable(o.w), s: TRICK_CARD_SCALE[this.S.players.length - 1] }; }

  // ---------- Hand ----------

  /** Screen positions of the hand cards. Many cards on narrow screens: two rows. */
  layoutHand() {
    const S = this.S, ids = S.players[this.game.viewer].hand, W = innerWidth, H = innerHeight, n = ids.length;
    if (!ids.includes(this.selected)) this.selected = null; // played, or someone else has the phone now
    const width = Math.min(W * 0.27, H * 0.145, 150), height = width * 1.5, rows = n > 10 && W < 700 ? 2 : 1, place = Math.min(W - (isWide() ? 230 : 12), 980);
    const perRow = Math.ceil(n / rows), edge = Math.max(8, parseFloat(getComputedStyle(document.body).getPropertyValue("--safe-bottom")) || 0);
    this.hand = ids.map((id, i) => {
      const row = rows === 2 && i < n - Math.floor(n / 2) ? 1 : 0, inRow = rows === 1 ? n : row ? n - Math.floor(n / 2) : Math.floor(n / 2);
      const k = rows === 1 || row ? i : i - (n - Math.floor(n / 2)), step = Math.min(width * 0.9, perRow > 1 ? (place - width) / (perRow - 1) : 0), u = k - (inRow - 1) / 2;
      const m = inRow > 1 ? u / ((inRow - 1) / 2) : 0;
      return { id, x: W / 2 + u * step, y: H - edge - height / 2 - 4 - row * height * 0.46 + m * m * height * 0.05, roll: -m * Math.min(0.09, inRow * 0.014), width, height, num: i, row, step, place };
    });
    this.raise = rows === 2 ? 0.16 : 0.3; // how far a lifted card slides up, in card heights
    this.labelTop = H - edge - height - 4 - (rows - 1) * height * 0.46 - height * (this.raise + 0.03) - 38; // above it there is room for the own label
    this.handRight = Math.max(...this.hand.map((h) => h.x), W / 2) + width / 2;
    this.handTop = H - edge - height - 4 - (rows - 1) * height * 0.46;
    document.body.style.setProperty("--hand", `${H - this.handTop}px`);
  }
  /** The lifted card gets more room, the others move closer together. That way it covers no neighbor. */
  spreadHand() {
    const g = this.hand.find((h) => h.id === this.selected), num = `${this.selected}`;
    if (this.hand.spreadFor === num) return;
    this.hand.spreadFor = num; for (const h of this.hand) h.sx = h.x;
    if (!g) return;
    const row = this.hand.filter((h) => h.row === g.row), n = row.length, i = row.indexOf(g), { width, step, place } = g;
    if (n < 3 || i === n - 1) return;
    const selectedStep = Math.max(step, width * 0.74), s = Math.min(step, (place - width - selectedStep) / (n - 2));
    let x = innerWidth / 2 - (selectedStep + s * (n - 2)) / 2; for (const h of row) { h.sx = x; x += h === g ? selectedStep : s; }
  }
  everyFrame(dt) {
    const b = this.b; this.spreadHand();
    if (this.game && !this.inStandings) for (const h of this.hand) {
      const k = this.cards[h.id];
      if (h.startAt > b.time) continue;
      const dragging = this.drag && this.drag.id === h.id && this.drag.active, raised = this.selected === h.id, m = dragging ? 1.16 : raised ? 1.05 : 1;
      const x = dragging ? this.drag.x : h.sx, y = dragging ? this.drag.y - h.height * 0.35 : h.y - (raised ? h.height * this.raise : 0);
      const depth = 6.6 - h.num * 0.03 - (dragging ? 0.75 : 0), o = b.inFrontOfCamera(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, depth);
      const q = o.q.multiply(rollBy(raised || dragging ? 0 : h.roll)); if (this.game.faceDown) q.multiply(FACE_DOWN_TO_CAMERA);
      const s = o.viewWidth * h.width * m / innerWidth, f = b.reducedMotion ? 1 : 1 - Math.exp(-dt * (dragging ? 30 : 13) * Math.max(1, b.tempo));
      k.g.position.lerp(o.p, f); k.g.quaternion.slerp(q, f); k.g.scale.setScalar(k.g.scale.x + (s - k.g.scale.x) * f); k.bend(0.05);
    }
    for (const m of this.barLabels) { const [x, y] = b.toPixel(m.p); m.e.style.transform = `translate(-50%,-100%) translate(${x}px,${y - 6}px)`; }
  }

  // ---------- Everything in its place ----------

  show({ instant = false } = {}) {
    const { S, game } = this, b = this.b;
    this.layoutHand();
    const own = new Set(this.hand.map((h) => h.id)), visibleIds = new Set(own);
    for (const id of own) { const k = this.cards[id]; if (!k.g.visible) { k.show(); if (instant || game.faceDown) k.snapTo({ p: V(0, -3, 12), q: flatOnTable(0, game.faceDown), s: 1, w: 0 }); } k.cancelFlight(); k.target = null; }
    const put = (id, target, o) => { const k = this.cards[id]; visibleIds.add(id); const shown = k.g.visible; k.show(); if (k.target !== target.num || !shown) { k.target = target.num; k.flyTo(target, { instant: instant || !shown, duration: 0.35, lift: 0.4, ...o }); } };
    S.players.forEach((s, i) => {
      if (i === game.viewer) return;
      const [x, z] = this.seatSpot(i), shown = Math.min(s.hand.length, 6);
      s.hand.slice(0, shown).forEach((id, j) => put(id, { num: `p${game.viewer}-${i}-${j}-${shown}`, p: V(x + (j - (shown - 1) / 2) * 0.17, 0.03 + j * 0.012, z), q: flatOnTable(-(j - (shown - 1) / 2) * 0.09, true), s: 0.66 }));
    });
    S.trick.forEach(({ player, card }) => put(card, { num: `s${game.viewer}-${player}`, ...this.trickTarget(player) }));
    if (S.trumpCard !== null) put(S.trumpCard, this.trumpTarget);
    this.cards.forEach((k, id) => { if (!visibleIds.has(id)) { k.hide(); k.target = null; } if (!own.has(id)) k.brightnessTarget = 1; });
    if (instant) { this.showCoins(); this.showMood(); b.moveCamera(this.table, b.view === this.table ? 0 : 0.8); }
    this.dimCards(); this.showTopBar(); this.showSeats();
  }
  dimCards() {
    const S = this.S, waiting = this.pending && S.phase === "play", ok = waiting ? new Set(playable(S)) : null;
    for (const h of this.hand) this.cards[h.id].brightnessTarget = ok && !ok.has(h.id) ? 0.42 : 1;
  }
  showCoins() {
    this.b.clearCoins();
    this.S.players.forEach((s, i) => { for (let n = 0; n < s.tricks; n++) this.b.addCoin(...this.coinSpot(i), n, true); });
  }
  coinSpot(i) { const [x, z] = this.seatSpot(i); if (isWide()) { if (i === this.game.viewer) return [7, 1.8]; if (Math.abs(x) > 3) return [Math.sign(x) * 2.75, z + 1]; }
    return i === this.game.viewer ? [2.5, 2.8] : Math.abs(x) > 3 ? [x < 0 ? -3.7 : 3.1, z + 2.3] : [x === 0 ? 1.05 : x < 0 ? x - 1.3 : x + 1, z + 0.1]; }
  showMood() { const S = this.S; this.b.tinted = S.trump !== null; this.b.setMood(S.phase === "trump" ? "gold" : S.trump); }

  showTopBar() {
    const S = this.S, e = $("top-bar"), { width, height } = this.trumpPlacement, kr = width + 2 * FRAME, ku = height + 2 * FRAME, style = document.body.style;
    const kind = this.pendingTrump ? "" : S.phase === "trump" ? "coffee" : S.trump === null ? "none" : S.trump, hasCard = this.pendingTrump ? this.pendingTrump === "card" : S.trumpCard !== null;
    const text = kind === "" ? "…" : kind === "coffee" ? "wird gewählt" : kind === "none" ? "keiner" : SUITS[kind];
    style.setProperty("--frame-w", `${kr}px`); style.setProperty("--frame-h", `${ku}px`);
    e.dataset.kind = kind; e.classList.toggle("with-card", hasCard);
    const image = $("trump-image"); image.hidden = !hasCard || !!this.pendingTrump;
    if (!image.hidden) { image.ariaLabel = `Trumpfkarte: ${cardName(S.trumpCard)}`; Object.assign(image.style, cardImage(S.trumpCard), { left: `${FRAME}px`, top: `${FRAME}px`, width: `${width}px`, height: `${height}px` }); }
    $("trump").replaceChildren(hasCard || kind === "" ? "" : icon(kind), el("span", {}, el("small", {}, "Trumpf"), el("b", {}, text)));
    $("round").replaceChildren(el("span", {}, el("small", {}, "Runde"), el("b", {}, `${S.round} von ${S.rounds}`)));
    const sum = S.players.reduce((a, s) => a + (s.bid ?? 0), 0);
    $("bids").replaceChildren(el("span", {}, el("small", {}, "Angesagt"), el("b", {}, `${sum} von ${S.round}`)));
    const w = e.offsetWidth, h = e.offsetHeight; style.setProperty("--bar-h", `${h}px`);
    const outline = (d) => barOutline(d, w, h, hasCard && !isWide() && kr, ku + $("bids").offsetHeight), [surface, edge] = e.querySelectorAll(":scope > svg > path"), i = FRAME + 1;
    surface.setAttribute("d", outline(0) + (hasCard ? `M${i} ${i}H${kr - i}V${ku - i}H${i}Z` : "")); edge.setAttribute("d", outline(1)); // hole for the card in flight
  }
  showSeats() {
    const { S, game } = this, cramped = this.tight || innerHeight < 620;
    $("seats").replaceChildren(...S.players.map((s, i) => {
      const [x, z] = this.seatSpot(i), me = i === game.viewer, atBack = z < -4 && !isWide(), turn = S.turn === i && !["trick", "scoring", "ended"].includes(S.phase);
      const e = el("div", { class: `seat${me ? " me" : ""}${turn ? " turn" : ""}${atBack ? " back" : ""}${game.isAway?.(i) ? " away" : ""}` }, el("b", {}, me && !game.hotSeat ? "Du" : s.name),
        s.bid === null ? el("span", {}, turn && !me && (game.network || s.type === "computer") ? "überlegt" : S.dealer === i ? (this.isYou(i) ? "gibst" : "gibt") : "–")
          : el("span", { class: s.tricks === s.bid ? "exact" : s.tricks > s.bid ? "over" : "", "aria-label": `${s.tricks} von ${s.bid} Stichen` }, `${s.tricks} von ${s.bid}`));
      if (me && isWide()) { e.style.left = `${Math.min(this.handRight + 62, innerWidth - 58)}px`; e.style.top = `${innerHeight - 58}px`; return e; }
      if (!me && Math.abs(x) > 3) { // outer seats: along the edge so that the labels do not reach into the cards
        const above = !isWide() && cramped && z > -1.6; // otherwise the own label would get in its way
        if (above) e.classList.add("above");
        const [px, py] = this.tablePoint(isWide() ? Math.sign(x) * 5.2 : x, isWide() ? z - 0.95 : above ? z - 0.55 : z + 0.62);
        e.classList.add("outer"); e.style.top = `${py}px`;
        if (isWide()) e.style.left = `${px}px`; else e.style[x < 0 ? "left" : "right"] = ".3rem";
        return e;
      }
      if (z < -4 && isWide()) { this.placeLabel(e, [x + (x > 0 ? 2.5 : -2.5), z - 1]); return e; }
      this.placeLabel(e, me ? [0, 3.35] : [x, z - 0.62]);
      if (atBack) e.style.top = `max(${e.style.top}, calc(var(--safe-top) + var(--bar-h, 3.1rem) + 2.8rem))`; // on short screens not into the top bar
      if (me) e.style.top = `${Math.min(parseFloat(e.style.top), this.labelTop)}px`;
      if (me && cramped) e.classList.add("right");
      return e;
    }));
  }
  placeLabel(e, [x, z]) {
    const [px, py] = this.tablePoint(x, z);
    e.style.left = `clamp(3.1rem, ${px}px, calc(100vw - 3.1rem))`; e.style.top = `${py}px`;
  }
  /** Point on the table in the game look, even while the camera is still moving */
  tablePoint(x, z) { return this.inTableView((b) => b.toPixel(V(x, 0, z))); }
  inTableView(action) {
    const b = this.b, old = { ...b.look }, { reducedMotion, offset } = b; b.reducedMotion = true; b.offset = new Vector2(); b.setLook(this.table); b.updateCamera();
    const p = action(b);
    Object.assign(b.look, old); b.reducedMotion = reducedMotion; b.offset = offset; b.updateCamera(); return p;
  }

  // ---------- Dealing a round ----------

  async deal() {
    const { S, game, b } = this;
    b.tempo = 1 / this.factor;
    b.clearCoins(); b.tinted = false; b.setMood(null); b.moveCamera(this.table, b.view === this.table ? 0.5 : 1);
    this.selected = null; $("seats").replaceChildren();
    sound.play("deal");
    const trump = S.trumpCard; S.trumpCard = null; // still face down
    this.cards.forEach((k) => { k.hide(); k.target = null; });
    const drawPile = { p: V(this.drawPileSpot[0], 0.4, this.drawPileSpot[1]), q: flatOnTable(0, true), s: 0.95, w: 0 };
    S.players.forEach((s) => s.hand.forEach((id) => { this.cards[id].snapTo(drawPile); this.cards[id].show(); }));
    this.pendingTrump = trump === null ? "empty" : "card"; // the trump is still secret, the frame is already there
    this.show();
    S.players.forEach((s, i) => { if (i !== game.viewer) s.hand.slice(0, 6).forEach((id, j) => { const w = this.cards[id].motion; if (w) { w.t = -(i * 0.04 + j * 0.05); w.lift = 1.1; } }); });
    const step = Math.min(0.05, 0.5 / this.hand.length); this.hand.forEach((h, j) => { h.startAt = b.time + (0.12 + j * step) * this.factor; });
    S.trumpCard = trump;
    await this.pause(0.55 + Math.min(0.3, S.round * 0.05)); if (!this.game) return;
    if (trump !== null) {
      const k = this.cards[trump]; k.snapTo(drawPile); k.show(); k.target = this.trumpTarget.num;
      await k.flyTo(this.trumpTarget, { duration: 0.45, lift: 2.6, flight: "flip" });
      if (!this.game) return;
    }
    this.revealTrump(trump);
  }
  revealTrump(card) {
    const { S, b } = this;
    this.pendingTrump = null; this.showMood(); this.showTopBar();
    const p = V(this.trumpSpot[0], 0.3, this.trumpSpot[1]);
    if (S.phase === "trump") { sound.play("coffee"); b.office.brew(); b.spray(p, ["#ffd257", "#fff2c4"], 20, 4); this.announce("Kaffeemaschine! Der Geber wählt den Trumpf."); }
    else if (S.trump !== null) { sound.play("trump"); b.spray(p, [SUIT_COLORS[S.trump], COLORS.cream], 16, 3.6); this.announce(`Trumpf ist ${SUITS[S.trump]}.`); }
    else this.announce(card === null ? "Letzte Runde: kein Trumpf." : "Der Chef liegt oben: kein Trumpf.");
  }
  async trumpChosen(player) {
    const { S, b } = this;
    this.showMood(); this.show(); sound.play("trump");
    b.spray(V(this.trumpSpot[0], 0.3, this.trumpSpot[1]), [SUIT_COLORS[S.trump], COLORS.cream], 16, 3.6);
    this.announce(`${this.displayName(player)} ${this.isYou(player) ? "wählst" : "wählt"} ${SUITS[S.trump]}.`);
    await this.pause(0.5);
  }
  isYou(i) { return i === this.game.viewer && !this.game.hotSeat; }
  displayName(i) { return this.isYou(i) ? "Du" : this.S.players[i].name; }
  bidMade() { sound.play("click"); this.showTopBar(); this.showSeats(); }

  // ---------- Tricks ----------

  async cardPlayed(player, id) {
    const { b, S } = this, k = this.cards[id], target = this.trickTarget(player);
    if (player === this.game.viewer) this.selected = null; // while others play, my preselected card stays up
    this.showHint("");
    if (!k.g.visible) { const [x, z] = this.seatSpot(player); k.snapTo({ p: V(x, 0.06, z), q: flatOnTable(0, true), s: 0.66, w: 0 }); } // large hands are not fully laid out
    k.show(); k.brightnessTarget = 1; k.target = `s${this.game.viewer}-${player}`;
    const flight = isBoss(id) ? k.flyTo(target, { duration: 0.8, lift: 2, flight: "glide" }) : isCoffee(id) ? k.flyTo(target, { duration: 0.5, lift: 2.8, flight: "flip" }) : k.flyTo(target, { duration: 0.36, lift: 1.2 });
    if (isBoss(id)) sound.play("boss");
    if (isCoffee(id)) b.office.brew();
    this.show();
    await flight; if (!this.game) return;
    if (isCoffee(id)) {
      sound.play("coffee"); b.glow.position.set(target.p.x, 2.4, target.p.z); b.flare(COLORS.mustard, 45, 1); b.spray(target.p, ["#ffd257", "#fff2c4", "#e0a526"], 34, 5.5);
      for (const x of S.trick) if (x.card !== id) { const o = this.cards[x.card].g.position, dx = o.x - target.p.x, dz = o.z - target.p.z, l = Math.hypot(dx, dz) || 1; this.cards[x.card].nudge(dx / l * 0.45, dz / l * 0.45); }
    } else if (isBoss(id)) b.spray(target.p, ["#f5e9d0", "#e3a79a"], 7, 2);
    else sound.play("place");
  }
  /** Two face-down cards swap places unnoticed: in an online game it only turns out when playing which one it is. */
  swap(a, b) {
    const x = this.cards[a], y = this.cards[b], placement = (k) => ({ p: k.g.position.clone(), q: k.g.quaternion.clone(), s: k.g.scale.x, w: k.curvature, shown: k.g.visible, target: k.motion ? null : k.target });
    const l = placement(x), m = placement(y);
    for (const [k, n] of [[x, m], [y, l]]) { k.cancelFlight(); k.snapTo(n); k.g.visible = n.shown; k.target = n.target; }
  }
  async showTrick() {
    const S = this.S, g = S.trick[winningIndex(S.trick.map((x) => x.card), S.trump)], target = this.trickTarget(g.player);
    target.p.y += 0.7; target.s *= 1.14;
    this.announce(`${this.displayName(g.player)} ${this.isYou(g.player) ? "machst" : "macht"} den Stich.`);
    this.cards[g.card].flyTo(target, { duration: 0.22, lift: 0 });
    for (const x of S.trick) if (x !== g) this.cards[x.card].brightnessTarget = 0.6;
    await this.pause(0.95);
  }
  async sweepTrick(player) {
    const { S, b } = this, [x, z] = this.seatSpot(player);
    sound.play("trick");
    const num = S.players[player].tricks - 1;
    b.addCoin(...this.coinSpot(player), num);
    this.showSeats();
    await Promise.all(S.lastTrick.cards.map(({ card }, i) => this.cards[card].flyTo({ p: V(x, 0.5, z), q: flatOnTable(i * 0.4), s: 0.15 }, { duration: 0.26, delay: i * 0.02, lift: 0.8 })));
    if (!this.game) return;
    S.lastTrick.cards.forEach(({ card }) => { this.cards[card].hide(); this.cards[card].target = null; });
  }

  // ---------- Questions to the human ----------

  ask(S) {
    this.b.tempo = 1 / this.factor;
    return new Promise((done) => {
      this.pending = (x) => { this.pending = null; this.selected = null; $("question").hidden = true; this.showHint(""); this.dimCards(); done(x); };
      if (S.phase === "play" && !this.drag && this.playPreselected()) return;
      sound.play("turn");
      if (S.phase === "trump") this.askTrump(); else if (S.phase === "bid") this.askBid(); else this.askCard();
    });
  }
  /** Who is on turn when in the first trick. Bidding follows the same order. */
  trickOrder() {
    const S = this.S, n = S.players.length, order = S.players.map((_, i) => (S.dealer + 1 + i) % n), place = order.indexOf(S.turn) + 1;
    return {
      sentence: place === 1 ? "Du spielst aus" : `${S.players[order[0]].name} spielt aus`,
      list: el("ol", { class: "order", "data-n": n, "aria-label": "Reihenfolge im ersten Stich" }, order.map((i) => {
        const s = S.players[i], me = i === S.turn;
        return el("li", { class: me ? "me" : "" }, el("span", {}, me ? "Du" : s.name), el("b", {}, s.bid === null ? (me ? "?" : "–") : String(s.bid)));
      })),
    };
  }
  askTrump() {
    $("question").replaceChildren(el("h2", {}, "Welche Abteilung ist Trumpf?"), el("p", {}, this.trickOrder().sentence),
      el("div", { class: "suits" }, SUITS.map((n, f) => el("button", { type: "button", "data-kind": f, onclick: () => this.pending?.(f) }, icon(f), n))));
    $("question").hidden = false;
  }
  askBid() {
    const S = this.S, blocked = forbiddenBid(S), { sentence, list } = this.trickOrder();
    $("question").replaceChildren(el("h2", {}, S.round === 1 ? "Machst du den Stich?" : "Wie viele Stiche?"),
      el("p", { class: "info" }, sentence), list,
      el("div", { class: S.round > 11 ? "numbers many" : "numbers" }, Array.from({ length: S.round + 1 }, (_, i) => el("button", { type: "button", disabled: i === blocked, title: i === blocked ? "Geht nicht, sonst gehen die Prognosen auf" : null, onclick: () => this.pending?.(i) }, String(i)))));
    $("question").hidden = false;
  }
  askCard() {
    const S = this.S, ok = playable(S), f = requiredSuit(S.trick.map((x) => x.card)), must = f !== null && S.players[S.turn].hand.some((k) => suit(k) === f);
    this.showHint(must ? `Bediene ${SUITS[f]}` : S.trick.length ? "Freie Wahl" : "Du spielst aus");
    if (!ok.includes(this.selected) && !this.drag) this.selected = null; // preselected, but does not fit the trick
    if (ok.length === 1 && !this.drag) this.selected = ok[0];
    this.dimCards();
  }
  /** The card that was lifted before the own turn. If it does not fit the trick, the player is asked as usual. */
  playPreselected() {
    const id = this.selected; if (id === null || !playable(this.S).includes(id)) return false;
    this.ignoreTapsUntil = this.b.time + 0.4; // otherwise a tap still on its way would lift the neighboring card by accident
    this.pending(id); return true;
  }
  playSelected(id) {
    if (!this.pending || this.S.phase !== "play") return;
    if (!playable(this.S).includes(id)) {
      sound.play("error"); this.cards[id].nudge(0.12, 0);
      this.announce(`Du musst ${SUITS[requiredSuit(this.S.trick.map((x) => x.card))]} bedienen.`, true); return;
    }
    this.pending(id);
  }

  bindInput() {
    // On turn: first tap lifts, second plays. Before that: first tap preselects, second puts back.
    const f = this.b.canvas, onTurn = () => !!this.pending && this.S.phase === "play", canInput = () => this.game && !this.inStandings && !this.game.faceDown;
    const cardAt = (x, y) => { const k = this.b.pick(x, y, this.hand.map((h) => this.cards[h.id])); return k ? k.id : null; };
    f.addEventListener("pointerdown", (e) => {
      if (!canInput() || e.button || this.b.time < this.ignoreTapsUntil) return;
      const id = cardAt(e.clientX, e.clientY);
      if (id === null) { this.selected = null; return; }
      this.drag = { id, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, wasSelected: this.selected === id, active: false, onTurn: onTurn(), pointer: e.pointerId };
      if (this.selected !== id) sound.play("lift");
      this.selected = id; f.setPointerCapture(e.pointerId);
    });
    f.addEventListener("pointermove", (e) => {
      const z = this.drag; if (!z || z.pointer !== e.pointerId) return;
      z.x = e.clientX; z.y = e.clientY;
      if (!z.active && z.y0 - z.y > 34 && onTurn()) z.active = true;
      if (!z.active && Math.abs(z.x - z.x0) > 9) { // swiping sideways across the cards
        const h = this.hand.find((h) => h.id === z.id), row = this.hand.filter((x) => Math.abs(x.y - h.y) < h.height * 0.25);
        const n = row.reduce((a, x) => (x.x - x.width * 0.5 <= z.x ? x : a), row[0]);
        if (n.id !== z.id) { z.id = n.id; z.x0 = z.x - 10; z.wasSelected = false; this.selected = n.id; sound.play("lift"); }
      }
    });
    const endDrag = (e, cancelled) => {
      const z = this.drag; if (!z || z.pointer !== e.pointerId) return; this.drag = null;
      if (cancelled || !canInput()) return;
      if (z.active) { if (z.y < this.handTop) this.playSelected(z.id); }
      else if (z.onTurn) { if (z.wasSelected) this.playSelected(z.id); }
      else if (z.wasSelected) { if (z.y0 - z.y <= 34) this.selected = null; } // dragging upwards is not putting back
      else if (onTurn()) this.playPreselected(); // the turn came while the finger was still down
    };
    f.addEventListener("pointerup", (e) => endDrag(e, false)); f.addEventListener("pointercancel", (e) => endDrag(e, true));
    addEventListener("keydown", (e) => {
      if (!canInput() || !this.pending || this.S.phase !== "play" || document.querySelector("dialog[open]")) return;
      const ids = this.hand.map((h) => h.id), i = ids.indexOf(this.selected);
      if (e.key === "ArrowRight") this.selected = ids[(i + 1) % ids.length]; else if (e.key === "ArrowLeft") this.selected = ids[(i - 1 + ids.length) % ids.length];
      else if ((e.key === "Enter" || e.key === " ") && i >= 0 && !e.target.closest("button")) this.playSelected(ids[i]); else return;
      e.preventDefault(); if (this.selected !== null) $("announcer").textContent = cardName(this.selected);
    });
  }

  // ---------- Waiting, announcing ----------

  /** Waits. The pace comes only from the settings, tapping speeds up nothing. Only leaving the game ends the wait at once. */
  pause(s) {
    return new Promise((f) => { const timer = setTimeout(() => { this.endPause = null; f(); }, s * this.factor * 1000); this.endPause = () => { clearTimeout(timer); this.endPause = null; f(); }; });
  }
  showHint(t) { const e = $("hint"); if (t) e.textContent = t; e.classList.toggle("gone", !t); }
  announce(t, error = false) {
    const e = $("message"); e.textContent = t; e.className = error ? "error" : ""; clearTimeout(this.announceTimer);
    this.announceTimer = setTimeout(() => e.classList.add("gone"), error ? 1900 : 1250);
  }
  /** Sheet over the face-down hand. The table stays clear: everyone may see what lies there. */
  handOver(i, missed) {
    const S = this.S, { name } = S.players[i], l = missed ? S.lastTrick : null;
    this.b.tempo = 1 / this.factor; this.showHint(""); this.showCoins();
    return new Promise((f) => {
      const revealButton = el("button", { type: "button", class: "primary", disabled: true, onclick: () => { $("cover").hidden = true; f(); } }, "Karten aufdecken");
      $("cover").replaceChildren(el("p", {}, "Handy an ", el("b", {}, name)), revealButton,
        l && el("button", { type: "button", class: "review", onclick: () => showLastTrick(S) }, el("span", {}, "Letzter Stich: ", el("b", {}, S.players[l.player].name)), el("u", {}, "ansehen")) || "");
      $("cover").hidden = false;
      setTimeout(() => { revealButton.disabled = false; }, 450); // otherwise a tap still on its way would reveal someone else's cards
    });
  }

  // ---------- Standings after every round ----------

  /** @param onContinue in an online game: the sheet stays after the tap until everyone is ready */
  standings(ended, { onContinue } = {}) {
    const { S, b } = this, round = S.history.at(-1), list = ranking(S), highest = Math.max(...list.map((x) => x.score)), lowest = Math.min(0, ...list.map((x) => x.score));
    this.inStandings = true; this.hand = []; this.cards.forEach((k) => { k.hide(); k.target = null; }); b.drawPile(...this.drawPileSpot, 0);
    b.clearCoins(); $("seats").replaceChildren(); this.showHint(""); $("message").classList.add("gone");
    b.tempo = 1; sound.play(ended ? "victory" : "standings");
    const spots = b.showBars(S.players.map((s) => ({ fraction: highest === lowest ? 0 : (s.score - lowest) / (highest - lowest), leading: s.score === highest, negative: s.score < 0 })));
    this.barLabels = spots.map((p, i) => { const e = el("div", { class: "bar-label" }, el("b", {}, String(S.players[i].score)), this.displayName(i)); return { e, p: p.clone().setY(p.y + 0.1) }; });
    $("bar-labels").replaceChildren(...this.barLabels.map((m) => m.e));
    if (ended) { const i = S.players.findIndex((s) => s.score === highest); let n = 0; const fireworks = () => { if (!this.inStandings || n++ > 5) return; b.spray(spots[i].clone().setY(spots[i].y + 0.4), ["#ffd257", "#f5e9d0", COLORS.tomato, "#2f8088"], 26, 5); setTimeout(fireworks, 480); }; setTimeout(fireworks, 600); }
    const winners = list.filter((x) => x.place === 1).map((x) => this.displayName(x.i));
    return new Promise((f) => {
      const close = (w) => { $("standings").hidden = true; this.clearStandings(); f(w); };
      $("standings").replaceChildren(
        el("h2", {}, ended ? `${winners.join(" und ")} ${winners.length > 1 ? "gewinnen" : winners[0] === "Du" ? "gewinnst" : "gewinnt"}!` : `Bilanz Runde ${S.round}`),
        el("table", {}, el("thead", {}, el("tr", {}, ["", "Angesagt", "Gemacht", "Runde", "Gesamt"].map((t) => el("th", { scope: "col" }, t)))),
          el("tbody", {}, list.map(({ i, place, score }) => { const r = round[i]; return el("tr", { class: r.delta > 0 ? "good" : "" }, el("th", { scope: "row" }, `${place}. ${this.displayName(i)}`), el("td", {}, String(r.bid)), el("td", {}, String(r.tricks)), el("td", { class: "delta" }, (r.delta > 0 ? "+" : "") + r.delta), el("td", {}, el("b", {}, String(score)))); }))),
        ended ? el("div", { class: "actions" }, el("button", { type: "button", onclick: () => close("menu") }, "Zum Start"), el("button", { type: "button", class: "primary", onclick: () => close("again") }, "Noch mal"))
          : el("div", { class: "actions single" }, el("button", { type: "button", class: "primary", onclick: () => (onContinue ? onContinue() : close("continue")) }, `Weiter zu Runde ${S.round + 1}`)));
      $("standings").hidden = false; this.fitStandings(0.7);
    });
  }
  waitFor(names) {
    const k = $("standings").querySelector(".primary"); if (!k) return;
    k.disabled = true; k.textContent = !names.length ? "Moment …" : names.length < 3 ? `Warte auf ${names.join(" und ")}` : `Warte auf ${names.length} andere`;
  }
  /** The bars get the space the table leaves free: above it in portrait, to its left in landscape */
  fitStandings(duration = 0.4) {
    const z = $("standings"), q = isWide(), label = Math.max(...this.barLabels.map((m) => m.e.offsetHeight)) + 14, safe = parseFloat(getComputedStyle($("top-bar")).top) || 0;
    this.b.frameBars(q ? "standingsWide" : "standings", { left: 0, top: label + safe, right: innerWidth - (q ? z.offsetWidth : 0), bottom: innerHeight - (q ? 0 : z.offsetHeight) }, duration);
  }
  clearStandings() { this.b.offsetTarget.set(0, 0); this.inStandings = false; this.barLabels = []; $("bar-labels").replaceChildren(); this.b.clearBars(); }

  /** Leaving the game: clear everything off the table */
  reset() {
    this.pending = null; this.endPause?.(); this.game = null; this.hand = []; this.drag = null; this.selected = null;
    this.cards.forEach((k) => { k.hide(); k.target = null; k.brightnessTarget = 1; }); this.b.clearCoins(); this.b.drawPile(...this.drawPileSpot, 0); this.clearStandings();
    this.pendingTrump = null; for (const id of ["question", "cover", "standings"]) $(id).hidden = true;
    $("seats").replaceChildren(); this.showHint(""); $("message").classList.add("gone"); this.b.tinted = false; this.b.setMood(null); this.b.tempo = 1;
  }
  resize() { if (this.inStandings) this.fitStandings(); else if (this.game) { if (this.b.view !== this.table) this.b.moveCamera(this.table, 0); this.show(); } }
}
