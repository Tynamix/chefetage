// Erste Datei der Seite: lädt alles Weitere und zeigt dabei, wie weit es ist. Der Aufzug fährt in die Chefetage.
const $ = (id) => document.getElementById(id);
const ANTEIL = { bild: 60, motor: 10, spiel: 5, buehne: 15, karten: 10 }; // in Prozent, etwa nach Dauer
const KARTENBILD = new URL("../assets/karten.webp", import.meta.url).href, GROESSE = 1.95e6; // falls der Server keine nennt
const stand = {};

function melde(teil, anteil = 1) {
  stand[teil] = Math.max(stand[teil] || 0, Math.min(1, anteil));
  const p = Math.round(Object.keys(ANTEIL).reduce((a, k) => a + ANTEIL[k] * (stand[k] || 0), 0));
  document.body.style.setProperty("--geladen", p / 100); $("prozent").textContent = `${p} %`; $("balken").setAttribute("aria-valuenow", p);
}
/** Lässt den Browser den neuen Stand zeichnen, bevor die nächste schwere Arbeit ihn aufhält */
const atme = () => document.hidden ? null : new Promise((f) => requestAnimationFrame(() => { const k = new MessageChannel(); k.port1.onmessage = f; k.port2.postMessage(0); }));

/** Lädt das große Kartenbild Stück für Stück, damit der Balken echt ist */
async function ladeBild() {
  const a = await fetch(KARTENBILD); if (!a.ok) throw new Error(`Kartenbild: ${a.status}`);
  const gesamt = +a.headers.get("content-length") || GROESSE, teile = []; let da = 0;
  for (const l = a.body.getReader(); ;) { const { done, value } = await l.read(); if (done) break; teile.push(value); da += value.length; melde("bild", da / gesamt); }
  melde("bild"); return URL.createObjectURL(new Blob(teile, { type: "image/webp" }));
}

$("neuladen").onclick = () => location.reload();
melde("bild", 0);
try {
  const [bild, { los }] = await Promise.all([ladeBild(), import("./main.js"), import("./fremd/three.js").then(() => melde("motor"))]);
  melde("spiel"); await los({ bild, melde, atme });
} catch (e) { console.error(e); document.body.dataset.schirm = "gestrandet"; }
