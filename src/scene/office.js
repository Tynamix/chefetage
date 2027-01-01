// The office: desk, walls, furniture, lamps. Scale: a card is 1 wide, the table top is at y = 0.
import { BoxGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, RoundedBoxGeometry, Shape, Sprite, SpriteMaterial, TubeGeometry, Vector2, Vector3 } from "../vendor/three.js";
import { chrome, lacquer, panel, skyline, matte, teak, carpet, COLORS } from "./materials.js";

export const DESK = { width: 17, depth: 17.6 };
const FLOOR_Y = -7, WALL_Z = -15;

const V = (x, y, z) => new Vector3(x, y, z);
function part(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
const box = (b, h, t, r = 0.1) => new RoundedBoxGeometry(b, h, t, 3, Math.min(r, b / 2.01, h / 2.01, t / 2.01));
const cylinder = (r1, r2, h, n = 28) => new CylinderGeometry(r1, r2, h, n);
const lathe = (points, n = 40) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), n);
const tube = (points, r, n = 40, closed = false) => new TubeGeometry(new CatmullRomCurve3(points, closed), n, r, 8, closed);
const roundedShape = (b, h, r) => {
  const s = new Shape(), x = b / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
};

export class Office {
  constructor() {
    this.g = new Group();
    this.time = 0;
    this.steamPower = 1;
    this.buildShell(); this.buildDesk(); this.buildCabinets(); this.buildChair(); this.buildDeskItems(); this.buildClock(); this.buildSteam();
  }

  buildShell() {
    const { g } = this;
    const floor = part(new PlaneGeometry(60, 44), matte("#ffffff", 0.98, { map: carpet(16, 12) }), 0, FLOOR_Y, 0, g);
    floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
    this.wall = matte("#d9a441", 0.95, { map: panel(5, 2) });
    const w = part(new PlaneGeometry(60, 24), this.wall, 0, FLOOR_Y + 12, WALL_Z, g); w.castShadow = false;
    // wooden base along the whole wall
    part(new BoxGeometry(60, 4.6, 0.25), matte("#ffffff", 0.55, { map: teak({ x: 3, y: 0.7, seed: 5 }) }), 0, FLOOR_Y + 2.3, WALL_Z + 0.1, g);
    part(new BoxGeometry(60, 0.16, 0.4), chrome("#cfc8ba", 0.35), 0, FLOOR_Y + 4.65, WALL_Z + 0.15, g);
    // wide office window with blinds
    const f = new Group(); f.position.set(5.4, 3.4, WALL_Z + 0.1); g.add(f);
    this.sky = new MeshBasicMaterial({ map: skyline(), color: new Color(0.85, 0.85, 0.85) });
    f.add(new Mesh(new PlaneGeometry(13, 7), this.sky));
    const frame = matte("#d9d4c8", 0.45);
    for (const [b, h, x, y] of [[13.6, 0.3, 0, 3.55], [13.6, 0.3, 0, -3.55], [0.3, 7.3, -6.65, 0], [0.3, 7.3, 6.65, 0], [0.22, 7, -2.2, 0], [0.22, 7, 2.2, 0]]) part(box(b, h, 0.35, 0.05), frame, x, y, 0.12, f);
    const slat = new BoxGeometry(13, 0.05, 0.3), aluminium = matte("#ece6d8", 0.5);
    for (let i = 0; i < 13; i++) part(slat, aluminium, 0, 3.3 - i * 0.3, 0.45, f).rotation.x = 0.5;
    part(box(13.2, 0.3, 0.45, 0.06), aluminium, 0, 3.55, 0.45, f);
    for (const x of [-4.4, 0, 4.4]) part(new BoxGeometry(0.05, 3.7, 0.02), aluminium, x, 1.6, 0.6, f);
  }

  buildDesk() {
    const { g } = this;
    const slab = (b, t, r, h, mat, y) => {
      const geo = new ExtrudeGeometry(roundedShape(b, t, r), { depth: h, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 12 });
      const uv = geo.attributes.uv, po = geo.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, po.getX(i) / 17 + 0.5, po.getY(i) / 12 + 0.5);
      const m = part(geo, mat, 0, y, 0, g); m.rotation.x = -Math.PI / 2; return m;
    };
    // executive desk: large, calm walnut top on two drawer units
    const wood = lacquer("#c9b3a2", { map: teak({ seed: 31, lightness: -9 }), roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4 });
    slab(DESK.width, DESK.depth, 0.35, 0.36, wood, -0.47).position.z = 0.1;
    for (const x of [-6, 6]) {
      part(box(4, 6.1, 15, 0.08), wood, x, -3.7, 0.4, g);
      for (let i = 0; i < 3; i++) { part(box(3.6, 1.75, 0.1, 0.05), wood, x, -1.75 - i * 1.95, 7.95, g); part(box(1.1, 0.12, 0.16, 0.05), chrome("#cfc8ba", 0.3), x, -1.4 - i * 1.95, 8.08, g); }
    }
    // leather desk pad with seam
    this.leather = matte("#205a60", 0.85);
    slab(8.3, 8, 0.3, 0.02, this.leather, -0.1).position.z = -1.1;
    const s = roundedShape(8, 7.7, 0.22).getPoints(10).map((p) => V(p.x, 0, p.y - 1.1));
    const seam = part(tube(s, 0.014, 260, true), matte("#cbb48a", 0.8), 0, 0.005, 0, g); seam.castShadow = false;
  }

  /** Filing cabinets made of sheet metal, the coffee machine on top */
  buildCabinets() {
    const s = new Group(); s.position.set(-6.2, FLOOR_Y, WALL_Z + 1.8); this.g.add(s);
    const metal = lacquer("#6f7a70", { clearcoat: 0.2, roughness: 0.55 }), front = lacquer("#7d897e", { clearcoat: 0.2, roughness: 0.5 }), handle = chrome("#d6d0c2", 0.3), label = matte("#f3ead6", 0.8);
    for (let i = 0; i < 4; i++) {
      const x = -3.45 + i * 2.3; part(box(2.24, 4.4, 2.6, 0.05), metal, x, 2.22, 0, s);
      for (let k = 0; k < 3; k++) { const y = 0.82 + k * 1.42; part(box(2.02, 1.3, 0.08, 0.04), front, x, y, 1.33, s); part(box(0.72, 0.1, 0.14, 0.04), handle, x, y - 0.08, 1.42, s); part(box(0.62, 0.26, 0.03, 0.01), label, x, y + 0.3, 1.385, s); }
    }
    this.buildCoffeeMachine(s);
  }

  /** The sacred lever machine */
  buildCoffeeMachine(s) {
    const k = new Group(); k.position.set(0.6, 4.45, 0.1); k.scale.setScalar(1.12); s.add(k);
    this.coffeeMachine = k;
    const c = chrome("#efeae0", 0.16), red = lacquer("#c93a24"), wood = matte("#4a2312", 0.4), dark = matte("#241a16", 0.5);
    part(box(3.5, 0.35, 1.9, 0.12), dark, 0, 0.18, 0, k);
    part(box(3.3, 0.16, 1.1, 0.05), c, 0, 0.42, 0.42, k);
    part(box(3.5, 1.25, 1.0, 0.22), red, 0, 1.2, -0.42, k);
    part(box(3.7, 0.85, 1.75, 0.3), c, 0, 2.05, 0, k);
    part(box(2.2, 0.42, 0.06, 0.1), red, 0, 2.05, 0.88, k);
    for (const x of [-1.5, 1.5]) for (const z of [-0.6, 0.6]) part(cylinder(0.04, 0.04, 0.4), c, x, 2.62, z, k);
    for (const z of [-0.6, 0.6]) part(cylinder(0.04, 0.04, 3.1), c, 0, 2.8, z, k).rotation.z = Math.PI / 2;
    this.levers = [-0.85, 0.85].map((x) => {
      part(cylinder(0.27, 0.27, 0.95), c, x, 2.35, 0.75, k); part(cylinder(0.3, 0.24, 0.3), c, x, 1.62, 0.75, k);
      const h = new Group(); h.position.set(x, 2.8, 0.75); k.add(h);
      part(cylinder(0.05, 0.05, 1.3), c, 0, 0.62, 0, h); part(new CapsuleGeometry(0.11, 0.5, 6, 14), wood, 0, 1.45, 0, h);
      const g = part(cylinder(0.07, 0.09, 0.75), wood, x, 1.5, 1.25, k); g.rotation.x = Math.PI / 2 - 0.12;
      part(lathe([[0, 0], [0.13, 0], [0.24, 0.12], [0.26, 0.32], [0.23, 0.32], [0.2, 0.14], [0, 0.08]]), lacquer("#f6ecd8"), x, 0.5, 0.75, k);
      return h;
    });
    part(new CircleGeometry(0.17, 24), matte("#f8f0dc", 0.4), 0, 1.35, 0.1, k);
  }

  /** Executive chair opposite: black leather, chrome base */
  buildChair() {
    const s = new Group(); s.position.set(0, -2.4, -11.2); this.g.add(s);
    const leather = lacquer("#26211f", { clearcoat: 0.25, roughness: 0.55 }), c = chrome();
    for (let i = 0; i < 4; i++) part(box(3.1, 0.95, 0.62, 0.28), leather, 0, 0.5 + i * 0.86, -0.75 - i * 0.07, s);
    part(box(3.1, 0.7, 2.8, 0.3), leather, 0, -0.2, 0.75, s);
    for (const x of [-1.75, 1.75]) { part(box(0.42, 0.3, 2.2, 0.14), leather, x, 0.95, 0.6, s); part(box(0.12, 1.2, 0.3, 0.05), c, x, 0.35, 0.6, s); }
    part(cylinder(0.14, 0.14, 3), c, 0, -2, 0.6, s);
    for (let i = 0; i < 5; i++) { const a = new Group(); a.position.set(0, -4.1, 0.6); a.rotation.y = i * Math.PI * 0.4; s.add(a); part(box(1.7, 0.16, 0.24, 0.06), c, 0.85, 0, 0, a); }
  }

  /** Only two things on the desk, both at the far edge: phone and letter tray */
  buildDeskItems() {
    const t = new Group(); t.position.set(6.4, 0, -4.4); t.rotation.y = -0.35; this.g.add(t);
    const black = lacquer("#2a2624"), bodyShape = new Shape();
    bodyShape.moveTo(-1, 0); bodyShape.lineTo(1, 0); bodyShape.lineTo(0.95, 0.25); bodyShape.quadraticCurveTo(0.35, 0.45, 0.1, 1); bodyShape.lineTo(-0.7, 1); bodyShape.quadraticCurveTo(-0.95, 0.6, -1, 0);
    const kg = new ExtrudeGeometry(bodyShape, { depth: 1.5, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.12, bevelSegments: 4 }); kg.translate(0, 0, -0.75);
    part(kg, black, 0, 0.1, 0, t).rotation.y = -Math.PI / 2;
    const ws = new Group(); ws.position.set(0, 0.63, 0.62); ws.rotation.x = -0.78; t.add(ws);
    part(cylinder(0.56, 0.6, 0.09, 36), matte("#f0e6d0", 0.4), 0, 0, 0, ws).rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) { const w = i * 0.52 + 0.4; part(new CircleGeometry(0.075, 14), matte("#2a2624", 0.6), Math.cos(w) * 0.42, Math.sin(w) * 0.42, 0.055, ws).castShadow = false; }
    part(cylinder(0.2, 0.2, 0.06), black, 0, 0, 0.05, ws).rotation.x = Math.PI / 2;
    part(tube([V(-1.0, 1.16, -0.35), V(-0.75, 1.42, -0.35), V(0, 1.5, -0.35), V(0.75, 1.42, -0.35), V(1.0, 1.16, -0.35)], 0.15), black, 0, 0.02, 0, t);
    for (const x of [-1, 1]) part(cylinder(0.3, 0.26, 0.26), black, x, 1.12, -0.35, t);
    const k = new Group(); k.position.set(-6.5, 0, -4.3); k.rotation.y = 0.12; this.g.add(k);
    const tray = matte("#5a3b28", 0.55), sheet = matte("#f4ecdb", 0.9);
    part(box(2.3, 0.1, 3, 0.04), tray, 0, 0.05, 0, k);
    for (const x of [-1.12, 1.12]) part(box(0.1, 0.62, 3, 0.04), tray, x, 0.31, 0, k);
    part(box(2.3, 0.62, 0.1, 0.04), tray, 0, 0.31, -1.48, k);
    for (let i = 0; i < 6; i++) part(new BoxGeometry(1.95, 0.05, 2.7), sheet, 0, 0.13 + i * 0.06, 0.05, k).rotation.y = Math.sin(i * 7) * 0.035;
  }

  /** Plain office clock, shows the real time */
  buildClock() {
    const u = new Group(); u.position.set(-5.4, 5.6, WALL_Z + 0.3); u.scale.setScalar(1.9); this.g.add(u);
    part(cylinder(0.78, 0.78, 0.16, 48), matte("#2a2624", 0.5), 0, 0, 0, u).rotation.x = Math.PI / 2;
    part(cylinder(0.69, 0.69, 0.17, 48), matte("#f6efe0", 0.7), 0, 0, 0.01, u).rotation.x = Math.PI / 2;
    for (let i = 0; i < 12; i++) { const s = new Group(); s.rotation.z = -i * Math.PI / 6; u.add(s); part(new BoxGeometry(i % 3 ? 0.03 : 0.055, i % 3 ? 0.09 : 0.15, 0.02), matte("#2b1d16"), 0, 0.58, 0.1, s); }
    const clockHand = (l, b, f) => { const z = new Group(); z.position.z = 0.17; u.add(z); part(new BoxGeometry(b, l, 0.03), matte(f, 0.5), 0, l / 2 - 0.05, 0, z); return z; };
    this.clockHands = [clockHand(0.36, 0.07, "#2b1d16"), clockHand(0.52, 0.045, "#2b1d16"), clockHand(0.55, 0.02, COLORS.tomato)];
  }

  buildSteam() {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    const v = g.createRadialGradient(32, 32, 0, 32, 32, 32); v.addColorStop(0, "rgba(255,250,240,.55)"); v.addColorStop(1, "rgba(255,250,240,0)"); g.fillStyle = v; g.fillRect(0, 0, 64, 64);
    this.cloud = new CanvasTexture(c);
    this.steam = [];
    const vent = (x, y, z, n, size, rise) => { for (let i = 0; i < n; i++) { const s = new Sprite(new SpriteMaterial({ map: this.cloud, transparent: true, depthWrite: false, opacity: 0 })); this.g.add(s); this.steam.push({ s, x, y, z, i: i / n, size, rise }); } };
    vent(-5.6, 1.1, WALL_Z + 1.9, 8, 1.4, 3);
  }

  /** Puts the coffee machine to work */
  brew() { this.brewing = 0; }

  step(dt) {
    this.time += dt; const t = this.time;
    const d = new Date(), seconds = d.getSeconds() + d.getMilliseconds() / 1000, min = d.getMinutes() + seconds / 60;
    this.clockHands[0].rotation.z = -((d.getHours() % 12) + min / 60) * Math.PI / 6; this.clockHands[1].rotation.z = -min * Math.PI / 30; this.clockHands[2].rotation.z = -Math.floor(seconds) * Math.PI / 30;
    let power = 1;
    if (this.brewing !== undefined) {
      this.brewing += dt; const q = this.brewing / 1.3;
      if (q >= 1) this.brewing = undefined; else { power = 1 + 2.2 * Math.sin(Math.PI * q); this.levers.forEach((h, i) => { h.rotation.x = Math.sin(Math.PI * Math.min(1, Math.max(0, q * 1.2 - i * 0.15))) * 1.25; }); this.coffeeMachine.position.x = 0.6 + Math.sin(t * 70) * 0.02 * Math.sin(Math.PI * q); }
    }
    for (const w of this.steam) {
      const v = (w.i + t * 0.16) % 1, strength = w.size > 1 ? power : 1;
      w.s.position.set(w.x + Math.sin(v * 5 + w.i * 9 + t * 0.4) * 0.22 * w.size * v, w.y + v * w.rise * (0.7 + strength * 0.3), w.z);
      w.s.scale.setScalar(w.size * (0.35 + v * 1.1) * (0.7 + strength * 0.3)); w.s.material.opacity = Math.min(0.9, Math.sin(Math.PI * v) * 0.42 * strength);
    }
  }
}
