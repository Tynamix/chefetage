// Guides through a local game: whose turn it is, when the computer moves, when the phone is passed on, what gets saved.
import * as R from "./rules/game.js";
import { saveGame } from "./storage.js";

export class LocalGame {
  constructor(view, thinker) { this.view = view; this.thinker = thinker; this.run = 0; this.S = null; }

  begin(options) {
    this.S = R.newGame(options);
    this.viewer = this.S.players.findIndex((s) => s.type === "human");
    this.faceDown = this.hotSeat;
    this.isNew = true;
    this.missed = new Set();
    return this.runLoop();
  }
  resumeGame({ S, viewer }) {
    this.S = S; this.viewer = viewer; this.faceDown = this.hotSeat; this.isNew = false; this.handover = null;
    this.missed = new Set(S.lastTrick ? this.humans : []);
    return this.runLoop();
  }
  leave() { this.run++; this.view.reset(); }
  get humans() { return this.S.players.flatMap((s, i) => (s.type === "human" ? [i] : [])); }
  get hotSeat() { return this.humans.length > 1; }
  /** Who needs the phone next? null if only the trick will decide that. */
  get nextHuman() {
    const { S } = this, n = S.players.length, remaining = S.phase === "play" ? n - S.trick.length : n;
    for (let k = 0; k < remaining; k++) { const i = (S.turn + k) % n; if (S.players[i].type === "human") return i; }
    return null;
  }
  /** Phone to player i: the table turns, the hand stays face down until i reveals it. Computers keep playing meanwhile. */
  passDevice(i) {
    const run = this.run;
    this.viewer = i; this.faceDown = true; this.view.show();
    this.handover = this.view.handOver(i, this.missed.has(i)).then(() => {
      if (run !== this.run) return;
      this.missed.delete(i); this.faceDown = false; this.view.show();
    });
  }
  get current() { return this.S.players[this.S.turn]; }
  save() { saveGame(this.S.phase === "ended" ? null : { S: this.S, viewer: this.viewer }); }

  async runLoop() {
    const run = ++this.run, { view } = this, stale = () => run !== this.run;
    view.game = this;
    if (!this.isNew) view.show({ instant: true });
    for (;;) {
      const { S } = this;
      if (this.isNew) {
        this.isNew = false; this.handover = null; this.missed.clear();
        if (this.hotSeat) this.viewer = this.nextHuman;
        this.save();
        await view.deal(); if (stale()) return;
      }
      if (S.phase === "scoring" || S.phase === "ended") {
        this.save();
        const next = await view.standings(S.phase === "ended"); if (stale()) return;
        if (S.phase === "ended") return view.onQuit(next);
        R.newRound(S); this.isNew = true; this.faceDown = this.hotSeat;
        continue;
      }
      if (S.phase === "trick") {
        await view.showTrick(); if (stale()) return;
        const { player } = R.collectTrick(S); this.save();
        for (const i of this.humans) if (i !== this.viewer) this.missed.add(i);
        await view.sweepTrick(player); if (stale()) return;
        continue;
      }
      if (this.hotSeat) {
        const i = this.nextHuman;
        if (i !== null && (i !== this.viewer || (this.faceDown && !this.handover))) this.passDevice(i);
      }
      let answer;
      if (this.current.type === "computer") {
        view.show();
        const thinking = this.thinker.ask(S);
        await view.pause(S.phase === "play" ? 0.42 : 0.5);
        answer = await thinking; if (stale()) return;
      } else {
        await this.handover; if (stale()) return;
        view.show();
        answer = await view.ask(S); if (stale()) return;
      }
      const player = S.turn, phase = S.phase;
      const e = phase === "trump" ? R.chooseTrump(S, answer) : phase === "bid" ? R.placeBid(S, answer) : R.playCard(S, answer);
      if (!e.ok) { view.announce(e.error, true); continue; }
      this.save();
      if (phase === "trump") await view.trumpChosen(player);
      else if (phase === "bid") view.bidMade(player);
      else await view.cardPlayed(player, answer);
      if (stale()) return;
    }
  }
}
