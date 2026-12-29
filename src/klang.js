// Kleine, im Browser erzeugte Klänge. Kein Ton vor dem ersten Tippen, das verlangen die Browser.
let ctx = null, aus = null, stumm = false;
export const istStumm = () => stumm;
export function setzeStumm(s) { stumm = s; }
export function wecke() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); const k = ctx.createDynamicsCompressor(), g = ctx.createGain(); g.gain.value = 0.5; k.connect(g).connect(ctx.destination); aus = k;
    }
    if (ctx.state === "suspended") ctx.resume();
  } catch { /* Ton ist Zugabe */ }
}
function ton(f, { d = 0.3, v = 0.1, ab = 0, art = "sine", bis = f } = {}) {
  const t = ctx.currentTime + ab, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = art; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(bis, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(aus); o.start(t); o.stop(t + d + 0.02);
}
function rauschen(f, { d = 0.1, v = 0.3, ab = 0, bis = f, q = 0.8, huelle = 2, anlauf = 0 } = {}) {
  const t = ctx.currentTime + ab, n = Math.ceil(ctx.sampleRate * d), b = ctx.createBuffer(1, n, ctx.sampleRate), x = b.getChannelData(0);
  for (let i = 0; i < n; i++) { const u = i / n; x[i] = (Math.random() * 2 - 1) * Math.pow(1 - u, huelle) * (anlauf ? Math.min(1, u / anlauf) : 1); }
  const s = ctx.createBufferSource(), fi = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; fi.type = "bandpass"; fi.Q.value = q; fi.frequency.setValueAtTime(f, t); fi.frequency.exponentialRampToValueAtTime(bis, t + d); g.gain.value = v;
  s.connect(fi).connect(g).connect(aus); s.start(t);
}
// Vibraphon wie in alten Werbefilmen
const vibra = (f, ab = 0, v = 0.07) => { ton(f, { d: 0.9, v, ab }); ton(f * 4, { d: 0.25, v: v * 0.3, ab }); };
const KLAENGE = {
  geben: () => { for (let i = 0; i < 9; i++) rauschen(2100 + Math.random() * 900, { d: 0.06, v: 0.13, ab: i * 0.055, huelle: 3 }); },
  legen: () => { rauschen(1500 + Math.random() * 400, { d: 0.05, v: 0.42, huelle: 4 }); ton(150 + Math.random() * 25, { d: 0.08, v: 0.13, bis: 85 }); },
  heben: () => rauschen(3000, { d: 0.03, v: 0.1, huelle: 3 }),
  taste: () => { rauschen(2600, { d: 0.02, v: 0.3, huelle: 3 }); ton(420, { d: 0.03, v: 0.05, art: "square" }); },
  dran: () => { vibra(659, 0, 0.05); vibra(988, 0.09, 0.04); },
  fehler: () => { ton(196, { d: 0.14, v: 0.07, art: "triangle" }); ton(165, { d: 0.2, v: 0.07, ab: 0.09, art: "triangle" }); },
  trumpf: () => [523, 659, 784].forEach((f, i) => vibra(f, i * 0.07, 0.055)),
  kaffee: () => { rauschen(5200, { d: 0.9, v: 0.2, bis: 2600, huelle: 1.2, anlauf: 0.2, q: 0.5 }); [523, 784, 1047, 1319].forEach((f, i) => vibra(f, 0.12 + i * 0.06, 0.06)); },
  chef: () => { ton(980, { d: 0.75, v: 0.05, bis: 240 }); ton(196, { d: 0.16, v: 0.08, ab: 0.78, art: "triangle", bis: 150 }); },
  stich: () => { ton(1568, { d: 0.35, v: 0.05 }); ton(2093, { d: 0.5, v: 0.045, ab: 0.06 }); rauschen(4000, { d: 0.05, v: 0.12, ab: 0.02 }); },
  bilanz: () => { for (let i = 0; i < 7; i++) rauschen(2400, { d: 0.025, v: 0.2, ab: i * 0.07, huelle: 3 }); vibra(1319, 0.55, 0.08); vibra(1760, 0.6, 0.05); },
  sieg: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => vibra(f, i * 0.1, 0.075)),
};
export function spiele(name) { if (!stumm && ctx && ctx.state === "running") KLAENGE[name](); }
