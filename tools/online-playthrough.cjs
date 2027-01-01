// Several phones play against each other over the network in the browser: pw tools/online-playthrough.cjs [humans] [computers] [short|medium|full] [image.png]
const { withBrowser } = require("./browser.cjs"), { startServer } = require("./server.cjs");
const [m = 2, c = 1, gameLength = "short", sheet] = process.argv.slice(2), NAMES = ["Kim", "Robin", "Alex", "Sascha"];
withBrowser(async (openPage, origin) => {
  const s = await startServer({ bindings: { ALLOWED_ORIGINS: origin } }), pages = [];
  const snap = async (p) => { if (sheet) await p.shot("x", 0.5); };
  const until = async (p, f, what, arg) => { for (let i = 0; i < 150; i++) { await p.evaluate(() => window.advanceTime(0.1, null, false)); if (await p.evaluate(f, arg)) return; await p.waitForTimeout(20); } throw new Error("Takes too long: " + what); };
  try {
    for (let i = 0; i < +m; i++) {
      const p = await openPage({ hasTouch: true, viewport: { width: 360, height: 673 }, server: s.address, fragment: i ? `#room=${pages[0].code}` : "" }); pages.push(p); p.name = NAMES[i];
      await p.addScriptTag({ type: "module", content: 'import { playable } from "/src/rules/game.js"; window.legalCards = playable;' });
      await p.evaluate((l) => { Chefetage.start.lobby.gameLength = l; }, gameLength);
      if (!i) { await p.tap('#start [role="radio"]:has-text("Übers Internet")'); await snap(p); }
      await p.fill(".field input", p.name); if (i === 1) await snap(p); await p.tap("#start .primary:not(:disabled)");
      await until(p, () => Chefetage.network.room, "room"); p.code = await p.textContent(".code");
    }
    const [host] = pages;
    for (let i = 0; i < +c; i++) { await host.tap(".only-one button"); await until(host, (n) => Chefetage.network.room.seats.length === n, "computer", +m + i + 1); }
    await snap(host); await snap(pages[1]);
    await until(host, () => !document.querySelector(".invite + ul ~ .actions .primary").disabled, "start button"); await host.tap(".actions .primary");
    let moves = 0, gone = null, tested = new Set(), shots = 0; const done = new Set();
    for (let round = 0; done.size < pages.length; round++) {
      if (round > 4000) throw new Error("Never finishes");
      for (const p of pages) {
        if (done.has(p) || p === gone) continue;
        await p.evaluate(() => window.advanceTime(1, () => window.ready() && !document.querySelector("#standings .primary:disabled"), false));
        const l = await p.evaluate(() => { const P = Chefetage.game, a = Chefetage.view, S = P?.S; if (!S) return {}; const isShown = (id) => !document.getElementById(id).hidden;
          return { round: S.round, ended: S.phase === "ended", standings: isShown("standings"), waiting: !!document.querySelector("#standings .primary:disabled"), ask: isShown("question"), pending: !!a.pending, turn: S.turn === P.viewer, sum: S.players.reduce((x, y) => x + y.tricks, 0), coins: Chefetage.b.coins.length }; });
        if (l.standings && l.ended) { done.add(p); console.log(p.name, await p.textContent("#standings h2")); continue; }
        if (l.standings) { if (!l.waiting) { await p.tap("#standings .primary"); if (!tested.has("waiting")) { tested.add("waiting"); await snap(p); } } else await p.waitForTimeout(5); continue; }
        if (!l.pending) { await p.waitForTimeout(5); continue; }
        if (!l.turn) throw new Error(p.name + " is asked, but it is not their turn");
        if (l.coins !== l.sum) throw new Error(`${p.name}: ${l.coins} chips, ${l.sum} tricks`);
        if (l.ask) { const k = p.locator("#question button:not([disabled])"); await k.nth(moves % Math.min(3, await k.count())).tap(); moves++; continue; }
        // Does this phone see everything as it is? And does it know no cards of others?
        if (round % 3 === 0) { const expected = JSON.parse(await p.evaluate(() => JSON.stringify({ trick: Chefetage.game.S.trick, hand: Chefetage.game.S.players.map((x) => x.hand.length), phase: Chefetage.game.S.phase, num: Chefetage.game.num }))); for (const q of pages) if (q !== p && q !== gone) { const actual = JSON.parse(await q.evaluate(() => JSON.stringify({ trick: Chefetage.game?.S?.trick, hand: Chefetage.game?.S?.players.map((x) => x.hand.length), phase: Chefetage.game?.S?.phase, num: Chefetage.game?.num }))); if (actual.num === expected.num && actual.phase === expected.phase && JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${q.name} sees something different from ${p.name}: ${JSON.stringify([actual, expected])}`); } }
        if (l.round >= 3 && !tested.has("gone") && p !== host) { tested.add("gone"); await p.reload(); await p.waitForFunction(() => window.Chefetage); await p.evaluate(() => Chefetage.b.renderer.setAnimationLoop(null)); await p.addScriptTag({ type: "module", content: 'import { playable } from "/src/rules/game.js"; window.legalCards = playable;' }); await until(p, () => Chefetage.game?.S && window.ready(), "back after reload"); console.log("Reloaded and back in the game"); continue; }
        // Connection loss in the middle of the own move: the move is lost, after reconnecting the player is asked again
        if (l.round >= 4 && !tested.has("connectionLoss")) { tested.add("connectionLoss"); await p.evaluate(() => { const v = Chefetage.network.connection; v.ws.close(); v.handleDrop(); const S = Chefetage.game.S; window.prevNum = Chefetage.game.num; Chefetage.view.pending(S.phase === "play" ? Chefetage.view.hand.map((h) => h.id).find((k) => window.legalCards(S).includes(k)) : 0); }); if (!(await p.evaluate(() => document.body.classList.contains("disconnected")))) throw new Error("No notice about the disruption"); await snap(p); await until(p, () => Chefetage.network.connected && Chefetage.view.pending && Chefetage.game.num === window.prevNum, "after the connection loss"); console.log("Survived the connection loss"); continue; }
        // phone locked and unlocked while others wait
        if (l.round >= 4 && p !== host && !tested.has("lock")) { tested.add("lock"); const setLocked = (on) => p.evaluate((on) => { Object.defineProperty(document, "hidden", { value: on, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, on); await setLocked(true); const i = await p.evaluate(() => Chefetage.game.viewer); await until(host, (i) => document.querySelectorAll(".seat")[i]?.classList.contains("away") || Chefetage.view.inStandings, "offline for the others", i); await snap(host); await setLocked(false); await until(host, (i) => !Chefetage.game.isAway(i), "back again", i); console.log("Survived the screen lock"); continue; }
        if (sheet && l.round >= 3 && shots < 2) { shots++; await snap(p); }
        await p.evaluate(() => window.advanceTime(0.5, null, false));
        const wasPlayed = await (async () => { for (let i = 0; i < 20; i++) {
          const o = await p.evaluate((i) => { const h = Chefetage.view.hand, x = h[i], n = h[i + 1]; if (!x) return null; const y = Chefetage.b.toPixel(Chefetage.cards[x.id].g.position)[1] - x.height * 0.35; return { x: n && n.row === x.row ? x.sx - x.width / 2 + Math.min(x.width, n.sx - x.sx) / 2 : x.sx, y }; }, i); if (!o) return false;
          await p.touchscreen.tap(o.x, o.y); await p.evaluate(() => window.advanceTime(0.3, null, false));
          if (await p.evaluate(() => !!Chefetage.view.pending)) { const y = await p.evaluate((i) => { const x = Chefetage.view.hand[i]; return Chefetage.b.toPixel(Chefetage.cards[x.id].g.position)[1] - x.height * 0.35; }, i); await p.touchscreen.tap(o.x, y); await p.evaluate(() => window.advanceTime(0.1, null, false)); }
          if (await p.evaluate(() => !Chefetage.view.pending)) return true;
        } return false; })();
        if (!wasPlayed) { await p.shot((process.env.TMPDIR || ".") + "/error.png", 0.1); throw new Error("No card could be played"); }
        moves++;
      }
    }
    await host.tap("#standings .primary"); await until(host, () => document.querySelector(".invite"), "back in the room"); await snap(host);
    const p = pages[1]; await p.tap("#standings .actions button"); await until(p, () => !Chefetage.network.active && document.body.dataset.screen === "start", "left"); await until(host, (n) => Chefetage.network.room.seats.length === n, "seat free", +m + +c - 1);
    console.log({ moves, players: +m + +c });
  } finally { await s.stop(); }
}, sheet);
