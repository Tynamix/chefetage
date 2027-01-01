// Plays a whole game in the browser with real finger taps: pw tools/playthrough.cjs [players] [humans] [length: short|medium|full]
const { withBrowser } = require("./browser.cjs");
const [n = 4, humans = 1, gameLength = "short"] = process.argv.slice(2), names = ["Kim", "Robin", "Alex", "Sascha", "Toni", "Luca"];
withBrowser(async (openPage) => {
  const p = await openPage({ hasTouch: true, storage: { "chefetage-settings": { start: { players: names.slice(0, n).map((name, i) => ({ type: i < humans ? "human" : "computer", name })), level: "easy", hookRule: true } } } });
  const untilReady = (s = 60) => p.evaluate((s) => window.advanceTime(s, window.ready, false), s);
  await p.advanceTime(0.3); await p.waitForTimeout(500); await p.evaluate((l) => { Chefetage.start.gameLength = l; }, gameLength); await p.tap("#start .primary");
  // After every frame: does a card of another hand show its face to the camera?
  await p.evaluate(() => {
    const { b, cards } = Chefetage, step = b.step.bind(b); let visibleFor = null; window.leaked = new Set();
    b.step = (dt) => {
      step(dt); const { game } = Chefetage; if (!game?.S || Chefetage.view.inStandings) return;
      if (!game.faceDown) visibleFor = game.viewer;
      b.scene.updateMatrixWorld();
      game.S.players.forEach((s, i) => { if (i !== visibleFor) for (const id of s.hand) { const g = cards[id].g; if (!g.visible) continue; const v = g.position.clone().set(0, 0, 1).applyQuaternion(g.quaternion), z = b.camera.position.clone().sub(g.position), [x, y] = b.toPixel(g.position); if (v.dot(z) / z.length() > 0.05 && x > -50 && x < innerWidth + 50 && y > -50 && y < innerHeight + 50) window.leaked.add(`Round ${game.S.round}: card ${id} of ${s.name}, face up for ${visibleFor}`); } });
    };
  });
  let reviews = 0, moves = 0, wrong = 0, impatientTaps = 0, dragged = 0, handovers = 0, longest = 0;
  for (let i = 0; i < 2000; i++) {
    const t = await untilReady(); longest = Math.max(longest, t);
    if (t >= 60) throw new Error("Stuck: " + await p.evaluate(() => JSON.stringify({ phase: Chefetage.game.S.phase, turn: Chefetage.game.S.turn })));
    const l = await p.evaluate(() => {
      const c = Chefetage, S = c.game.S, isShown = (id) => !document.getElementById(id).hidden;
      const mine = S.players[c.game.viewer], sum = S.players.reduce((a, s) => a + s.tricks, 0);
      return { cover: isShown("cover"), standings: isShown("standings"), ended: S.phase === "ended", ask: isShown("question"), pending: !!c.view.pending, viewer: c.game.viewer, turn: S.turn, faceDown: c.game.faceDown, n: mine.hand.length, sum, coins: c.b.coins.length, round: S.round };
    });
    if (l.cover) { if (!l.faceDown) throw new Error("Hand face up while passing the phone"); handovers++; await p.evaluate(() => window.advanceTime(0.5, null, false)); if (handovers % 5 === 2 && await p.locator(".review").count()) { await p.tap(".review"); await p.tap("dialog .close"); reviews++; } await p.tap("#cover .primary"); continue; }
    if (l.standings) { if (l.ended) { console.log(await p.textContent("#standings h2"), "| rounds", l.round); break; } await p.tap("#standings .primary"); continue; }
    const leaked = await p.evaluate(() => [...window.leaked]); if (leaked.length) throw new Error("Card of another player visible: " + leaked.slice(0, 4).join(" | "));
    if (l.viewer !== l.turn) throw new Error("Wrong hand visible");
    if (l.ask) { const k = p.locator("#question button:not([disabled])"), a = await k.count(); await k.nth(Math.min(a - 1, moves % 3)).tap(); await p.evaluate(() => window.advanceTime(0.05, null, false)); continue; }
    if (l.coins !== l.sum) throw new Error(`${l.coins} chips, but ${l.sum} tricks`);
    await p.evaluate(() => window.advanceTime(0.7, null, false));
    // Does every visible card lie where it belongs? Cards of others must never hang in the own hand.
    const misplaced = await p.evaluate(() => {
      const { view: a, cards, b, game } = Chefetage, S = game.S, bad = [], hand = new Map(a.hand.map((h) => [h.id, h]));
      const expected = new Set([...S.trick.map((x) => x.card), ...(S.trumpCard === null ? [] : [S.trumpCard])]);
      cards.forEach((k, id) => {
        if (!k.g.visible) { if (hand.has(id) || expected.has(id)) bad.push(`${id} is missing`); return; }
        const [x, y] = b.toPixel(k.g.position), h = hand.get(id);
        if (h) { if (Math.abs(x - h.sx) > 6 || Math.abs(y - h.y + (a.selected === id ? h.height * a.raise : 0)) > 6) bad.push(`${id} not at its place in the hand`); return; }
        if (expected.has(id)) return;
        const player = S.players.findIndex((s) => s.hand.includes(id)); if (player < 0) { bad.push(`${id} belongs to nobody`); return; }
        const [sx, sz] = a.seatSpot(player), p = k.g.position; if (Math.hypot(p.x - sx, p.z - sz) > 0.7 || p.y > 0.3) bad.push(`${id} of ${S.players[player].name} is misplaced`);
      });
      return bad;
    });
    if (misplaced.length) throw new Error(`Round ${l.round}: ${misplaced.join(", ")}`);
    // tap a card, one after the other if need be, until one is played
    const count = await p.evaluate(() => Chefetage.view.hand.length);
    const spot = (i) => p.evaluate((i) => { const h = Chefetage.view.hand, x = h[i], n = h[i + 1], b = Chefetage.b.toPixel(Chefetage.cards[x.id].g.position); return { x: n && n.row === x.row ? x.sx - x.width / 2 + Math.min(x.width, n.sx - x.sx) / 2 : x.sx, y: b[1] - x.height * 0.35 }; }, i);
    let wasPlayed = false;
    for (let i = 0; i < count; i++) {
      let o = await spot(i);
      if (moves % 4 === 3) { // drag instead of tapping
        await p.mouse.move(o.x, o.y); await p.mouse.down(); await p.mouse.move(o.x, o.y - 60); await p.mouse.move(o.x, 300); await p.mouse.up(); dragged++;
      } else {
        await p.touchscreen.tap(o.x, o.y); await p.evaluate(() => window.advanceTime(0.3, null, false));
        if (await p.evaluate(() => !!Chefetage.view.pending)) { o = await spot(i); await p.touchscreen.tap(o.x, o.y); }
      }
      await p.evaluate(() => window.advanceTime(0.3, () => !Chefetage.view.pending, false));
      if (!(await p.evaluate(() => !!Chefetage.view.pending))) { wasPlayed = true; break; } wrong++;
    }
    if (!wasPlayed) { await p.shot((process.env.TMPDIR || ".") + "/error.png", 0.1); throw new Error("No card could be played, see error.png"); }
    moves++;
    // Impatiently tap the empty table while others play: that must not speed up anything.
    if (moves % 5 === 0 && await p.evaluate(() => !Chefetage.view.pending && !!Chefetage.game && !Chefetage.view.inStandings)) {
      const o = await p.evaluate(() => ({ x: innerWidth / 2, y: Chefetage.view.handTop - 30 }));
      for (let i = 0; i < 4; i++) await p.touchscreen.tap(o.x, o.y);
      const [actual, expected] = await p.evaluate(() => [Chefetage.b.tempo, 1 / Chefetage.view.factor]); if (actual !== expected) throw new Error(`Tapping changes the tempo: ${actual} instead of ${expected}`);
      impatientTaps++;
    }
  }
  console.log({ moves, wrong, impatientTaps, dragged, handovers, reviews, longestWait: +longest.toFixed(1) });
});
