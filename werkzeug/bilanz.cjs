// Prüft auf vielen Bildschirmen, ob alle Säulen der Bilanz mit Schild ganz zu sehen sind: pw werkzeug/bilanz.cjs [bild.png]
const { mitBrowser } = require("./browser.cjs"), { stand } = require("./stand.cjs");
const G = { "iPad hoch": [820, 1106], "iPad quer": [1180, 746], "iPad mini hoch": [744, 1026], "iPad Pro hoch": [1024, 1292], "iPhone hoch": [390, 664], "klein hoch": [320, 568], "Handy hoch": [412, 839], "Handy quer": [844, 390], "Rechner": [1440, 900], "fast quadratisch": [900, 840] };
const P = { 3: [470, 420, -40], 6: [120, 260, -90, 300, 310, 40] };
let schlecht = 0;
mitBrowser(async (seite) => {
  const p = await seite({ geraet: null, viewport: { width: 820, height: 1106 }, hasTouch: true });
  for (const [name, [width, height]] of Object.entries(G)) {
    await p.setViewportSize({ width, height });
    for (const n of [3, 6]) {
      const st = await stand({ n, runde: 2, bis: (S) => S.phase === "abrechnung" }); st["chefetage-spiel"].S.spieler.forEach((s, i) => { s.punkte = P[n][i]; });
      await p.lade(st); await p.bisBereit(); await p.evaluate(() => window.vor(3, null, false));
      const r = await p.evaluate(() => {
        const { b, ansicht } = Chefetage, z = document.getElementById("bilanz").getBoundingClientRect(), quer = z.left > 0 && z.top <= 0 && z.bottom >= innerHeight, rechts = quer ? z.left : innerWidth, unten = quer ? innerHeight : z.top, mies = [];
        const drin = (x, y) => x >= 0 && x <= rechts && y >= 0 && y <= unten, menue = document.getElementById("menue").getBoundingClientRect();
        let kleinster = 1e9;
        b.balken.forEach((k, i) => {
          const o = k.g.position, h = k.h, br = k.g.children[0].geometry.parameters?.width / 2 || 0.45, ecken = [];
          for (const x of [-br, br]) for (const y of [0, h]) for (const t of [-0.475, 0.475]) ecken.push(b.zuPixel(o.clone().set(o.x + x, y, o.z + t)));
          if (!ecken.every(([x, y]) => drin(x, y))) mies.push(`Säule ${i + 1}`);
          kleinster = Math.min(kleinster, Math.max(...ecken.map((e) => e[0])) - Math.min(...ecken.map((e) => e[0])));
          const s = ansicht.marken[i].e.getBoundingClientRect(); if (!drin(s.left, s.top) || !drin(s.right, s.bottom)) mies.push(`Schild ${i + 1}`);
          if (s.right > menue.left && s.left < menue.right && s.bottom > menue.top && s.top < menue.bottom) mies.push(`Schild ${i + 1} am Menü`);
        });
        return [mies, Math.round(kleinster)];
      });
      if (r[0].length) schlecht++;
      console.log(`${name.padEnd(16)} ${n} Spieler: ${r[0].join(", ") || "alles zu sehen"} (Säule ${r[1]} px breit)`);
      if (process.argv[2]) await p.bild("x", 0.1);
    }
  }
  if (schlecht) process.exitCode = 1;
}, process.argv[2]);
