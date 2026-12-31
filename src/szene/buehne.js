// Renderer, Kamera, Licht, Karten und Effekte. Kennt keine Spielregeln.
import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, NeutralToneMapping, PCFShadowMap, PMREMGenerator, PerspectiveCamera, PointLight, Quaternion, Raycaster, RoundedBoxGeometry, RoomEnvironment, Scene, SpotLight, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderer } from "../fremd/three.js";
import { flach, Karte, ladeKartenbild, papier } from "./karten.js";
import { Raum } from "./raum.js";
import { ABTEILUNGSTON, chrom, lack, TON } from "./stoffe.js";

const V = (x, y, z) => new Vector3(x, y, z);
const SAEULE = 3.15; // höchste Säule der Bilanz
/** Blickrichtungen: Ort, Ziel. `breite` ist, was am Zielpunkt mindestens ins Bild passen muss. */
export const BLICK = {
  start: { ort: V(0, 5.6, 15), ziel: V(-0.6, -2.6, -8), breite: 13.2 },
  tisch: { ort: V(0, 20, 4), ziel: V(0, 0, -0.6), breite: 9 },
  tischquer: { ort: V(0, 27, 5.6), ziel: V(0, 0, -0.1), breite: 9 },
  // Breite und Lage im Bild kommen hier von `rahme`
  bilanz: { ort: V(0, 9.6, 11.6), ziel: V(0, SAEULE / 2, -0.6), breite: 8 },
  bilanzquer: { ort: V(0, 5.2, 13), ziel: V(0, SAEULE / 2, -0.6), breite: 15.5 },
};
const sanft = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export class Buehne {
  constructor(leinwand) {
    this.leinwand = leinwand;
    this.ruhig = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const r = this.renderer = new WebGLRenderer({ canvas: leinwand, antialias: true, powerPreference: "high-performance" });
    r.toneMapping = NeutralToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap;
    this.szene = new Scene(); this.szene.background = new Color("#2a1710");
    const pm = new PMREMGenerator(r); this.szene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.szene.environmentIntensity = 0.32; pm.dispose();
    this.kamera = new PerspectiveCamera(36, 1, 0.5, 90);
    this.raum = new Raum(); this.szene.add(this.raum.g);
    this.baueLicht();
    this.karten = []; this.funken = []; this.tempo = 1; this.muenzen = []; this.balken = []; this.zeit = 0; this.guete = 1; this.versatz = new Vector2(); this.versatzZiel = new Vector2();
    this.wandton = this.raum.wand.color.clone(); this.wandziel = this.wandton.clone();
    this.blick = { ort: BLICK.start.ort.clone(), ziel: BLICK.start.ziel.clone(), breite: BLICK.start.breite };
    this.baueFunkenbild();
    document.addEventListener("visibilitychange", () => { this.vorher = 0; });
  }

  baueLicht() {
    const s = this.szene;
    s.add(new HemisphereLight("#ffe9cc", "#5a2c1c", 0.95));
    const sonne = new DirectionalLight("#ffd9a8", 1.55); sonne.position.set(-7, 15, 9); sonne.target.position.set(0, -1, -4);
    sonne.castShadow = true; sonne.shadow.mapSize.set(2048, 2048); sonne.shadow.radius = 5; sonne.shadow.bias = -0.0006; sonne.shadow.normalBias = 0.035;
    Object.assign(sonne.shadow.camera, { left: -15, right: 15, top: 14, bottom: -13, near: 1, far: 45 });
    s.add(sonne, sonne.target);
    const lampe = this.lampe = new SpotLight("#ffcf94", 170, 34, 0.98, 0.75, 1.7); lampe.position.set(0, 7.6, -5.2); lampe.target.position.set(0, 0, -1); s.add(lampe, lampe.target);
    const wand = this.wandlicht = new PointLight("#ffb566", 60, 22, 1.7); wand.position.set(-4.8, 4.5, -9.5); s.add(wand);
    this.glanz = new PointLight("#ffc23d", 0, 14, 1.4); this.glanz.position.set(0, 2.4, -0.7); s.add(this.glanz);
  }

  async lade(adresse) { this.papier = papier(await ladeKartenbild(this.renderer, adresse)); }
  karte(id) { const k = new Karte(id, this.papier); this.karten.push(k); this.szene.add(k.g); return k; }

  passeAn() {
    const b = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.guete);
    this.renderer.setSize(b, h, false);
    this.kamera.aspect = b / h; this.stelleKamera();
  }
  /** Schmale Bildschirme: weiter weg, damit die geforderte Breite hineinpasst */
  stelleKamera() {
    const k = this.kamera, { ort, ziel, breite } = this.blick, weg = ort.clone().sub(ziel), l = weg.length();
    const tan = breite / (2 * l * k.aspect), offen = 2 * Math.atan(tan) * 180 / Math.PI;
    k.fov = Math.min(52, Math.max(30, offen));
    const noetig = breite / (2 * Math.tan(k.fov * Math.PI / 360) * k.aspect);
    k.position.copy(ziel).addScaledVector(weg.normalize(), Math.max(l * 0.82, noetig));
    if (!this.ruhig) { k.position.x += Math.sin(this.zeit * 0.23) * 0.16; k.position.y += Math.sin(this.zeit * 0.31) * 0.08; }
    if (this.versatz.x || this.versatz.y) k.setViewOffset(innerWidth, innerHeight, this.versatz.x, this.versatz.y, innerWidth, innerHeight); else if (k.view) k.clearViewOffset();
    k.lookAt(ziel); k.updateProjectionMatrix(); k.updateMatrixWorld();
  }
  /** Säulen der Bilanz ganz ins freie Rechteck (Bildpunkte): Blick so weit, dass sie hineinpassen, und das Bild dorthin verschoben */
  rahme(name, { links, oben, rechts, unten }, dauer) {
    const { ort, ziel } = BLICK[name], weg = ort.clone().sub(ziel).normalize(), b = rechts - links, h = unten - oben;
    const breit = Math.max(3, this.balken.length) * this.balkenabstand, hoch = SAEULE * Math.hypot(weg.x, weg.z) + 0.95 * weg.y; // so hoch wirken sie aus diesem Winkel
    BLICK[name].breite = 1.14 * innerWidth * Math.max(breit / b, hoch / h); // etwas Luft: Was näher an der Kamera steht, wirkt größer
    this.fahre(name, dauer);
    this.versatzZiel.set((innerWidth - links - rechts) / 2, (innerHeight - oben - unten) / 2);
  }
  setzeBlick(name) { const z = BLICK[name]; Object.assign(this.blick, { ort: z.ort.clone(), ziel: z.ziel.clone(), breite: z.breite }); }
  fahre(name, dauer = 1.5) {
    const z = BLICK[name];
    this.ansicht = name;
    if (!dauer || this.ruhig) { this.setzeBlick(name); this.fahrt = null; return; }
    this.fahrt = { von: { ort: this.blick.ort.clone(), ziel: this.blick.ziel.clone(), breite: this.blick.breite }, z, t: 0, dauer };
  }

  /** Punkt vor der Kamera: x und y in halben Bildbreiten bzw. -höhen, `tief` als Abstand. Dazu die Größe je Bildbreite. */
  vorKamera(x, y, tief) {
    const k = this.kamera, h = Math.tan(k.fov * Math.PI / 360) * tief, b = h * k.aspect;
    return { p: V(x * b, y * h, -tief).applyMatrix4(k.matrixWorld), q: k.quaternion.clone(), breite: 2 * b, hoehe: 2 * h };
  }
  zuPixel(p) { const v = p.clone().project(this.kamera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }
  /** Punkt auf der Tischplatte unter einem Bildpunkt */
  zuTisch(px, py) {
    const s = new Raycaster(); s.setFromCamera(new Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), this.kamera);
    const { origin: o, direction: d } = s.ray; return o.clone().addScaledVector(d, -o.y / d.y);
  }
  finde(px, py, liste = this.karten) {
    const s = new Raycaster(); s.setFromCamera(new Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), this.kamera);
    const t = s.intersectObjects(liste.filter((k) => k.g.visible).map((k) => k.netz), false);
    return t.length ? t[0].object.userData.karte : null;
  }

  /** Das Büro nimmt die Farbe der Trumpf-Abteilung an. null: Grundfarbe */
  stimmung(f) { this.wandziel.set(f === null ? "#d9a441" : f === "gold" ? "#e0a526" : ABTEILUNGSTON[f]).lerp(new Color("#8f8779"), 0.25); }

  baueFunkenbild() {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    g.translate(32, 32); g.fillStyle = "#fff"; g.beginPath(); // vierzackiger Stern wie auf alten Plakaten
    for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4, r = i % 2 ? 6 : 31; g.lineTo(Math.cos(w) * r, Math.sin(w) * r); } g.fill();
    this.stern = new CanvasTexture(c);
  }
  spruehe(p, farben, n = 26, kraft = 5) {
    if (this.ruhig) return;
    for (let i = 0; i < n; i++) {
      const m = new SpriteMaterial({ map: this.stern, color: new Color(farben[i % farben.length]), transparent: true, depthWrite: false, rotation: Math.random() * 3 });
      const s = new Sprite(m), w = Math.random() * 7, v = kraft * (0.4 + Math.random() * 0.8);
      s.position.copy(p); this.szene.add(s);
      this.funken.push({ s, v: V(Math.cos(w) * v, kraft * (0.7 + Math.random()), Math.sin(w) * v), t: 0, l: 0.8 + Math.random() * 0.7, g: 0.2 + Math.random() * 0.35, d: (Math.random() - 0.5) * 6 });
    }
  }
  /** Goldchip für einen gewonnenen Stich, stapelt sich am Platz */
  muenze(x, z, nr, sofort) {
    this.muenzform ||= new CylinderGeometry(0.27, 0.27, 0.085, 28); this.muenzstoff ||= chrom("#e8b23c", 0.28);
    const m = new Mesh(this.muenzform, this.muenzstoff), turm = Math.floor(nr / 5);
    m.castShadow = m.receiveShadow = true;
    const ziel = V(x + turm * 0.6 + ((nr * 7) % 3 - 1) * 0.02, 0.05 + (nr % 5) * 0.09, z);
    m.position.copy(ziel); this.szene.add(m); this.muenzen.push(m);
    if (!sofort && !this.ruhig) { m.position.y += 3; m.userData.faellt = { ziel, v: 0 }; }
  }
  raeumeMuenzen() { this.muenzen.forEach((m) => this.szene.remove(m)); this.muenzen = []; }
  /** Säulen der Bilanz: [{ anteil 0..1, spitze }] */
  zeigeBalken(werte) {
    this.raeumeBalken();
    const n = werte.length, abstand = this.balkenabstand = Math.min(1.45, 7 / n);
    return werte.map((w, i) => {
      const g = new Group(), h = 0.25 + w.anteil * (SAEULE - 0.25), x = (i - (n - 1) / 2) * abstand;
      const s = new Mesh(new RoundedBoxGeometry(abstand * 0.66, 1, 0.95, 3, 0.07), w.spitze ? lack(TON.senf) : lack(w.minus ? "#7d3a2a" : TON.creme));
      s.position.y = 0.5; s.castShadow = s.receiveShadow = true; g.add(s); g.position.set(x, 0, -0.6); g.scale.y = 0.001; this.szene.add(g);
      this.balken.push({ g, h, t: this.ruhig ? 9 : -i * 0.09 });
      return V(x, h, -0.6);
    });
  }
  raeumeBalken() { this.balken.forEach((b) => { this.szene.remove(b.g); b.g.children[0].geometry.dispose(); b.g.children[0].material.dispose(); }); this.balken = []; }
  /** Kartenstapel mit den nicht verteilten Karten */
  stapel(x, z, anzahl) {
    if (!this.klotz) { this.klotz = new Mesh(new BoxGeometry(0.97, 1, 1.46), lack("#efe2c6", { clearcoat: 0, roughness: 0.9 })); this.klotz.castShadow = this.klotz.receiveShadow = true; this.szene.add(this.klotz); this.deckel = new Karte(0, this.papier); this.szene.add(this.deckel.g); }
    const h = Math.max(0.001, anzahl * 0.008); this.klotz.visible = anzahl > 0; this.klotz.scale.set(0.95, h, 0.95); this.klotz.position.set(x, h / 2, z);
    this.deckel.g.visible = anzahl > 0; this.deckel.setze({ p: V(x, h + 0.01, z), q: flach(0, true), s: 0.97, w: 0 });
    return h;
  }
  leuchte(farbe = "#ffc23d", staerke = 90, dauer = 1.8) { this.glanz.color.set(farbe); this.blitz = { t: 0, staerke, dauer }; }

  schritt(dt) {
    this.zeit += dt;
    if (this.fahrt) {
      const f = this.fahrt; f.t += dt / f.dauer; const u = sanft(Math.min(1, f.t));
      this.blick.ort.lerpVectors(f.von.ort, f.z.ort, u); this.blick.ziel.lerpVectors(f.von.ziel, f.z.ziel, u); this.blick.breite = f.von.breite + (f.z.breite - f.von.breite) * u;
      if (f.t >= 1) this.fahrt = null;
    }
    this.versatz.lerp(this.versatzZiel, this.ruhig ? 1 : 1 - Math.exp(-dt * 7)); if (this.versatz.distanceTo(this.versatzZiel) < 0.5) this.versatz.copy(this.versatzZiel);
    this.stelleKamera();
    this.raum.schritt(dt);
    this.raum.wand.color.lerp(this.wandziel, 1 - Math.exp(-dt * 6));
    this.raum.leder.color.lerp(this.farbig ? this.wandziel.clone().multiplyScalar(0.36).lerp(new Color("#23211e"), 0.3) : new Color("#1d4347"), 1 - Math.exp(-dt * 6));
    if (this.blitz) { const b = this.blitz; b.t += dt / b.dauer; this.glanz.intensity = b.t >= 1 ? 0 : b.staerke * Math.sin(Math.PI * Math.pow(b.t, 0.45)); if (b.t >= 1) this.blitz = null; }
    for (const k of this.karten) if (k.g.visible) k.schritt(dt * this.tempo);
    for (const m of this.muenzen) if (m.userData.faellt) { const f = m.userData.faellt; f.v += 34 * dt; m.position.y -= f.v * dt; if (m.position.y <= f.ziel.y) { m.position.y = f.ziel.y; if (f.v > 3) f.v *= -0.28; else { m.position.copy(f.ziel); m.userData.faellt = null; } } }
    for (const b of this.balken) if (b.t < 1.5) { b.t += dt / 0.6; const u = Math.max(0, Math.min(1, b.t)); b.g.scale.y = Math.max(0.001, b.h * (1 - Math.pow(1 - u, 3) * Math.cos(u * 5))); }
    this.funken = this.funken.filter((f) => {
      f.t += dt; f.v.y -= 11 * dt; f.s.position.addScaledVector(f.v, dt); f.s.material.rotation += f.d * dt;
      const u = f.t / f.l; f.s.scale.setScalar(f.g * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.2)));
      if (u < 1) return true; this.szene.remove(f.s); f.s.material.dispose(); return false;
    });
    if (this.proBild) this.proBild(dt);
  }
  starte() {
    let langsam = 0;
    this.renderer.setAnimationLoop((jetzt) => {
      const roh = this.vorher ? (jetzt - this.vorher) / 1000 : 0.016; this.vorher = jetzt;
      this.schritt(Math.min(roh, 0.05)); this.renderer.render(this.szene, this.kamera);
      // Zu langsam? Dann die Auflösung schrittweise senken.
      langsam = roh > 0.026 && roh < 0.5 ? langsam + 1 : Math.max(0, langsam - 0.5);
      if (langsam > 45 && this.guete > 0.6) { this.guete -= 0.15; langsam = 0; this.passeAn(); }
    });
  }
}
export { Quaternion, V };
