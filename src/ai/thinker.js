// Asks the computer players. If the separate thread does not work, the move is computed directly.
import { think, observe } from "./opponent.js";

export class Thinker {
  constructor() {
    this.pending = new Map();
    this.num = 0;
    try {
      this.worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
      this.worker.onmessage = ({ data }) => { const o = this.pending.get(data.num); this.pending.delete(data.num); if (o) o.done(data.answer); };
      this.worker.onerror = () => { this.worker = null; for (const o of this.pending.values()) o.done(think(o.v)); this.pending.clear(); };
    } catch { this.worker = null; }
  }
  ask(S) { return this.compute(observe(S)); }
  /** @param v what a computer player sees, as returned by `observe` */
  compute(v) {
    if (!this.worker) return Promise.resolve(think(v));
    return new Promise((done) => {
      const num = ++this.num;
      this.pending.set(num, { done, v });
      this.worker.postMessage({ num, v });
    });
  }
}
