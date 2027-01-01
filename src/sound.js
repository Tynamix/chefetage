// Small sounds generated in the browser. No sound before the first tap, browsers insist on that.
let ctx = null, output = null, muted = false;
export const isMuted = () => muted;
export function setMuted(s) { muted = s; }
export function wake() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); const k = ctx.createDynamicsCompressor(), g = ctx.createGain(); g.gain.value = 0.5; k.connect(g).connect(ctx.destination); output = k;
    }
    if (ctx.state === "suspended") ctx.resume();
  } catch { /* sound is a bonus */ }
}
function tone(f, { d = 0.3, v = 0.1, delay = 0, kind = "sine", to = f } = {}) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = kind; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(output); o.start(t); o.stop(t + d + 0.02);
}
function noise(f, { d = 0.1, v = 0.3, delay = 0, to = f, q = 0.8, decay = 2, attack = 0 } = {}) {
  const t = ctx.currentTime + delay, n = Math.ceil(ctx.sampleRate * d), b = ctx.createBuffer(1, n, ctx.sampleRate), x = b.getChannelData(0);
  for (let i = 0; i < n; i++) { const u = i / n; x[i] = (Math.random() * 2 - 1) * Math.pow(1 - u, decay) * (attack ? Math.min(1, u / attack) : 1); }
  const s = ctx.createBufferSource(), fi = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; fi.type = "bandpass"; fi.Q.value = q; fi.frequency.setValueAtTime(f, t); fi.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.value = v;
  s.connect(fi).connect(g).connect(output); s.start(t);
}
// vibraphone like in old commercials
const vibraphone = (f, delay = 0, v = 0.07) => { tone(f, { d: 0.9, v, delay }); tone(f * 4, { d: 0.25, v: v * 0.3, delay }); };
const SOUNDS = {
  deal: () => { for (let i = 0; i < 9; i++) noise(2100 + Math.random() * 900, { d: 0.06, v: 0.13, delay: i * 0.055, decay: 3 }); },
  place: () => { noise(1500 + Math.random() * 400, { d: 0.05, v: 0.42, decay: 4 }); tone(150 + Math.random() * 25, { d: 0.08, v: 0.13, to: 85 }); },
  lift: () => noise(3000, { d: 0.03, v: 0.1, decay: 3 }),
  click: () => { noise(2600, { d: 0.02, v: 0.3, decay: 3 }); tone(420, { d: 0.03, v: 0.05, kind: "square" }); },
  turn: () => { vibraphone(659, 0, 0.05); vibraphone(988, 0.09, 0.04); },
  error: () => { tone(196, { d: 0.14, v: 0.07, kind: "triangle" }); tone(165, { d: 0.2, v: 0.07, delay: 0.09, kind: "triangle" }); },
  trump: () => [523, 659, 784].forEach((f, i) => vibraphone(f, i * 0.07, 0.055)),
  coffee: () => { noise(5200, { d: 0.9, v: 0.2, to: 2600, decay: 1.2, attack: 0.2, q: 0.5 }); [523, 784, 1047, 1319].forEach((f, i) => vibraphone(f, 0.12 + i * 0.06, 0.06)); },
  boss: () => { tone(980, { d: 0.75, v: 0.05, to: 240 }); tone(196, { d: 0.16, v: 0.08, delay: 0.78, kind: "triangle", to: 150 }); },
  trick: () => { tone(1568, { d: 0.35, v: 0.05 }); tone(2093, { d: 0.5, v: 0.045, delay: 0.06 }); noise(4000, { d: 0.05, v: 0.12, delay: 0.02 }); },
  standings: () => { for (let i = 0; i < 7; i++) noise(2400, { d: 0.025, v: 0.2, delay: i * 0.07, decay: 3 }); vibraphone(1319, 0.55, 0.08); vibraphone(1760, 0.6, 0.05); },
  victory: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => vibraphone(f, i * 0.1, 0.075)),
};
export function play(name) { if (!muted && ctx && ctx.state === "running") SOUNDS[name](); }
