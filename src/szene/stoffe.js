// Gemalte Oberflächen und Materialien des Raums. Alles entsteht im Browser, keine Bilddateien.
import { CanvasTexture, Color, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from "../fremd/three.js";

export const TON = { petrol: "#1f6f78", tomate: "#d8432b", pflaume: "#8a4a78", olive: "#7a8b3a", senf: "#e0a526", creme: "#f5e9d0", nacht: "#2b1d16", teak: "#a8622f" };
export const ABTEILUNGSTON = [TON.petrol, TON.tomate, TON.pflaume, TON.olive];

function zufall(saat) { let s = saat; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
function malerei(b, h, fn, { x = 1, y = 1, farbe = true } = {}) {
  const c = document.createElement("canvas"); c.width = b; c.height = h;
  fn(c.getContext("2d"), b, h);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(x, y); t.anisotropy = 8;
  if (farbe) t.colorSpace = SRGBColorSpace;
  return t;
}

/** Teak: warme, langgezogene Maserung. Fasern laufen entlang x. */
export function teak({ x = 1, y = 1, saat = 7, bretter = 1, hell = 0 } = {}) {
  return malerei(1024, 512, (g, B, H) => {
    const z = zufall(saat), hb = H / bretter;
    for (let b = 0; b < bretter; b++) {
      const o = b * hb, w = (z() - 0.5) * 7 + hell;
      g.save(); g.beginPath(); g.rect(0, o, B, hb); g.clip();
      g.fillStyle = `hsl(${23 + z() * 4} 47% ${35 + w}%)`; g.fillRect(0, o, B, hb);
      const p1 = z() * 6, p2 = z() * 6;
      for (let i = 0; i < 150 / Math.sqrt(bretter); i++) {
        const y0 = o + z() * hb, dunkel = z() < 0.66;
        g.strokeStyle = dunkel ? `rgba(70,28,10,${0.05 + z() * 0.2})` : `rgba(240,170,100,${0.03 + z() * 0.12})`;
        g.lineWidth = 0.6 + z() * z() * 6;
        g.beginPath();
        for (let k = 0; k <= 32; k++) { // volle Wellen, damit sich das Muster nahtlos wiederholt
          const u = (k / 32) * Math.PI * 2, yy = y0 + Math.sin(u + p1) * 9 + Math.sin(u * 2 + p2 + y0 * 0.008) * 6 + Math.sin(u * 5 + y0 * 0.05) * 1.6;
          k ? g.lineTo((k / 32) * B, yy) : g.moveTo(0, yy);
        }
        g.stroke();
      }
      g.restore();
      if (bretter > 1) { g.fillStyle = "rgba(25,9,3,.75)"; g.fillRect(0, o, B, 3); g.fillStyle = "rgba(255,190,120,.16)"; g.fillRect(0, o + 3, B, 2); }
    }
  }, { x, y });
}

/** Bürofliesen: ruhiges Grau-Grün mit feinen Fugen */
export const teppich = (x, y) => malerei(512, 512, (g, B) => {
  const z = zufall(11), T = B / 2;
  for (let r = 0; r < 2; r++) for (let s = 0; s < 2; s++) { g.fillStyle = (r + s) % 2 ? "#4d524b" : "#474c46"; g.fillRect(s * T, r * T, T, T); }
  for (let i = 0; i < 26000; i++) { g.fillStyle = z() < 0.5 ? "rgba(0,0,0,.08)" : "rgba(255,245,220,.05)"; g.fillRect(z() * B, z() * B, 2, 2); }
}, { x, y });

/** Wandpaneele, fast weiß, damit die Wand jede Abteilungsfarbe annehmen kann */
export const paneel = (x, y) => malerei(512, 512, (g, B) => {
  g.fillStyle = "#ececec"; g.fillRect(0, 0, B, B);
  g.fillStyle = "#c9c9c9"; g.fillRect(0, 0, 5, B); g.fillRect(0, 0, B, 5); g.fillStyle = "#fafafa"; g.fillRect(5, 5, 4, B); g.fillRect(5, 5, B, 4);
}, { x, y });

/** Blick aus dem Fenster in der blauen Stunde */
export const skyline = () => malerei(1024, 640, (g, B, H) => {
  const v = g.createLinearGradient(0, 0, 0, H); v.addColorStop(0, "#1d3f5c"); v.addColorStop(0.55, "#c9705a"); v.addColorStop(0.8, "#f0b566");
  g.fillStyle = v; g.fillRect(0, 0, B, H);
  g.fillStyle = "#f8d890"; g.beginPath(); g.arc(B * 0.68, H * 0.6, 58, 0, 7); g.fill();
  const z = zufall(23);
  for (const [ton, hoch, licht] of [["#8a4f57", 0.5, 0], ["#4a3448", 0.38, 0.22], ["#2a2233", 0.24, 0.4]]) for (let x = -20; x < B;) {
    const b = 44 + z() * 70, h = H * (hoch * (0.55 + z() * 0.7));
    g.fillStyle = ton; g.fillRect(x, H - h, b, h);
    if (z() < 0.3) g.fillRect(x + b / 2 - 2, H - h - 34, 4, 34);
    for (let yy = H - h + 12; yy < H - 8; yy += 16) for (let xx = x + 8; xx < x + b - 10; xx += 13) if (z() < licht) { g.fillStyle = z() < 0.75 ? "#ffd27a" : "#fff0c4"; g.fillRect(xx, yy, 6, 8); }
    x += b + z() * 6;
  }
});

export const stoff = (farbe, rau = 0.6, mehr = {}) => new MeshStandardMaterial({ color: new Color(farbe), roughness: rau, ...mehr });
export const lack = (farbe, mehr = {}) => new MeshPhysicalMaterial({ color: new Color(farbe), roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.18, ...mehr });
export const chrom = (farbe = "#e8e4dc", rau = 0.18) => new MeshStandardMaterial({ color: new Color(farbe), roughness: rau, metalness: 1 });
