// Spielt eine ganze Partie im Browser mit echten Fingertipps: pw werkzeug/durchspielen.cjs [spieler] [menschen] [fassung: kurz|mittel|voll]
const { mitBrowser } = require("./browser.cjs");
const [n = 4, menschen = 1, laenge = "kurz"] = process.argv.slice(2), namen = ["Kim", "Robin", "Alex", "Sascha", "Toni", "Luca"];
mitBrowser(async (seite) => {
  const p = await seite({ hasTouch: true, speicher: { "chefetage-einstellungen": { start: { spieler: namen.slice(0, n).map((name, i) => ({ typ: i < menschen ? "mensch" : "computer", name })), staerke: "leicht", reibung: true } } } });
  const weiter = (s = 60) => p.evaluate((s) => window.vor(s, window.bereit, false), s);
  await p.vor(0.3); await p.waitForTimeout(500); await p.evaluate((l) => { Chefetage.start.laenge = l; }, laenge); await p.tap("#start .haupt");
  // Nach jedem Bild: Zeigt eine Karte einer anderen Hand ihre Vorderseite in die Kamera?
  await p.evaluate(() => {
    const { b, karten } = Chefetage, schritt = b.schritt.bind(b); let offenFuer = null; window.verraten = new Set();
    b.schritt = (dt) => {
      schritt(dt); const { partie } = Chefetage; if (!partie?.S || Chefetage.ansicht.inBilanz) return;
      if (!partie.verdeckt) offenFuer = partie.blick;
      b.szene.updateMatrixWorld();
      partie.S.spieler.forEach((s, i) => { if (i !== offenFuer) for (const id of s.hand) { const g = karten[id].g; if (!g.visible) continue; const v = g.position.clone().set(0, 0, 1).applyQuaternion(g.quaternion), z = b.kamera.position.clone().sub(g.position), [x, y] = b.zuPixel(g.position); if (v.dot(z) / z.length() > 0.05 && x > -50 && x < innerWidth + 50 && y > -50 && y < innerHeight + 50) window.verraten.add(`Runde ${partie.S.runde}: Karte ${id} von ${s.name}, offen für ${offenFuer}`); } });
    };
  });
  let rueckblicke = 0, zuege = 0, falsch = 0, getippt = 0, gezogen = 0, weitergaben = 0, laengste = 0;
  for (let i = 0; i < 2000; i++) {
    const t = await weiter(); laengste = Math.max(laengste, t);
    if (t >= 60) throw new Error("Hängt: " + await p.evaluate(() => JSON.stringify({ phase: Chefetage.partie.S.phase, dran: Chefetage.partie.S.dran })));
    const l = await p.evaluate(() => {
      const c = Chefetage, S = c.partie.S, ist = (id) => !document.getElementById(id).hidden;
      const mich = S.spieler[c.partie.blick], summe = S.spieler.reduce((a, s) => a + s.stiche, 0);
      return { schutz: ist("schutz"), bilanz: ist("bilanz"), ende: S.phase === "ende", frage: ist("frage"), offen: !!c.ansicht.offen, blick: c.partie.blick, dran: S.dran, verdeckt: c.partie.verdeckt, n: mich.hand.length, summe, muenzen: c.b.muenzen.length, runde: S.runde };
    });
    if (l.schutz) { if (!l.verdeckt) throw new Error("Hand offen beim Weitergeben"); weitergaben++; await p.evaluate(() => window.vor(0.5, null, false)); if (weitergaben % 5 === 2 && await p.locator(".rueckblick").count()) { await p.tap(".rueckblick"); await p.tap("dialog .zu"); rueckblicke++; } await p.tap("#schutz .haupt"); continue; }
    if (l.bilanz) { if (l.ende) { console.log(await p.textContent("#bilanz h2"), "| Runden", l.runde); break; } await p.tap("#bilanz .haupt"); continue; }
    const verraten = await p.evaluate(() => [...window.verraten]); if (verraten.length) throw new Error("Fremde Karte zu sehen: " + verraten.slice(0, 4).join(" | "));
    if (l.blick !== l.dran) throw new Error("Falsche Hand sichtbar");
    if (l.frage) { const k = p.locator("#frage button:not([disabled])"), a = await k.count(); await k.nth(Math.min(a - 1, zuege % 3)).tap(); await p.evaluate(() => window.vor(0.05, null, false)); continue; }
    if (l.muenzen !== l.summe) throw new Error(`${l.muenzen} Chips, aber ${l.summe} Stiche`);
    await p.evaluate(() => window.vor(0.7, null, false));
    // Liegt jede sichtbare Karte dort, wo sie hingehört? Fremde Karten dürfen nie in der eigenen Hand hängen.
    const falschLiegend = await p.evaluate(() => {
      const { ansicht: a, karten, b, partie } = Chefetage, S = partie.S, mies = [], hand = new Map(a.hand.map((h) => [h.id, h]));
      const erwartet = new Set([...S.stich.map((x) => x.karte), ...(S.trumpfKarte === null ? [] : [S.trumpfKarte])]);
      karten.forEach((k, id) => {
        if (!k.g.visible) { if (hand.has(id) || erwartet.has(id)) mies.push(`${id} fehlt`); return; }
        const [x, y] = b.zuPixel(k.g.position), h = hand.get(id);
        if (h) { if (Math.abs(x - h.sx) > 6 || Math.abs(y - h.y + (a.gewaehlt === id ? h.hoch * a.hub : 0)) > 6) mies.push(`${id} nicht an seinem Handplatz`); return; }
        if (erwartet.has(id)) return;
        const wer = S.spieler.findIndex((s) => s.hand.includes(id)); if (wer < 0) { mies.push(`${id} gehört niemandem`); return; }
        const [sx, sz] = a.sitz(wer), p = k.g.position; if (Math.hypot(p.x - sx, p.z - sz) > 0.7 || p.y > 0.3) mies.push(`${id} von ${S.spieler[wer].name} liegt falsch`);
      });
      return mies;
    });
    if (falschLiegend.length) throw new Error(`Runde ${l.runde}: ${falschLiegend.join(", ")}`);
    // Karte antippen, notfalls eine nach der anderen, bis eine gespielt ist
    const anzahl = await p.evaluate(() => Chefetage.ansicht.hand.length);
    const ort = (i) => p.evaluate((i) => { const h = Chefetage.ansicht.hand, x = h[i], n = h[i + 1], b = Chefetage.b.zuPixel(Chefetage.karten[x.id].g.position); return { x: n && n.reihe === x.reihe ? x.sx - x.breit / 2 + Math.min(x.breit, n.sx - x.sx) / 2 : x.sx, y: b[1] - x.hoch * 0.35 }; }, i);
    let gespielt = false;
    for (let i = 0; i < anzahl; i++) {
      let o = await ort(i);
      if (zuege % 4 === 3) { // ziehen statt tippen
        await p.mouse.move(o.x, o.y); await p.mouse.down(); await p.mouse.move(o.x, o.y - 60); await p.mouse.move(o.x, 300); await p.mouse.up(); gezogen++;
      } else {
        await p.touchscreen.tap(o.x, o.y); await p.evaluate(() => window.vor(0.3, null, false));
        if (await p.evaluate(() => !!Chefetage.ansicht.offen)) { o = await ort(i); await p.touchscreen.tap(o.x, o.y); }
      }
      await p.evaluate(() => window.vor(0.3, () => !Chefetage.ansicht.offen, false));
      if (!(await p.evaluate(() => !!Chefetage.ansicht.offen))) { gespielt = true; break; } falsch++;
    }
    if (!gespielt) { await p.bild((process.env.TMPDIR || ".") + "/fehler.png", 0.1); throw new Error("Keine Karte ließ sich spielen, siehe fehler.png"); }
    zuege++;
    // Ungeduldig auf den leeren Tisch tippen, während andere spielen: Das darf nichts beschleunigen.
    if (zuege % 5 === 0 && await p.evaluate(() => !Chefetage.ansicht.offen && !!Chefetage.partie && !Chefetage.ansicht.inBilanz)) {
      const o = await p.evaluate(() => ({ x: innerWidth / 2, y: Chefetage.ansicht.handOben - 30 }));
      for (let i = 0; i < 4; i++) await p.touchscreen.tap(o.x, o.y);
      const [ist, soll] = await p.evaluate(() => [Chefetage.b.tempo, 1 / Chefetage.ansicht.faktor]); if (ist !== soll) throw new Error(`Tippen ändert das Tempo: ${ist} statt ${soll}`);
      getippt++;
    }
  }
  console.log({ zuege, falsch, getippt, gezogen, weitergaben, rueckblicke, laengsteWartezeit: +laengste.toFixed(1) });
});
