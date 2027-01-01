// First file of the page: loads everything else and shows how far along it is. The elevator rides up to the executive floor.
const $ = (id) => document.getElementById(id);
const WEIGHTS = { image: 60, engine: 10, game: 5, stage: 15, cards: 10 }; // in percent, roughly by duration
const CARD_IMAGE = new URL("../assets/cards.webp", import.meta.url).href, FALLBACK_SIZE = 1.95e6; // in case the server does not name one
const progress = {};

function report(part, fraction = 1) {
  progress[part] = Math.max(progress[part] || 0, Math.min(1, fraction));
  const p = Math.round(Object.keys(WEIGHTS).reduce((a, k) => a + WEIGHTS[k] * (progress[k] || 0), 0));
  document.body.style.setProperty("--loaded", p / 100); $("percent").textContent = `${p} %`; $("progress").setAttribute("aria-valuenow", p);
}
/** Lets the browser paint the new state before the next heavy work blocks it */
const yieldToPaint = () => document.hidden ? null : new Promise((f) => requestAnimationFrame(() => { const k = new MessageChannel(); k.port1.onmessage = f; k.port2.postMessage(0); }));

/** Loads the large card image piece by piece so that the progress bar is honest */
async function loadImage() {
  const a = await fetch(CARD_IMAGE); if (!a.ok) throw new Error(`Card image: ${a.status}`);
  const total = +a.headers.get("content-length") || FALLBACK_SIZE, chunks = []; let loaded = 0;
  for (const l = a.body.getReader(); ;) { const { done, value } = await l.read(); if (done) break; chunks.push(value); loaded += value.length; report("image", loaded / total); }
  report("image"); return URL.createObjectURL(new Blob(chunks, { type: "image/webp" }));
}

$("reload").onclick = () => location.reload();
report("image", 0);
try {
  const [image, { boot }] = await Promise.all([loadImage(), import("./main.js"), import("./vendor/three.js").then(() => report("engine"))]);
  report("game"); await boot({ image, report, yieldToPaint });
} catch (e) { console.error(e); document.body.dataset.screen = "stranded"; }
