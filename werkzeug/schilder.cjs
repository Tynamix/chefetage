// Misst, ob Namensschilder Karten verdecken (für jede angehobene Handkarte) und ob die Fächer der Gegner gespielte Karten verdecken: pw werkzeug/schilder.cjs <breite> <höhe>
const { mitBrowser } = require("./browser.cjs"), { stand } = require("./stand.cjs");
const ich = (l, v) => (S) => S.phase === "spielen" && S.dran === 0 && S.stich.length === v && S.spieler[0].hand.length === l;
const F = [[3,5,3,1],[4,8,8,2],[5,10,10,1],[6,10,10,5],[5,12,12,3],[4,15,15,2],[3,20,20,2],[3,20,20,0]];
const [w, h] = process.argv.slice(2).map(Number);
mitBrowser(async (seite) => {
  const p = await seite({ geraet: null, viewport: { width: w, height: h }, hasTouch: true });
  for (const [n, runde, l, v] of F) {
    await p.lade(await stand({ n, runde, bis: ich(l, v) })); await p.bisBereit(); await p.evaluate(() => window.vor(1.2, null, false));
    const r = await p.evaluate(async () => {
      const { b, ansicht: a, karten, partie } = Chefetage, aus = new Set();
      const kasten = (id) => { const g = karten[id].g, e = g.position.clone(), q = [[-.5,.75],[.5,.75],[-.5,-.75],[.5,-.75]].map(([x, y]) => b.zuPixel(e.clone().set(x, y, 0).multiplyScalar(g.scale.x).applyQuaternion(g.quaternion).add(g.position))); const X = q.map((c) => c[0]), Y = q.map((c) => c[1]); return { l: Math.min(...X), r: Math.max(...X), o: Math.min(...Y), u: Math.max(...Y) }; };
      const ueber = (k, r, t = 2) => Math.min(k.r, r.right) - Math.max(k.l, r.left) > t && Math.min(k.u, r.bottom) - Math.max(k.o, r.top) > t;
      const schilder = [...document.querySelectorAll(".platz, #trumpfbild:not([hidden]), #trumpf, #runde, #menue")].map((e) => [e.textContent || e.id, e.getBoundingClientRect()]);
      for (const h of a.hand) {
        a.gewaehlt = h.id; await window.vor(0.5, null, false); const k = kasten(h.id);
        for (const [t, s] of schilder) if (ueber(k, s)) aus.add(`Hand/${t}`);
      }
      a.gewaehlt = null;
      // Fächer der Gegner gegen alle Plätze im Stich, auch die noch leeren
      const S0 = partie.S, probe = karten[a.hand[0].id], faecher = S0.spieler.flatMap((s, i) => i === partie.blick ? [] : s.hand.slice(0, 6).map((id) => [s.name, kasten(id)]));
      S0.spieler.forEach((s, i) => { probe.setze({ ...a.stichziel(i), w: 0 }); const k = kasten(a.hand[0].id); for (const [t, f] of faecher) if (ueber(k, { left: f.l, right: f.r, top: f.o, bottom: f.u }, 0)) aus.add(`Fächer ${t}/Stichkarte ${s.name}`); });
      // eigene Karte im Stich
      const S = partie.S, z = a.stichziel(partie.blick), k0 = karten[a.hand[0].id], id = a.hand[0].id; a.hand = []; k0.setze({ ...z, w: 0 }); b.szene.updateMatrixWorld();
      for (const [t, s] of schilder) { if (ueber(kasten(id), s, 4)) aus.add(`eigene Stichkarte/${t}`); for (const x of S.stich) if (ueber(kasten(x.karte), s, 4)) aus.add(`Stichkarte/${t}`); }
      schilder.forEach(([t, s], i) => schilder.slice(i + 1).forEach(([u, q]) => { if (ueber({ l: s.left, r: s.right, o: s.top, u: s.bottom }, q)) aus.add(`${t}/${u}`); }));
      return [...aus];
    });
    console.log(`${w}x${h} n=${n} Hand=${l}:`, r.join(" · ") || "frei");
  }
});
