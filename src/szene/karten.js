// Eine Karte in der Szene: gewölbtes Papier mit Vorder- und Rückseite, das sich zu einem Ziel bewegt.
import { BufferAttribute, BufferGeometry, Group, MeshStandardMaterial, Mesh, Quaternion, SRGBColorSpace, TextureLoader, Vector3 } from "../fremd/three.js";

export const KARTENHOEHE = 1.5;
export const RUECKSEITE = 60;
const SPALTEN = 10, ZEILEN = 7, NX = 12, NY = 3; // Raster wie in werkzeug/karten-atlas.html

let BILD = ""; // schon geladen, siehe laden.js
/** Dasselbe Bild für die flache Anzeige in einem Dialog */
export const kartenbild = (id) => ({ backgroundImage: `url("${BILD}")`, backgroundSize: `${SPALTEN * 100}% ${ZEILEN * 100}%`, backgroundPosition: `${(id % SPALTEN) / (SPALTEN - 1) * 100}% ${Math.floor(id / SPALTEN) / (ZEILEN - 1) * 100}%` });

export async function ladeKartenbild(renderer, adresse) {
  BILD = adresse;
  const t = await new TextureLoader().loadAsync(BILD);
  t.colorSpace = SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  renderer.initTexture(t);
  return t;
}
/** Beide Seiten teilen sich ein Material: helles Papier, runde Ecken über die Durchsichtigkeit im Bild */
export const papier = (bild) => new MeshStandardMaterial({ map: bild, roughness: 0.88, color: "#a9adb6", emissive: "#ffffff", emissiveMap: bild, emissiveIntensity: 0.5, alphaTest: 0.5, alphaToCoverage: true, envMapIntensity: 0.3 });

const sanft = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const aus = (t) => 1 - Math.pow(1 - t, 3);

export class Karte {
  constructor(id, material) {
    this.id = id;
    this.g = new Group();
    this.woelbung = 0;
    this.weg = null;
    const geo = new BufferGeometry(), n = (NX + 1) * (NY + 1);
    this.ort = new BufferAttribute(new Float32Array(n * 2 * 3), 3); this.norm = new BufferAttribute(new Float32Array(n * 2 * 3), 3);
    const uv = new Float32Array(n * 2 * 2), ix = [], e = 0.004;
    for (const seite of [0, 1]) {
      const nr = seite ? RUECKSEITE : id, s = nr % SPALTEN, z = Math.floor(nr / SPALTEN);
      for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) {
        const i = seite * n + y * (NX + 1) + x, u = x / NX;
        uv[i * 2] = (s + e + (seite ? 1 - u : u) * (1 - 2 * e)) / SPALTEN; uv[i * 2 + 1] = 1 - (z + e + (1 - y / NY) * (1 - 2 * e)) / ZEILEN;
        if (x < NX && y < NY) { const a = i, b = i + 1, c = i + NX + 1, d = c + 1; seite ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c); }
      }
    }
    geo.setAttribute("position", this.ort); geo.setAttribute("normal", this.norm); geo.setAttribute("uv", new BufferAttribute(uv, 2)); geo.setIndex(ix);
    this.stoff = material.clone(); this.farbe = material.color.clone(); this.hell = this.hellZiel = 1;
    this.netz = new Mesh(geo, this.stoff); this.netz.castShadow = this.netz.receiveShadow = true; this.netz.userData.karte = this; this.netz.frustumCulled = false;
    this.g.add(this.netz);
    this.biege(0, true);
  }
  biege(w, immer) {
    if (!immer && Math.abs(w - this.woelbung) < 1e-3) return;
    this.woelbung = w;
    const n = (NX + 1) * (NY + 1);
    for (const seite of [0, 1]) for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) {
      const i = seite * n + y * (NX + 1) + x, px = x / NX - 0.5, l = Math.hypot(2 * w * px, 1), v = seite ? -1 : 1;
      this.ort.setXYZ(i, px, (y / NY - 0.5) * KARTENHOEHE, w * (px * px - 0.08) + v * 0.003);
      this.norm.setXYZ(i, (-2 * w * px / l) * v, 0, v / l);
    }
    this.ort.needsUpdate = this.norm.needsUpdate = true;
  }
  /**
   * @param {{p: Vector3, q: Quaternion, s?: number, w?: number}} ziel
   * @param {{dauer?: number, verzug?: number, bogen?: number, sofort?: boolean, flug?: "segeln"|"salto"}} o
   */
  bewege(ziel, o = {}) {
    const z = { p: ziel.p.clone(), q: ziel.q.clone(), s: ziel.s ?? 1, w: ziel.w ?? 0 };
    this.halt();
    if (o.sofort) { this.setze(z); return Promise.resolve(); }
    return new Promise((fertig) => { this.weg = { z, t: -(o.verzug || 0), dauer: o.dauer || 0.6, bogen: o.bogen ?? 1.2, flug: o.flug, fertig, von: null }; });
  }
  /** Kurzer Schubs in Weltrichtung, federt zurück */
  schubse(x, z) { this.stoss = { x, z, t: 0 }; }
  /** Bricht einen Flug ab. Wer auf ihn wartet, wartet nicht ewig. */
  halt() { const w = this.weg; this.weg = null; w?.fertig(); }
  verstecke() { this.g.visible = false; this.halt(); }
  zeige() { this.g.visible = true; }
  setze({ p, q, s, w }) { this.g.position.copy(p); this.g.quaternion.copy(q); this.g.scale.setScalar(s); this.biege(w); }
  schritt(dt) {
    if (Math.abs(this.hell - this.hellZiel) > 0.004) {
      this.hell += (this.hellZiel - this.hell) * (1 - Math.exp(-dt * 12));
      this.stoff.color.copy(this.farbe).multiplyScalar(this.hell); this.stoff.emissiveIntensity = 0.5 * this.hell * this.hell;
    }
    if (this.stoss) {
      const s = this.stoss; s.t += dt / 0.5;
      const f = s.t >= 1 ? 0 : Math.sin(Math.PI * Math.sqrt(s.t)) * (1 - s.t * 0.4);
      this.netz.position.set(s.x * f, -s.z * f, 0); if (s.t >= 1) this.stoss = null;
    }
    const w = this.weg;
    if (!w) return;
    w.t += dt;
    if (w.t < 0) return;
    w.von ||= { p: this.g.position.clone(), q: this.g.quaternion.clone(), s: this.g.scale.x, w: this.woelbung };
    const u = Math.min(1, w.t / w.dauer), e = sanft(u) * 0.55 + aus(u) * 0.45, h = Math.sin(Math.PI * u);
    this.g.position.lerpVectors(w.von.p, w.z.p, e);
    this.g.quaternion.slerpQuaternions(w.von.q, w.z.q, e);
    this.g.scale.setScalar(w.von.s + (w.z.s - w.von.s) * e);
    this.g.position.y += h * w.bogen;
    let biegung = w.von.w + (w.z.w - w.von.w) * e + h * 0.16;
    if (w.flug === "segeln") { // wie ein Papierflieger: große Schleife, gefaltet, wackelt beim Landen
      const k = u * Math.PI * 2, a = h * (1 - u * 0.35);
      this.g.position.x += Math.sin(k) * 3.1 * a; this.g.position.z += (Math.cos(k) - 1) * 1.5 * a;
      this.g.quaternion.multiply(dreh(0, 0, 1, Math.sin(k) * -0.9 * a)).multiply(dreh(0, 1, 0, Math.sin(k * 2) * 0.55 * a));
      biegung = h * 1.5;
    }
    if (w.flug === "salto") this.g.quaternion.multiply(dreh(1, 0, 0, e * Math.PI * 2));
    this.biege(biegung);
    if (u >= 1) { this.weg = null; this.setze(w.z); w.fertig(); }
  }
}
const dreh = (x, y, z, w) => new Quaternion().setFromAxisAngle(new Vector3(x, y, z), w);
/** Flach auf dem Tisch, um die Hochachse gedreht */
export const flach = (gier = 0, verdeckt = false) => { const q = dreh(1, 0, 0, -Math.PI / 2).multiply(dreh(0, 0, 1, gier)); return verdeckt ? q.multiply(dreh(0, 1, 0, Math.PI)) : q; };
