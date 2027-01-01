// Core of the computer players: plays a round with assumed hands to its end very quickly.
// Six numbers per player: four bit masks for the suits (bit 0 = rank 1), then the number of bosses and coffee machines.
import { suit, isBoss, isCoffee, rank } from "../rules/cards.js";

export const BOSS = 4, COFFEE = 5, SLOTS = 6;
/** Habits that refine the rules of thumb, as bits: lead a worthless card instead of burning high ones, save coffee machines for later, only go for tricks that will hold */
export const LEAD_LOW = 1, SAVE_COFFEE = 2, ONLY_SAFE = 4;
/** Slot and rank (0 to 12) of every card */
export const SLOT = Int8Array.from({ length: 60 }, (_, k) => (isCoffee(k) ? COFFEE : isBoss(k) ? BOSS : suit(k)));
export const BIT = Int8Array.from({ length: 60 }, (_, k) => (k < 52 ? rank(k) - 1 : 0));

const highest = (m) => 31 - Math.clz32(m), lowest = (m) => 31 - Math.clz32(m & -m), aboveMask = (w) => 0x1fff & ~((2 << w) - 1);
const countBits = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };

export class Table {
  constructor(n, trump) {
    this.n = n; this.trump = trump ?? -1;
    this.h = new Int32Array(n * SLOTS); this.targets = new Int8Array(n); this.tricks = new Int8Array(n); this.rest = new Int8Array(n); this.habits = new Int8Array(n);
    this.resetTrick();
  }
  /** New trick */
  resetTrick() { this.count = 0; this.requiredSuit = -1; this.leader = -1; this.slot = BOSS; this.rank = 0; }
  give(p, slot, w) { if (slot < 4) this.h[p * SLOTS + slot] |= 1 << w; else this.h[p * SLOTS + slot]++; this.rest[p]++; }

  /** Would this card beat the best one in the trick so far? */
  beats(slot, w) {
    if (this.slot === COFFEE) return false;
    if (slot === COFFEE || this.leader < 0) return true;
    if (slot === BOSS) return false;
    if (this.slot === BOSS) return true;
    return slot === this.slot ? w > this.rank : slot === this.trump;
  }
  place(p, slot, w) {
    if (this.beats(slot, w)) { this.leader = p; this.slot = slot; this.rank = w; }
    if (this.requiredSuit < 0 && slot !== BOSS) this.requiredSuit = slot; // COFFEE means here: free choice
    this.count++;
  }
  take(p, slot, w) { if (slot < 4) this.h[p * SLOTS + slot] &= ~(1 << w); else this.h[p * SLOTS + slot]--; this.rest[p]--; }

  /** Plays to the end. Afterwards `tricks` holds the tricks. */
  playOut(turn) {
    const { n } = this;
    for (;;) {
      if (this.count === n) { turn = this.leader; this.tricks[turn]++; this.resetTrick(); }
      if (!this.rest[turn]) return;
      const z = this.count ? this.follow(turn) : this.lead(turn), slot = z >> 4, w = z & 15;
      this.take(turn, slot, w); this.place(turn, slot, w);
      turn = turn + 1 === n ? 0 : turn + 1;
    }
  }
  /** Cards of a suit held by the others */
  othersHolding(p, f) { let m = 0; for (let i = 0; i < this.n; i++) if (i !== p) m |= this.h[i * SLOTS + f]; return m; }

  /** Rule of thumb for the first card of a trick */
  lead(p) {
    const { h, trump } = this, o = p * SLOTS, needed = this.targets[p] - this.tricks[p];
    if (needed > 0) {
      if (needed >= this.rest[p] && h[o + COFFEE]) return COFFEE << 4;
      // Safe tricks first, as long as the others still have to follow suit
      let best = -1, amount = 0;
      for (let f = 0; f < 4; f++) {
        const m = h[o + f]; if (!m) continue;
        const w = highest(m), a = this.othersHolding(p, f);
        if (a & aboveMask(w)) continue;
        const g = f === trump ? 1 : 2 + countBits(a);
        if (g > amount) { amount = g; best = f << 4 | w; }
      }
      if (best >= 0) return best;
      if (h[o + COFFEE] && h[o + COFFEE] >= needed && this.rest[p] <= needed + 1) return COFFEE << 4;
      if (this.habits[p] & LEAD_LOW && this.rest[p] > needed) { const z = this.worthlessLead(p); if (z >= 0) return z; }
      // Otherwise draw trump if there is plenty of it, or the card with the fewest higher ones
      let fewest = 99;
      for (let f = 0; f < 4; f++) {
        const m = h[o + f]; if (!m) continue;
        const w = highest(m), g = countBits(this.othersHolding(p, f) & aboveMask(w)) + (f === trump ? 0.5 : 0);
        if (g < fewest) { fewest = g; best = f << 4 | w; }
      }
      if (best >= 0) return best;
      return (h[o + COFFEE] ? COFFEE : BOSS) << 4;
    }
    // Win nothing more: the card with the most cards above it held by the others
    let best = -1, most = -1;
    for (let f = 0; f < 4; f++) {
      const m = h[o + f]; if (!m) continue;
      const w = lowest(m), g = countBits(this.othersHolding(p, f) & aboveMask(w)) - (f === trump ? 0.5 : 0);
      if (g > most) { most = g; best = f << 4 | w; }
    }
    if (h[o + BOSS] && most < 3) return BOSS << 4;
    return best >= 0 ? best : (h[o + BOSS] ? BOSS : COFFEE) << 4;
  }

  /** Lowest card of a short side suit in which the others hold plenty of higher ones, -1 if there is none */
  worthlessLead(p) {
    const { h } = this, o = p * SLOTS; let best = -1, most = 0;
    for (let f = 0; f < 4; f++) {
      const m = h[o + f]; if (!m || f === this.trump) continue;
      const w = lowest(m), g = countBits(this.othersHolding(p, f) & aboveMask(w)) - countBits(m) * 0.3;
      if (g > most) { most = g; best = f << 4 | w; }
    }
    return best;
  }

  /** Rule of thumb for all further cards */
  follow(p) {
    const { h, trump } = this, o = p * SLOTS, needed = this.targets[p] - this.tricks[p], isLast = this.count === this.n - 1, habits = this.habits[p];
    const g = this.requiredSuit, must = g >= 0 && g < 4 && h[o + g] !== 0, from = must ? g : 0, to = must ? g : 3;
    if (needed > 0 && this.slot !== COFFEE) {
      // What would do it? In last position the lowest one suffices, before that it has to be likely to hold.
      let best = -1, price = 1e9;
      for (let f = from; f <= to; f++) {
        let m = h[o + f]; if (!m) continue;
        if (this.slot < 4) { if (f === this.slot) m &= aboveMask(this.rank); else if (f !== trump) continue; }
        if (!m) continue;
        let w, k;
        if (isLast) { w = lowest(m); k = w + (f === trump ? 13 : 0); }
        else {
          const a = this.othersHolding(p, f); w = highest(m);
          const above = countBits(a & aboveMask(w));
          if (above > (habits & ONLY_SAFE ? 0 : 2) && needed < this.rest[p]) continue;
          if (f === trump && f !== g) w = lowest(m);
          else if (!above) { while (m & (1 << (w - 1)) && w > 0) w--; } // the lowest one of a sequence
          k = above * 20 + (f === trump ? 13 : 0) + w;
        }
        if (k < price) { price = k; best = f << 4 | w; }
      }
      if (best >= 0) return best;
      const coffees = h[o + COFFEE], rest = this.rest[p];
      if (coffees && (coffees + 1 >= rest || (habits & SAVE_COFFEE ? needed + 1 >= rest : needed > coffees || isLast))) return COFFEE << 4;
    }
    if (needed > 0) {
      // Give up the trick: get rid of the most worthless card
      let best = -1, price = 1e9;
      for (let f = from; f <= to; f++) {
        const m = h[o + f]; if (!m) continue;
        const w = lowest(m); if (this.beats(f, w) && h[o + BOSS]) continue;
        const k = w + (f === trump ? 20 : 0); if (k < price) { price = k; best = f << 4 | w; }
      }
      if (h[o + BOSS] && price > 6) return BOSS << 4;
      return best >= 0 ? best : (h[o + BOSS] ? BOSS : COFFEE) << 4;
    }
    // Avoid the trick and get rid of the most dangerous card
    if (this.slot === COFFEE && h[o + COFFEE]) return COFFEE << 4;
    let best = -1, rank = -1, small = -1, price = 1e9, large = -1, largeValue = -1;
    for (let f = from; f <= to; f++) {
      const m = h[o + f]; if (!m) continue;
      let below = m;
      if (this.slot === BOSS || this.leader < 0) below = 0;
      else if (f === this.slot) below = m & ~aboveMask(this.rank);
      else if (f === trump && this.slot < 4) below = 0;
      const t = f === trump ? 13 : 0;
      if (below) { const w = highest(below), k = w + t + (countBits(m) === 1 ? 1.5 : 0); if (k > rank) { rank = k; best = f << 4 | w; } }
      if (m !== below) { const a = m & ~below, w = lowest(a), q = highest(a); if (w + t < price) { price = w + t; small = f << 4 | w; } if (q + t > largeValue) { largeValue = q + t; large = f << 4 | q; } }
    }
    if (best >= 0) return best;
    if (h[o + BOSS]) return BOSS << 4;
    if (small < 0) return COFFEE << 4;
    return isLast ? large : small;
  }
}
