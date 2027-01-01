// Checks on many screens whether all bars of the standings and their labels are fully visible: pw tools/standings.cjs [image.png]
const { withBrowser } = require("./browser.cjs"), { makeState } = require("./game-state.cjs");
const G = { "iPad portrait": [820, 1106], "iPad landscape": [1180, 746], "iPad mini portrait": [744, 1026], "iPad Pro portrait": [1024, 1292], "iPhone portrait": [390, 664], "small portrait": [320, 568], "phone portrait": [412, 839], "phone landscape": [844, 390], "desktop": [1440, 900], "almost square": [900, 840] };
const P = { 3: [470, 420, -40], 6: [120, 260, -90, 300, 310, 40] };
let failed = 0;
withBrowser(async (openPage) => {
  const p = await openPage({ device: null, viewport: { width: 820, height: 1106 }, hasTouch: true });
  for (const [name, [width, height]] of Object.entries(G)) {
    await p.setViewportSize({ width, height });
    for (const n of [3, 6]) {
      const st = await makeState({ n, round: 2, until: (S) => S.phase === "scoring" }); st["chefetage-game"].S.players.forEach((s, i) => { s.score = P[n][i]; });
      await p.load(st); await p.untilReady(); await p.evaluate(() => window.advanceTime(3, null, false));
      const r = await p.evaluate(() => {
        const { b, view } = Chefetage, z = document.getElementById("standings").getBoundingClientRect(), isWide = z.left > 0 && z.top <= 0 && z.bottom >= innerHeight, right = isWide ? z.left : innerWidth, bottom = isWide ? innerHeight : z.top, bad = [];
        const inside = (x, y) => x >= 0 && x <= right && y >= 0 && y <= bottom, menu = document.getElementById("menu").getBoundingClientRect();
        let smallest = 1e9;
        b.bars.forEach((k, i) => {
          const o = k.g.position, h = k.h, halfWidth = k.g.children[0].geometry.parameters?.width / 2 || 0.45, corners = [];
          for (const x of [-halfWidth, halfWidth]) for (const y of [0, h]) for (const t of [-0.475, 0.475]) corners.push(b.toPixel(o.clone().set(o.x + x, y, o.z + t)));
          if (!corners.every(([x, y]) => inside(x, y))) bad.push(`bar ${i + 1}`);
          smallest = Math.min(smallest, Math.max(...corners.map((e) => e[0])) - Math.min(...corners.map((e) => e[0])));
          const s = view.barLabels[i].e.getBoundingClientRect(); if (!inside(s.left, s.top) || !inside(s.right, s.bottom)) bad.push(`label ${i + 1}`);
          if (s.right > menu.left && s.left < menu.right && s.bottom > menu.top && s.top < menu.bottom) bad.push(`label ${i + 1} touches the menu`);
        });
        return [bad, Math.round(smallest)];
      });
      if (r[0].length) failed++;
      console.log(`${name.padEnd(16)} ${n} players: ${r[0].join(", ") || "everything visible"} (bar ${r[1]} px wide)`);
      if (process.argv[2]) await p.shot("x", 0.1);
    }
  }
  if (failed) process.exitCode = 1;
}, process.argv[2]);
