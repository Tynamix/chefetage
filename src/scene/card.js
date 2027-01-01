// A card in the scene: curved paper with front and back that moves to a target.
import { BufferAttribute, BufferGeometry, Group, MeshStandardMaterial, Mesh, Quaternion, SRGBColorSpace, TextureLoader, Vector3 } from "../vendor/three.js";

export const CARD_HEIGHT = 1.5;
export const BACK_FACE = 60;
const COLUMNS = 10, ROWS = 7, NX = 12, NY = 3; // grid as in tools/card-atlas.html

let imageUrl = ""; // already loaded, see loader.js
/** The same image for the flat display in a dialog */
export const cardImage = (id) => ({ backgroundImage: `url("${imageUrl}")`, backgroundSize: `${COLUMNS * 100}% ${ROWS * 100}%`, backgroundPosition: `${(id % COLUMNS) / (COLUMNS - 1) * 100}% ${Math.floor(id / COLUMNS) / (ROWS - 1) * 100}%` });

export async function loadCardImage(renderer, address) {
  imageUrl = address;
  const t = await new TextureLoader().loadAsync(imageUrl);
  t.colorSpace = SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  renderer.initTexture(t);
  return t;
}
/** Both sides share one material: bright paper, rounded corners via the transparency of the image */
export const paper = (image) => new MeshStandardMaterial({ map: image, roughness: 0.88, color: "#a9adb6", emissive: "#ffffff", emissiveMap: image, emissiveIntensity: 0.5, alphaTest: 0.5, alphaToCoverage: true, envMapIntensity: 0.3 });

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

export class Card {
  constructor(id, material) {
    this.id = id;
    this.g = new Group();
    this.curvature = 0;
    this.motion = null;
    const geo = new BufferGeometry(), n = (NX + 1) * (NY + 1);
    this.positions = new BufferAttribute(new Float32Array(n * 2 * 3), 3); this.normals = new BufferAttribute(new Float32Array(n * 2 * 3), 3);
    const uv = new Float32Array(n * 2 * 2), ix = [], e = 0.004;
    for (const side of [0, 1]) {
      const num = side ? BACK_FACE : id, s = num % COLUMNS, z = Math.floor(num / COLUMNS);
      for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) {
        const i = side * n + y * (NX + 1) + x, u = x / NX;
        uv[i * 2] = (s + e + (side ? 1 - u : u) * (1 - 2 * e)) / COLUMNS; uv[i * 2 + 1] = 1 - (z + e + (1 - y / NY) * (1 - 2 * e)) / ROWS;
        if (x < NX && y < NY) { const a = i, b = i + 1, c = i + NX + 1, d = c + 1; side ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c); }
      }
    }
    geo.setAttribute("position", this.positions); geo.setAttribute("normal", this.normals); geo.setAttribute("uv", new BufferAttribute(uv, 2)); geo.setIndex(ix);
    this.material = material.clone(); this.baseColor = material.color.clone(); this.brightness = this.brightnessTarget = 1;
    this.mesh = new Mesh(geo, this.material); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.userData.card = this; this.mesh.frustumCulled = false;
    this.g.add(this.mesh);
    this.bend(0, true);
  }
  bend(w, force) {
    if (!force && Math.abs(w - this.curvature) < 1e-3) return;
    this.curvature = w;
    const n = (NX + 1) * (NY + 1);
    for (const side of [0, 1]) for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) {
      const i = side * n + y * (NX + 1) + x, px = x / NX - 0.5, l = Math.hypot(2 * w * px, 1), v = side ? -1 : 1;
      this.positions.setXYZ(i, px, (y / NY - 0.5) * CARD_HEIGHT, w * (px * px - 0.08) + v * 0.003);
      this.normals.setXYZ(i, (-2 * w * px / l) * v, 0, v / l);
    }
    this.positions.needsUpdate = this.normals.needsUpdate = true;
  }
  /**
   * @param {{p: Vector3, q: Quaternion, s?: number, w?: number}} target
   * @param {{duration?: number, delay?: number, lift?: number, instant?: boolean, flight?: "glide"|"flip"}} o
   */
  flyTo(target, o = {}) {
    const z = { p: target.p.clone(), q: target.q.clone(), s: target.s ?? 1, w: target.w ?? 0 };
    this.cancelFlight();
    if (o.instant) { this.snapTo(z); return Promise.resolve(); }
    return new Promise((done) => { this.motion = { z, t: -(o.delay || 0), duration: o.duration || 0.6, lift: o.lift ?? 1.2, flight: o.flight, done, from: null }; });
  }
  /** Short nudge in world direction, springs back */
  nudge(x, z) { this.jolt = { x, z, t: 0 }; }
  /** Cancels a flight. Whoever waits for it does not wait forever. */
  cancelFlight() { const w = this.motion; this.motion = null; w?.done(); }
  hide() { this.g.visible = false; this.cancelFlight(); }
  show() { this.g.visible = true; }
  snapTo({ p, q, s, w }) { this.g.position.copy(p); this.g.quaternion.copy(q); this.g.scale.setScalar(s); this.bend(w); }
  step(dt) {
    if (Math.abs(this.brightness - this.brightnessTarget) > 0.004) {
      this.brightness += (this.brightnessTarget - this.brightness) * (1 - Math.exp(-dt * 12));
      this.material.color.copy(this.baseColor).multiplyScalar(this.brightness); this.material.emissiveIntensity = 0.5 * this.brightness * this.brightness;
    }
    if (this.jolt) {
      const s = this.jolt; s.t += dt / 0.5;
      const f = s.t >= 1 ? 0 : Math.sin(Math.PI * Math.sqrt(s.t)) * (1 - s.t * 0.4);
      this.mesh.position.set(s.x * f, -s.z * f, 0); if (s.t >= 1) this.jolt = null;
    }
    const w = this.motion;
    if (!w) return;
    w.t += dt;
    if (w.t < 0) return;
    w.from ||= { p: this.g.position.clone(), q: this.g.quaternion.clone(), s: this.g.scale.x, w: this.curvature };
    const u = Math.min(1, w.t / w.duration), e = ease(u) * 0.55 + easeOut(u) * 0.45, h = Math.sin(Math.PI * u);
    this.g.position.lerpVectors(w.from.p, w.z.p, e);
    this.g.quaternion.slerpQuaternions(w.from.q, w.z.q, e);
    this.g.scale.setScalar(w.from.s + (w.z.s - w.from.s) * e);
    this.g.position.y += h * w.lift;
    let curve = w.from.w + (w.z.w - w.from.w) * e + h * 0.16;
    if (w.flight === "glide") { // like a paper plane: big loop, folded, wobbles on landing
      const k = u * Math.PI * 2, a = h * (1 - u * 0.35);
      this.g.position.x += Math.sin(k) * 3.1 * a; this.g.position.z += (Math.cos(k) - 1) * 1.5 * a;
      this.g.quaternion.multiply(axisRotation(0, 0, 1, Math.sin(k) * -0.9 * a)).multiply(axisRotation(0, 1, 0, Math.sin(k * 2) * 0.55 * a));
      curve = h * 1.5;
    }
    if (w.flight === "flip") this.g.quaternion.multiply(axisRotation(1, 0, 0, e * Math.PI * 2));
    this.bend(curve);
    if (u >= 1) { this.motion = null; this.snapTo(w.z); w.done(); }
  }
}
const axisRotation = (x, y, z, w) => new Quaternion().setFromAxisAngle(new Vector3(x, y, z), w);
/** Flat on the table, rotated around the vertical axis */
export const flatOnTable = (yaw = 0, faceDown = false) => { const q = axisRotation(1, 0, 0, -Math.PI / 2).multiply(axisRotation(0, 0, 1, yaw)); return faceDown ? q.multiply(axisRotation(0, 1, 0, Math.PI)) : q; };
