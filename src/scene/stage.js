// Renderer, camera, light, cards and effects. Knows no game rules.
import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, NeutralToneMapping, PCFShadowMap, PMREMGenerator, PerspectiveCamera, PointLight, Quaternion, Raycaster, RoundedBoxGeometry, RoomEnvironment, Scene, SpotLight, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderer } from "../vendor/three.js";
import { flatOnTable, Card, loadCardImage, paper } from "./card.js";
import { Office } from "./office.js";
import { SUIT_COLORS, chrome, lacquer, COLORS } from "./materials.js";

const V = (x, y, z) => new Vector3(x, y, z);
const BAR_HEIGHT = 3.15; // tallest bar of the standings
/** Camera looks: eye, target. `viewWidth` is what has to fit into the image at the target point at least. */
export const LOOKS = {
  start: { eye: V(0, 5.6, 15), target: V(-0.6, -2.6, -8), viewWidth: 13.2 },
  table: { eye: V(0, 20, 4), target: V(0, 0, -0.6), viewWidth: 9 },
  tableWide: { eye: V(0, 27, 5.6), target: V(0, 0, -0.1), viewWidth: 9 },
  // `frameBars` sets width and position in the image for these
  standings: { eye: V(0, 9.6, 11.6), target: V(0, BAR_HEIGHT / 2, -0.6), viewWidth: 8 },
  standingsWide: { eye: V(0, 5.2, 13), target: V(0, BAR_HEIGHT / 2, -0.6), viewWidth: 15.5 },
};
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const r = this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    r.toneMapping = NeutralToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap;
    this.scene = new Scene(); this.scene.background = new Color("#2a1710");
    const pm = new PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.32; pm.dispose();
    this.camera = new PerspectiveCamera(36, 1, 0.5, 90);
    this.office = new Office(); this.scene.add(this.office.g);
    this.buildLights();
    this.cards = []; this.sparks = []; this.tempo = 1; this.coins = []; this.bars = []; this.time = 0; this.quality = 1; this.offset = new Vector2(); this.offsetTarget = new Vector2();
    this.wallColor = this.office.wall.color.clone(); this.wallTarget = this.wallColor.clone();
    this.look = { eye: LOOKS.start.eye.clone(), target: LOOKS.start.target.clone(), viewWidth: LOOKS.start.viewWidth };
    this.buildSparkImage();
    document.addEventListener("visibilitychange", () => { this.lastFrame = 0; });
  }

  buildLights() {
    const s = this.scene;
    s.add(new HemisphereLight("#ffe9cc", "#5a2c1c", 0.95));
    const sun = new DirectionalLight("#ffd9a8", 1.55); sun.position.set(-7, 15, 9); sun.target.position.set(0, -1, -4);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035;
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 14, bottom: -13, near: 1, far: 45 });
    s.add(sun, sun.target);
    const lamp = this.lamp = new SpotLight("#ffcf94", 170, 34, 0.98, 0.75, 1.7); lamp.position.set(0, 7.6, -5.2); lamp.target.position.set(0, 0, -1); s.add(lamp, lamp.target);
    const wall = this.wallLight = new PointLight("#ffb566", 60, 22, 1.7); wall.position.set(-4.8, 4.5, -9.5); s.add(wall);
    this.glow = new PointLight("#ffc23d", 0, 14, 1.4); this.glow.position.set(0, 2.4, -0.7); s.add(this.glow);
  }

  async load(address) { this.paper = paper(await loadCardImage(this.renderer, address)); }
  card(id) { const k = new Card(id, this.paper); this.cards.push(k); this.scene.add(k.g); return k; }

  resize() {
    const b = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.quality);
    this.renderer.setSize(b, h, false);
    this.camera.aspect = b / h; this.updateCamera();
  }
  /** Narrow screens: further away so that the required width fits */
  updateCamera() {
    const k = this.camera, { eye, target, viewWidth } = this.look, toEye = eye.clone().sub(target), l = toEye.length();
    const tan = viewWidth / (2 * l * k.aspect), angle = 2 * Math.atan(tan) * 180 / Math.PI;
    k.fov = Math.min(52, Math.max(30, angle));
    const required = viewWidth / (2 * Math.tan(k.fov * Math.PI / 360) * k.aspect);
    k.position.copy(target).addScaledVector(toEye.normalize(), Math.max(l * 0.82, required));
    if (!this.reducedMotion) { k.position.x += Math.sin(this.time * 0.23) * 0.16; k.position.y += Math.sin(this.time * 0.31) * 0.08; }
    if (this.offset.x || this.offset.y) k.setViewOffset(innerWidth, innerHeight, this.offset.x, this.offset.y, innerWidth, innerHeight); else if (k.view) k.clearViewOffset();
    k.lookAt(target); k.updateProjectionMatrix(); k.updateMatrixWorld();
  }
  /** Bars of the standings entirely inside the free rectangle (pixels): zoom out far enough for them to fit and shift the image there */
  frameBars(name, { left, top, right, bottom }, duration) {
    const { eye, target } = LOOKS[name], toEye = eye.clone().sub(target).normalize(), b = right - left, h = bottom - top;
    const barsWidth = Math.max(3, this.bars.length) * this.barGap, barsHeight = BAR_HEIGHT * Math.hypot(toEye.x, toEye.z) + 0.95 * toEye.y; // how tall they appear from this angle
    LOOKS[name].viewWidth = 1.14 * innerWidth * Math.max(barsWidth / b, barsHeight / h); // some air: whatever is closer to the camera looks bigger
    this.moveCamera(name, duration);
    this.offsetTarget.set((innerWidth - left - right) / 2, (innerHeight - top - bottom) / 2);
  }
  setLook(name) { const z = LOOKS[name]; Object.assign(this.look, { eye: z.eye.clone(), target: z.target.clone(), viewWidth: z.viewWidth }); }
  moveCamera(name, duration = 1.5) {
    const z = LOOKS[name];
    this.view = name;
    if (!duration || this.reducedMotion) { this.setLook(name); this.cameraMove = null; return; }
    this.cameraMove = { from: { eye: this.look.eye.clone(), target: this.look.target.clone(), viewWidth: this.look.viewWidth }, z, t: 0, duration };
  }

  /** Point in front of the camera: x and y in half image widths and heights, `depth` as distance. Plus the size per image width. */
  inFrontOfCamera(x, y, depth) {
    const k = this.camera, h = Math.tan(k.fov * Math.PI / 360) * depth, b = h * k.aspect;
    return { p: V(x * b, y * h, -depth).applyMatrix4(k.matrixWorld), q: k.quaternion.clone(), viewWidth: 2 * b, viewHeight: 2 * h };
  }
  toPixel(p) { const v = p.clone().project(this.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }
  /** Point on the table top below a pixel */
  toTable(px, py) {
    const s = new Raycaster(); s.setFromCamera(new Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), this.camera);
    const { origin: o, direction: d } = s.ray; return o.clone().addScaledVector(d, -o.y / d.y);
  }
  pick(px, py, list = this.cards) {
    const s = new Raycaster(); s.setFromCamera(new Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), this.camera);
    const t = s.intersectObjects(list.filter((k) => k.g.visible).map((k) => k.mesh), false);
    return t.length ? t[0].object.userData.card : null;
  }

  /** The office takes on the color of the trump suit. null: base color */
  setMood(f) { this.wallTarget.set(f === null ? "#d9a441" : f === "gold" ? "#e0a526" : SUIT_COLORS[f]).lerp(new Color("#8f8779"), 0.25); }

  buildSparkImage() {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    g.translate(32, 32); g.fillStyle = "#fff"; g.beginPath(); // four-pointed star like on old posters
    for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4, r = i % 2 ? 6 : 31; g.lineTo(Math.cos(w) * r, Math.sin(w) * r); } g.fill();
    this.star = new CanvasTexture(c);
  }
  spray(p, colors, n = 26, power = 5) {
    if (this.reducedMotion) return;
    for (let i = 0; i < n; i++) {
      const m = new SpriteMaterial({ map: this.star, color: new Color(colors[i % colors.length]), transparent: true, depthWrite: false, rotation: Math.random() * 3 });
      const s = new Sprite(m), w = Math.random() * 7, v = power * (0.4 + Math.random() * 0.8);
      s.position.copy(p); this.scene.add(s);
      this.sparks.push({ s, v: V(Math.cos(w) * v, power * (0.7 + Math.random()), Math.sin(w) * v), t: 0, l: 0.8 + Math.random() * 0.7, g: 0.2 + Math.random() * 0.35, d: (Math.random() - 0.5) * 6 });
    }
  }
  /** Gold chip for a won trick, stacks up at the seat */
  addCoin(x, z, num, instant) {
    this.coinShape ||= new CylinderGeometry(0.27, 0.27, 0.085, 28); this.coinMaterial ||= chrome("#e8b23c", 0.28);
    const m = new Mesh(this.coinShape, this.coinMaterial), tower = Math.floor(num / 5);
    m.castShadow = m.receiveShadow = true;
    const target = V(x + tower * 0.6 + ((num * 7) % 3 - 1) * 0.02, 0.05 + (num % 5) * 0.09, z);
    m.position.copy(target); this.scene.add(m); this.coins.push(m);
    if (!instant && !this.reducedMotion) { m.position.y += 3; m.userData.falling = { target, v: 0 }; }
  }
  clearCoins() { this.coins.forEach((m) => this.scene.remove(m)); this.coins = []; }
  /** Bars of the standings: [{ fraction 0..1, leading }] */
  showBars(values) {
    this.clearBars();
    const n = values.length, gap = this.barGap = Math.min(1.45, 7 / n);
    return values.map((w, i) => {
      const g = new Group(), h = 0.25 + w.fraction * (BAR_HEIGHT - 0.25), x = (i - (n - 1) / 2) * gap;
      const s = new Mesh(new RoundedBoxGeometry(gap * 0.66, 1, 0.95, 3, 0.07), w.leading ? lacquer(COLORS.mustard) : lacquer(w.negative ? "#7d3a2a" : COLORS.cream));
      s.position.y = 0.5; s.castShadow = s.receiveShadow = true; g.add(s); g.position.set(x, 0, -0.6); g.scale.y = 0.001; this.scene.add(g);
      this.bars.push({ g, h, t: this.reducedMotion ? 9 : -i * 0.09 });
      return V(x, h, -0.6);
    });
  }
  clearBars() { this.bars.forEach((b) => { this.scene.remove(b.g); b.g.children[0].geometry.dispose(); b.g.children[0].material.dispose(); }); this.bars = []; }
  /** Pile of the cards that were not dealt */
  drawPile(x, z, count) {
    if (!this.block) { this.block = new Mesh(new BoxGeometry(0.97, 1, 1.46), lacquer("#efe2c6", { clearcoat: 0, roughness: 0.9 })); this.block.castShadow = this.block.receiveShadow = true; this.scene.add(this.block); this.lid = new Card(0, this.paper); this.scene.add(this.lid.g); }
    const h = Math.max(0.001, count * 0.008); this.block.visible = count > 0; this.block.scale.set(0.95, h, 0.95); this.block.position.set(x, h / 2, z);
    this.lid.g.visible = count > 0; this.lid.snapTo({ p: V(x, h + 0.01, z), q: flatOnTable(0, true), s: 0.97, w: 0 });
    return h;
  }
  flare(color = "#ffc23d", strength = 90, duration = 1.8) { this.glow.color.set(color); this.flash = { t: 0, strength, duration }; }

  step(dt) {
    this.time += dt;
    if (this.cameraMove) {
      const f = this.cameraMove; f.t += dt / f.duration; const u = ease(Math.min(1, f.t));
      this.look.eye.lerpVectors(f.from.eye, f.z.eye, u); this.look.target.lerpVectors(f.from.target, f.z.target, u); this.look.viewWidth = f.from.viewWidth + (f.z.viewWidth - f.from.viewWidth) * u;
      if (f.t >= 1) this.cameraMove = null;
    }
    this.offset.lerp(this.offsetTarget, this.reducedMotion ? 1 : 1 - Math.exp(-dt * 7)); if (this.offset.distanceTo(this.offsetTarget) < 0.5) this.offset.copy(this.offsetTarget);
    this.updateCamera();
    this.office.step(dt);
    this.office.wall.color.lerp(this.wallTarget, 1 - Math.exp(-dt * 6));
    this.office.leather.color.lerp(this.tinted ? this.wallTarget.clone().multiplyScalar(0.36).lerp(new Color("#23211e"), 0.3) : new Color("#1d4347"), 1 - Math.exp(-dt * 6));
    if (this.flash) { const b = this.flash; b.t += dt / b.duration; this.glow.intensity = b.t >= 1 ? 0 : b.strength * Math.sin(Math.PI * Math.pow(b.t, 0.45)); if (b.t >= 1) this.flash = null; }
    for (const k of this.cards) if (k.g.visible) k.step(dt * this.tempo);
    for (const m of this.coins) if (m.userData.falling) { const f = m.userData.falling; f.v += 34 * dt; m.position.y -= f.v * dt; if (m.position.y <= f.target.y) { m.position.y = f.target.y; if (f.v > 3) f.v *= -0.28; else { m.position.copy(f.target); m.userData.falling = null; } } }
    for (const b of this.bars) if (b.t < 1.5) { b.t += dt / 0.6; const u = Math.max(0, Math.min(1, b.t)); b.g.scale.y = Math.max(0.001, b.h * (1 - Math.pow(1 - u, 3) * Math.cos(u * 5))); }
    this.sparks = this.sparks.filter((f) => {
      f.t += dt; f.v.y -= 11 * dt; f.s.position.addScaledVector(f.v, dt); f.s.material.rotation += f.d * dt;
      const u = f.t / f.l; f.s.scale.setScalar(f.g * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.2)));
      if (u < 1) return true; this.scene.remove(f.s); f.s.material.dispose(); return false;
    });
    if (this.onFrame) this.onFrame(dt);
  }
  startLoop() {
    let slowFrames = 0;
    this.renderer.setAnimationLoop((now) => {
      const raw = this.lastFrame ? (now - this.lastFrame) / 1000 : 0.016; this.lastFrame = now;
      this.step(Math.min(raw, 0.05)); this.renderer.render(this.scene, this.camera);
      // Too slow? Then lower the resolution step by step.
      slowFrames = raw > 0.026 && raw < 0.5 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
      if (slowFrames > 45 && this.quality > 0.6) { this.quality -= 0.15; slowFrames = 0; this.resize(); }
    });
  }
}
export { Quaternion, V };
