// Guides through an online game on the phone. The server decides, this replays and displays.
// Counterpart of local-game.js, the view hardly notices a difference.
import * as R from "../rules/game.js";
import { fillHands, applyServerMove } from "./mirror.js";

const TAKEN_OVER = Symbol("The server moved for me");
const MAX_BACKLOG = 3; // if the display lags behind further than this, it jumps straight to the current state

export class OnlineGame {
  network = true; faceDown = false; hotSeat = false;
  S = null; num = 0; gameNo = 0; viewer = 0; run = 0;
  queue = []; // moves from the server that have not been shown yet
  seats = []; waitingFor = [];
  constructor(view, send) { this.view = view; this.send = send; }

  // ---------- From the server ----------

  applyState(m) {
    const known = this.S && !m.isNew && !m.forced && m.gameNo === this.gameNo && m.num === this.num + this.queue.length;
    if (known && this.queue.length <= MAX_BACKLOG) return;
    const run = ++this.run;
    this.view.reset();
    Object.assign(this, { S: fillHands(m.S), num: m.num, gameNo: m.gameNo, viewer: m.me, ready: m.ready, queue: [], waitingFor: [], myMove: null });
    setTimeout(() => { if (run === this.run) this.runLoop(m.isNew); }); // the old run first has to notice that it is over
  }
  move(m) {
    if (!this.S) return;
    if (m.num <= this.num) { if (this.myMove?.num === m.num && this.myMove.answer !== m.answer) this.send({ t: "state" }); return; } // my own move comes back
    if (m.num !== this.num + this.queue.length + 1) { this.send({ t: "state" }); return; }
    this.queue.push(m);
    if (this.view.pending && this.S.turn === this.viewer) this.view.pending(TAKEN_OVER); else this.bell?.();
  }
  setPresence(seats) { this.seats = seats; if (this.view.game === this && !this.view.inStandings && this.S.phase !== "ended") { this.view.showSeats(); this.showWaiting(); } }
  waiting(waitingFor) { this.waitingFor = waitingFor; this.showWaiting(); }
  /** Does the state here match what the server played last? */
  isAt(num) { return !!this.S && num === this.num + this.queue.length; }
  isAway(i) { const p = this.seats[i]; return !!p && !p.online; }

  showWaiting() {
    const { S, view } = this;
    if (view.inStandings) { if (this.ready) view.waitFor(this.waitingFor.filter((i) => i !== this.viewer).map((i) => S.players[i].name)); return; }
    if (S.turn !== this.viewer && !this.queue.length) view.showHint(this.isAway(S.turn) && ["trump", "bid", "play"].includes(S.phase) ? `${S.players[S.turn].name} ist gerade offline` : "");
  }
  leave() { this.run++; this.view.reset(); }

  // ---------- Flow ----------

  async runLoop(isNew) {
    const run = this.run, { view, S } = this, stale = () => run !== this.run;
    view.game = this;
    if (!isNew) view.show({ instant: true });
    else { await view.deal(); if (stale()) return; }
    for (;;) {
      if (S.phase === "ended") { const w = await view.standings(true); if (!stale()) view.onQuit(w); return; }
      if (S.phase === "scoring") { // continues with the next state from the server
        view.standings(false, { onContinue: () => { this.ready = true; this.send({ t: "continue" }); this.showWaiting(); } }); this.showWaiting(); return;
      }
      if (S.phase === "trick") {
        await view.showTrick(); if (stale()) return;
        const { player } = R.collectTrick(S);
        await view.sweepTrick(player); if (stale()) return;
        continue;
      }
      view.show();
      const player = S.turn, phase = S.phase, me = player === this.viewer;
      let answer;
      if (this.queue.length) {
        if (!me) await view.pause(S.players[player].type === "computer" || this.isAway(player) ? 0.42 : 0.1); if (stale()) return;
        view.showHint("");
        answer = this.queue.shift().answer; this.num++;
        if (!applyServerMove(S, answer, (a, b) => view.swap(a, b)).ok) { this.send({ t: "state" }); return; }
      } else if (me) {
        navigator.vibrate?.(40);
        answer = await view.ask(S); if (stale()) return;
        if (answer === TAKEN_OVER) continue;
        const e = phase === "trump" ? R.chooseTrump(S, answer) : phase === "bid" ? R.placeBid(S, answer) : R.playCard(S, answer);
        if (!e.ok) { view.announce(e.error, true); continue; }
        this.myMove = { num: ++this.num, answer }; this.send({ t: "move", ...this.myMove });
      } else {
        this.showWaiting();
        await new Promise((f) => { this.bell = f; }); if (stale()) return;
        continue;
      }
      if (phase === "trump") await view.trumpChosen(player);
      else if (phase === "bid") view.bidMade(player);
      else await view.cardPlayed(player, answer);
      if (stale()) return;
    }
  }
}
