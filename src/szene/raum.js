// Das Büro: Tisch, Wände, Möbel, Lampen. Maßstab: eine Karte ist 1 breit, die Tischplatte liegt bei y = 0.
import { BoxGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, RoundedBoxGeometry, Shape, Sprite, SpriteMaterial, TubeGeometry, Vector2, Vector3 } from "../fremd/three.js";
import { chrom, lack, paneel, skyline, stoff, teak, teppich, TON } from "./stoffe.js";

export const TISCH = { b: 17, t: 17.6 };
const BODEN = -7, WAND = -15;

const V = (x, y, z) => new Vector3(x, y, z);
function teil(geo, mat, x = 0, y = 0, z = 0, eltern) {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  if (eltern) eltern.add(m);
  return m;
}
const kasten = (b, h, t, r = 0.1) => new RoundedBoxGeometry(b, h, t, 3, Math.min(r, b / 2.01, h / 2.01, t / 2.01));
const walze = (r1, r2, h, n = 28) => new CylinderGeometry(r1, r2, h, n);
const dreh = (punkte, n = 40) => new LatheGeometry(punkte.map(([x, y]) => new Vector2(x, y)), n);
const rohr = (punkte, r, n = 40, zu = false) => new TubeGeometry(new CatmullRomCurve3(punkte, zu), n, r, 8, zu);
const rundeForm = (b, h, r) => {
  const s = new Shape(), x = b / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
};

export class Raum {
  constructor() {
    this.g = new Group();
    this.zeit = 0;
    this.dampfKraft = 1;
    this.baueHuelle(); this.baueTisch(); this.baueSchraenke(); this.baueSessel(); this.baueSchreibzeug(); this.baueUhr(); this.baueDampf();
  }

  baueHuelle() {
    const { g } = this;
    const boden = teil(new PlaneGeometry(60, 44), stoff("#ffffff", 0.98, { map: teppich(16, 12) }), 0, BODEN, 0, g);
    boden.rotation.x = -Math.PI / 2; boden.castShadow = false;
    this.wand = stoff("#d9a441", 0.95, { map: paneel(5, 2) });
    const w = teil(new PlaneGeometry(60, 24), this.wand, 0, BODEN + 12, WAND, g); w.castShadow = false;
    // Holzsockel über die ganze Wand
    teil(new BoxGeometry(60, 4.6, 0.25), stoff("#ffffff", 0.55, { map: teak({ x: 3, y: 0.7, saat: 5 }) }), 0, BODEN + 2.3, WAND + 0.1, g);
    teil(new BoxGeometry(60, 0.16, 0.4), chrom("#cfc8ba", 0.35), 0, BODEN + 4.65, WAND + 0.15, g);
    // Breites Bürofenster mit Jalousie
    const f = new Group(); f.position.set(5.4, 3.4, WAND + 0.1); g.add(f);
    this.himmel = new MeshBasicMaterial({ map: skyline(), color: new Color(0.85, 0.85, 0.85) });
    f.add(new Mesh(new PlaneGeometry(13, 7), this.himmel));
    const rahmen = stoff("#d9d4c8", 0.45);
    for (const [b, h, x, y] of [[13.6, 0.3, 0, 3.55], [13.6, 0.3, 0, -3.55], [0.3, 7.3, -6.65, 0], [0.3, 7.3, 6.65, 0], [0.22, 7, -2.2, 0], [0.22, 7, 2.2, 0]]) teil(kasten(b, h, 0.35, 0.05), rahmen, x, y, 0.12, f);
    const lamelle = new BoxGeometry(13, 0.05, 0.3), alu = stoff("#ece6d8", 0.5);
    for (let i = 0; i < 13; i++) teil(lamelle, alu, 0, 3.3 - i * 0.3, 0.45, f).rotation.x = 0.5;
    teil(kasten(13.2, 0.3, 0.45, 0.06), alu, 0, 3.55, 0.45, f);
    for (const x of [-4.4, 0, 4.4]) teil(new BoxGeometry(0.05, 3.7, 0.02), alu, x, 1.6, 0.6, f);
  }

  baueTisch() {
    const { g } = this;
    const platte = (b, t, r, h, mat, y) => {
      const geo = new ExtrudeGeometry(rundeForm(b, t, r), { depth: h, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 12 });
      const uv = geo.attributes.uv, po = geo.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, po.getX(i) / 17 + 0.5, po.getY(i) / 12 + 0.5);
      const m = teil(geo, mat, 0, y, 0, g); m.rotation.x = -Math.PI / 2; return m;
    };
    // Chefschreibtisch: große, ruhige Nussbaumplatte auf zwei Schubladenblöcken
    const holz = lack("#c9b3a2", { map: teak({ saat: 31, hell: -9 }), roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4 });
    platte(TISCH.b, TISCH.t, 0.35, 0.36, holz, -0.47).position.z = 0.1;
    for (const x of [-6, 6]) {
      teil(kasten(4, 6.1, 15, 0.08), holz, x, -3.7, 0.4, g);
      for (let i = 0; i < 3; i++) { teil(kasten(3.6, 1.75, 0.1, 0.05), holz, x, -1.75 - i * 1.95, 7.95, g); teil(kasten(1.1, 0.12, 0.16, 0.05), chrom("#cfc8ba", 0.3), x, -1.4 - i * 1.95, 8.08, g); }
    }
    // Schreibunterlage aus Leder mit Naht
    this.leder = stoff("#205a60", 0.85);
    platte(8.3, 8, 0.3, 0.02, this.leder, -0.1).position.z = -1.1;
    const s = rundeForm(8, 7.7, 0.22).getPoints(10).map((p) => V(p.x, 0, p.y - 1.1));
    const naht = teil(rohr(s, 0.014, 260, true), stoff("#cbb48a", 0.8), 0, 0.005, 0, g); naht.castShadow = false;
  }

  /** Aktenschränke aus Blech, obendrauf die Kaffeemaschine */
  baueSchraenke() {
    const s = new Group(); s.position.set(-6.2, BODEN, WAND + 1.8); this.g.add(s);
    const blech = lack("#6f7a70", { clearcoat: 0.2, roughness: 0.55 }), front = lack("#7d897e", { clearcoat: 0.2, roughness: 0.5 }), griff = chrom("#d6d0c2", 0.3), schild = stoff("#f3ead6", 0.8);
    for (let i = 0; i < 4; i++) {
      const x = -3.45 + i * 2.3; teil(kasten(2.24, 4.4, 2.6, 0.05), blech, x, 2.22, 0, s);
      for (let k = 0; k < 3; k++) { const y = 0.82 + k * 1.42; teil(kasten(2.02, 1.3, 0.08, 0.04), front, x, y, 1.33, s); teil(kasten(0.72, 0.1, 0.14, 0.04), griff, x, y - 0.08, 1.42, s); teil(kasten(0.62, 0.26, 0.03, 0.01), schild, x, y + 0.3, 1.385, s); }
    }
    this.baueKaffee(s);
  }

  /** Die heilige Hebelmaschine */
  baueKaffee(s) {
    const k = new Group(); k.position.set(0.6, 4.45, 0.1); k.scale.setScalar(1.12); s.add(k);
    this.kaffee = k;
    const c = chrom("#efeae0", 0.16), rot = lack("#c93a24"), holz = stoff("#4a2312", 0.4), dunkel = stoff("#241a16", 0.5);
    teil(kasten(3.5, 0.35, 1.9, 0.12), dunkel, 0, 0.18, 0, k);
    teil(kasten(3.3, 0.16, 1.1, 0.05), c, 0, 0.42, 0.42, k);
    teil(kasten(3.5, 1.25, 1.0, 0.22), rot, 0, 1.2, -0.42, k);
    teil(kasten(3.7, 0.85, 1.75, 0.3), c, 0, 2.05, 0, k);
    teil(kasten(2.2, 0.42, 0.06, 0.1), rot, 0, 2.05, 0.88, k);
    for (const x of [-1.5, 1.5]) for (const z of [-0.6, 0.6]) teil(walze(0.04, 0.04, 0.4), c, x, 2.62, z, k);
    for (const z of [-0.6, 0.6]) teil(walze(0.04, 0.04, 3.1), c, 0, 2.8, z, k).rotation.z = Math.PI / 2;
    this.hebel = [-0.85, 0.85].map((x) => {
      teil(walze(0.27, 0.27, 0.95), c, x, 2.35, 0.75, k); teil(walze(0.3, 0.24, 0.3), c, x, 1.62, 0.75, k);
      const h = new Group(); h.position.set(x, 2.8, 0.75); k.add(h);
      teil(walze(0.05, 0.05, 1.3), c, 0, 0.62, 0, h); teil(new CapsuleGeometry(0.11, 0.5, 6, 14), holz, 0, 1.45, 0, h);
      const g = teil(walze(0.07, 0.09, 0.75), holz, x, 1.5, 1.25, k); g.rotation.x = Math.PI / 2 - 0.12;
      teil(dreh([[0, 0], [0.13, 0], [0.24, 0.12], [0.26, 0.32], [0.23, 0.32], [0.2, 0.14], [0, 0.08]]), lack("#f6ecd8"), x, 0.5, 0.75, k);
      return h;
    });
    teil(new CircleGeometry(0.17, 24), stoff("#f8f0dc", 0.4), 0, 1.35, 0.1, k);
  }

  /** Chefsessel gegenüber: schwarzes Leder, Chromfuß */
  baueSessel() {
    const s = new Group(); s.position.set(0, -2.4, -11.2); this.g.add(s);
    const leder = lack("#26211f", { clearcoat: 0.25, roughness: 0.55 }), c = chrom();
    for (let i = 0; i < 4; i++) teil(kasten(3.1, 0.95, 0.62, 0.28), leder, 0, 0.5 + i * 0.86, -0.75 - i * 0.07, s);
    teil(kasten(3.1, 0.7, 2.8, 0.3), leder, 0, -0.2, 0.75, s);
    for (const x of [-1.75, 1.75]) { teil(kasten(0.42, 0.3, 2.2, 0.14), leder, x, 0.95, 0.6, s); teil(kasten(0.12, 1.2, 0.3, 0.05), c, x, 0.35, 0.6, s); }
    teil(walze(0.14, 0.14, 3), c, 0, -2, 0.6, s);
    for (let i = 0; i < 5; i++) { const a = new Group(); a.position.set(0, -4.1, 0.6); a.rotation.y = i * Math.PI * 0.4; s.add(a); teil(kasten(1.7, 0.16, 0.24, 0.06), c, 0.85, 0, 0, a); }
  }

  /** Nur zwei Dinge auf dem Tisch, beide am hinteren Rand: Telefon und Ablagekorb */
  baueSchreibzeug() {
    const t = new Group(); t.position.set(6.4, 0, -4.4); t.rotation.y = -0.35; this.g.add(t);
    const schwarz = lack("#2a2624"), koerper = new Shape();
    koerper.moveTo(-1, 0); koerper.lineTo(1, 0); koerper.lineTo(0.95, 0.25); koerper.quadraticCurveTo(0.35, 0.45, 0.1, 1); koerper.lineTo(-0.7, 1); koerper.quadraticCurveTo(-0.95, 0.6, -1, 0);
    const kg = new ExtrudeGeometry(koerper, { depth: 1.5, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.12, bevelSegments: 4 }); kg.translate(0, 0, -0.75);
    teil(kg, schwarz, 0, 0.1, 0, t).rotation.y = -Math.PI / 2;
    const ws = new Group(); ws.position.set(0, 0.63, 0.62); ws.rotation.x = -0.78; t.add(ws);
    teil(walze(0.56, 0.6, 0.09, 36), stoff("#f0e6d0", 0.4), 0, 0, 0, ws).rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) { const w = i * 0.52 + 0.4; teil(new CircleGeometry(0.075, 14), stoff("#2a2624", 0.6), Math.cos(w) * 0.42, Math.sin(w) * 0.42, 0.055, ws).castShadow = false; }
    teil(walze(0.2, 0.2, 0.06), schwarz, 0, 0, 0.05, ws).rotation.x = Math.PI / 2;
    teil(rohr([V(-1.0, 1.16, -0.35), V(-0.75, 1.42, -0.35), V(0, 1.5, -0.35), V(0.75, 1.42, -0.35), V(1.0, 1.16, -0.35)], 0.15), schwarz, 0, 0.02, 0, t);
    for (const x of [-1, 1]) teil(walze(0.3, 0.26, 0.26), schwarz, x, 1.12, -0.35, t);
    const k = new Group(); k.position.set(-6.5, 0, -4.3); k.rotation.y = 0.12; this.g.add(k);
    const korb = stoff("#5a3b28", 0.55), blatt = stoff("#f4ecdb", 0.9);
    teil(kasten(2.3, 0.1, 3, 0.04), korb, 0, 0.05, 0, k);
    for (const x of [-1.12, 1.12]) teil(kasten(0.1, 0.62, 3, 0.04), korb, x, 0.31, 0, k);
    teil(kasten(2.3, 0.62, 0.1, 0.04), korb, 0, 0.31, -1.48, k);
    for (let i = 0; i < 6; i++) teil(new BoxGeometry(1.95, 0.05, 2.7), blatt, 0, 0.13 + i * 0.06, 0.05, k).rotation.y = Math.sin(i * 7) * 0.035;
  }

  /** Schlichte Bürouhr, zeigt die echte Zeit */
  baueUhr() {
    const u = new Group(); u.position.set(-5.4, 5.6, WAND + 0.3); u.scale.setScalar(1.9); this.g.add(u);
    teil(walze(0.78, 0.78, 0.16, 48), stoff("#2a2624", 0.5), 0, 0, 0, u).rotation.x = Math.PI / 2;
    teil(walze(0.69, 0.69, 0.17, 48), stoff("#f6efe0", 0.7), 0, 0, 0.01, u).rotation.x = Math.PI / 2;
    for (let i = 0; i < 12; i++) { const s = new Group(); s.rotation.z = -i * Math.PI / 6; u.add(s); teil(new BoxGeometry(i % 3 ? 0.03 : 0.055, i % 3 ? 0.09 : 0.15, 0.02), stoff("#2b1d16"), 0, 0.58, 0.1, s); }
    const zeiger = (l, b, f) => { const z = new Group(); z.position.z = 0.17; u.add(z); teil(new BoxGeometry(b, l, 0.03), stoff(f, 0.5), 0, l / 2 - 0.05, 0, z); return z; };
    this.zeiger = [zeiger(0.36, 0.07, "#2b1d16"), zeiger(0.52, 0.045, "#2b1d16"), zeiger(0.55, 0.02, TON.tomate)];
  }

  baueDampf() {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    const v = g.createRadialGradient(32, 32, 0, 32, 32, 32); v.addColorStop(0, "rgba(255,250,240,.55)"); v.addColorStop(1, "rgba(255,250,240,0)"); g.fillStyle = v; g.fillRect(0, 0, 64, 64);
    this.wolke = new CanvasTexture(c);
    this.dampf = [];
    const quelle = (x, y, z, n, gross, weg) => { for (let i = 0; i < n; i++) { const s = new Sprite(new SpriteMaterial({ map: this.wolke, transparent: true, depthWrite: false, opacity: 0 })); this.g.add(s); this.dampf.push({ s, x, y, z, i: i / n, gross, weg }); } };
    quelle(-5.6, 1.1, WAND + 1.9, 8, 1.4, 3);
  }

  /** Lässt die Kaffeemaschine arbeiten */
  bruehe() { this.brueht = 0; }

  schritt(dt) {
    this.zeit += dt; const t = this.zeit;
    const d = new Date(), sek = d.getSeconds() + d.getMilliseconds() / 1000, min = d.getMinutes() + sek / 60;
    this.zeiger[0].rotation.z = -((d.getHours() % 12) + min / 60) * Math.PI / 6; this.zeiger[1].rotation.z = -min * Math.PI / 30; this.zeiger[2].rotation.z = -Math.floor(sek) * Math.PI / 30;
    let kraft = 1;
    if (this.brueht !== undefined) {
      this.brueht += dt; const q = this.brueht / 1.3;
      if (q >= 1) this.brueht = undefined; else { kraft = 1 + 2.2 * Math.sin(Math.PI * q); this.hebel.forEach((h, i) => { h.rotation.x = Math.sin(Math.PI * Math.min(1, Math.max(0, q * 1.2 - i * 0.15))) * 1.25; }); this.kaffee.position.x = 0.6 + Math.sin(t * 70) * 0.02 * Math.sin(Math.PI * q); }
    }
    for (const w of this.dampf) {
      const v = (w.i + t * 0.16) % 1, stark = w.gross > 1 ? kraft : 1;
      w.s.position.set(w.x + Math.sin(v * 5 + w.i * 9 + t * 0.4) * 0.22 * w.gross * v, w.y + v * w.weg * (0.7 + stark * 0.3), w.z);
      w.s.scale.setScalar(w.gross * (0.35 + v * 1.1) * (0.7 + stark * 0.3)); w.s.material.opacity = Math.min(0.9, Math.sin(Math.PI * v) * 0.42 * stark);
    }
  }
}
