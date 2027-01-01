// Selecting a card before the own turn: is it played, and can it be put back? pw tools/preselect.cjs
const { withBrowser } = require("./browser.cjs"), path = require("path");
withBrowser(async (openPage) => {
  const { newGame } = await import(path.join(__dirname, "../src/rules/game.js"));
  const p = await openPage({ hasTouch: true }), advanceTime = (s) => p.evaluate((s) => window.advanceTime(s, null, false), s);
  // Three computers lead suit 0 before me. I hold 0 and 5 of it, I may not play the 13.
  const setup = async () => {
    const S = newGame({ gameLength: "medium", players: ["Kim", "Robin", "Alex", "Toni"].map((name, i) => ({ name, type: i ? "computer" : "human", level: "easy" })) });
    [[0, 5, 13], [1, 2, 3], [4, 6, 7], [8, 9, 10]].forEach((hand, i) => Object.assign(S.players[i], { hand, bid: 1 }));
    Object.assign(S, { round: 3, dealer: 0, turn: 1, phase: "play", trumpCard: 30, trump: 2 });
    await p.evaluate(() => { Chefetage.view.tempo = "calm"; }); await p.load({ "chefetage-game": { S, viewer: 0 } }); await advanceTime(0.5);
  };
  const spot = (id) => p.evaluate((id) => { const h = Chefetage.view.hand.find((x) => x.id === id); return [h.sx - h.width * 0.3, Chefetage.b.toPixel(Chefetage.cards[id].g.position)[1] - h.height * 0.3]; }, id);
  const tap = async (id) => { await p.touchscreen.tap(...(await spot(id))); await advanceTime(0.3); };
  const tapOutside = async () => { await p.touchscreen.tap(...(await p.evaluate(() => [innerWidth / 2, Chefetage.view.handTop - 110]))); await advanceTime(0.1); };
  const press = async (id) => { await p.mouse.move(...(await spot(id))); await p.mouse.down(); };
  /** Until I am asked or my card is on the table */
  const untilTurn = () => p.evaluate(() => window.advanceTime(15, () => !!Chefetage.view.pending || Chefetage.game.S.played.some((k) => [0, 5, 13].includes(k)), false));
  const state = () => p.evaluate(() => { const { S } = Chefetage.game, a = Chefetage.view; return { wasPlayed: S.played.find((k) => [0, 5, 13].includes(k)) ?? null, asked: !!a.pending, top: a.selected }; });
  const check = async (what, expected) => { const actual = await state(); if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${what}: ${JSON.stringify(actual)} instead of ${JSON.stringify(expected)}`); console.log("ok:", what); };
  const asked = { wasPlayed: null, asked: true, top: null }, waiting = (top) => ({ wasPlayed: null, asked: false, top });

  await setup(); await advanceTime(1.5); // first the camera has to get from the start screen to the table
  await setup(); await tap(5); await check("lifted", waiting(5)); await untilTurn(); await check("preselected card is played", { wasPlayed: 5, asked: false, top: null });
  await setup(); await tap(5); await tap(0); await untilTurn(); await check("changed their mind", { wasPlayed: 0, asked: false, top: null });
  await setup(); await tap(5); await tap(5); await check("another tap puts it back", waiting(null)); await untilTurn(); await check("then the player is asked", asked);
  await setup(); await tap(5); await tapOutside(); await check("tap outside puts it back", waiting(null)); await untilTurn(); await check("then the player is asked", asked);
  await setup(); await tap(13); await untilTurn(); await check("illegal card is not played", asked);
  await setup(); await press(5); await untilTurn(); await check("finger is still down", { ...asked, top: 5 }); await p.mouse.up(); await check("releasing plays", { wasPlayed: 5, asked: false, top: null });
  await setup(); await tap(5); await press(5); await untilTurn(); await p.mouse.up(); await check("putting back counts even if the turn arrives in between", asked);
  await advanceTime(0.3); await tap(5); await check("on turn the first tap lifts", { ...asked, top: 5 }); await tap(5); await check("the second one plays", { wasPlayed: 5, asked: false, top: null });
});
