// Measures whether name labels cover cards (for every lifted hand card) and whether the opponents' fans cover played cards: pw tools/label-overlap.cjs <width> <height>
const { withBrowser } = require("./browser.cjs"), { makeState } = require("./game-state.cjs");
const myTurn = (l, v) => (S) => S.phase === "play" && S.turn === 0 && S.trick.length === v && S.players[0].hand.length === l;
const F = [[3,5,3,1],[4,8,8,2],[5,10,10,1],[6,10,10,5],[5,12,12,3],[4,15,15,2],[3,20,20,2],[3,20,20,0]];
const [w, h] = process.argv.slice(2).map(Number);
withBrowser(async (openPage) => {
  const p = await openPage({ device: null, viewport: { width: w, height: h }, hasTouch: true });
  for (const [n, round, l, v] of F) {
    await p.load(await makeState({ n, round, until: myTurn(l, v) })); await p.untilReady(); await p.evaluate(() => window.advanceTime(1.2, null, false));
    const r = await p.evaluate(async () => {
      const { b, view: a, cards, game } = Chefetage, found = new Set();
      const box = (id) => { const g = cards[id].g, e = g.position.clone(), q = [[-.5,.75],[.5,.75],[-.5,-.75],[.5,-.75]].map(([x, y]) => b.toPixel(e.clone().set(x, y, 0).multiplyScalar(g.scale.x).applyQuaternion(g.quaternion).add(g.position))); const X = q.map((c) => c[0]), Y = q.map((c) => c[1]); return { l: Math.min(...X), r: Math.max(...X), o: Math.min(...Y), u: Math.max(...Y) }; };
      const overlaps = (k, r, t = 2) => Math.min(k.r, r.right) - Math.max(k.l, r.left) > t && Math.min(k.u, r.bottom) - Math.max(k.o, r.top) > t;
      const labels = [...document.querySelectorAll(".seat, #trump-image:not([hidden]), #trump, #round, #menu")].map((e) => [e.textContent || e.id, e.getBoundingClientRect()]);
      for (const h of a.hand) {
        a.selected = h.id; await window.advanceTime(0.5, null, false); const k = box(h.id);
        for (const [t, s] of labels) if (overlaps(k, s)) found.add(`hand/${t}`);
      }
      a.selected = null;
      // the opponents' fans against all positions in the trick, including the still empty ones
      const S0 = game.S, probeCard = cards[a.hand[0].id], fans = S0.players.flatMap((s, i) => i === game.viewer ? [] : s.hand.slice(0, 6).map((id) => [s.name, box(id)]));
      S0.players.forEach((s, i) => { probeCard.snapTo({ ...a.trickTarget(i), w: 0 }); const k = box(a.hand[0].id); for (const [t, f] of fans) if (overlaps(k, { left: f.l, right: f.r, top: f.o, bottom: f.u }, 0)) found.add(`fan ${t}/trick card ${s.name}`); });
      // own card in the trick
      const S = game.S, z = a.trickTarget(game.viewer), k0 = cards[a.hand[0].id], id = a.hand[0].id; a.hand = []; k0.snapTo({ ...z, w: 0 }); b.scene.updateMatrixWorld();
      for (const [t, s] of labels) { if (overlaps(box(id), s, 4)) found.add(`own trick card/${t}`); for (const x of S.trick) if (overlaps(box(x.card), s, 4)) found.add(`trick card/${t}`); }
      labels.forEach(([t, s], i) => labels.slice(i + 1).forEach(([u, q]) => { if (overlaps({ l: s.left, r: s.right, o: s.top, u: s.bottom }, q)) found.add(`${t}/${u}`); }));
      return [...found];
    });
    console.log(`${w}x${h} n=${n} hand=${l}:`, r.join(" · ") || "clear");
  }
});
