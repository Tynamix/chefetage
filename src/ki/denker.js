// Stellt Fragen an die Computer-Gegner. Geht der eigene Thread nicht, wird direkt gerechnet.
import { denke, sicht } from "./gegner.js";

export class Denker {
  constructor() {
    this.offen = new Map();
    this.nr = 0;
    try {
      this.arbeiter = new Worker(new URL("./arbeiter.js", import.meta.url), { type: "module" });
      this.arbeiter.onmessage = ({ data }) => { const o = this.offen.get(data.nr); this.offen.delete(data.nr); if (o) o.fertig(data.antwort); };
      this.arbeiter.onerror = () => { this.arbeiter = null; for (const o of this.offen.values()) o.fertig(denke(o.v)); this.offen.clear(); };
    } catch { this.arbeiter = null; }
  }
  frage(S) { return this.rechne(sicht(S)); }
  /** @param v Sicht eines Computers, wie `sicht` sie liefert */
  rechne(v) {
    if (!this.arbeiter) return Promise.resolve(denke(v));
    return new Promise((fertig) => {
      const nr = ++this.nr;
      this.offen.set(nr, { fertig, v });
      this.arbeiter.postMessage({ nr, v });
    });
  }
}
