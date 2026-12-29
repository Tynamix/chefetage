// Mehrere Handys spielen im Browser übers Netz gegeneinander: pw werkzeug/netzspiel.cjs [menschen] [computer] [kurz|mittel|voll] [bild.png]
const { mitBrowser } = require("./browser.cjs"), { starteServer } = require("./server.cjs");
const [m = 2, c = 1, laenge = "kurz", blatt] = process.argv.slice(2), NAMEN = ["Kim", "Robin", "Alex", "Sascha"];
mitBrowser(async (seite, herkunft) => {
  const s = await starteServer({ bindings: { ERLAUBT: herkunft } }), alle = [];
  const knipse = async (p) => { if (blatt) await p.bild("x", 0.5); };
  const bis = async (p, f, was, arg) => { for (let i = 0; i < 150; i++) { await p.evaluate(() => window.vor(0.1, null, false)); if (await p.evaluate(f, arg)) return; await p.waitForTimeout(20); } throw new Error("Dauert zu lange: " + was); };
  try {
    for (let i = 0; i < +m; i++) {
      const p = await seite({ hasTouch: true, viewport: { width: 360, height: 673 }, server: s.adresse, anker: i ? `#raum=${alle[0].code}` : "" }); alle.push(p); p.name = NAMEN[i];
      await p.addScriptTag({ type: "module", content: 'import { darf } from "/src/regeln/spiel.js"; window.erlaubt = darf;' });
      await p.evaluate((l) => { Chefetage.start.warteraum.laenge = l; }, laenge);
      if (!i) { await p.tap('#start [role="radio"]:has-text("Übers Internet")'); await knipse(p); }
      await p.fill(".feld input", p.name); if (i === 1) await knipse(p); await p.tap("#start .haupt:not(:disabled)");
      await bis(p, () => Chefetage.netz.raum, "Raum"); p.code = await p.textContent(".code");
    }
    const [chef] = alle;
    for (let i = 0; i < +c; i++) { await chef.tap(".nureiner button"); await bis(chef, (n) => Chefetage.netz.raum.plaetze.length === n, "Computer", +m + i + 1); }
    await knipse(chef); await knipse(alle[1]);
    await bis(chef, () => !document.querySelector(".einladen + ul ~ .knoepfe .haupt").disabled, "Startknopf"); await chef.tap(".knoepfe .haupt");
    let zuege = 0, weg = null, getestet = new Set(), bilder = 0; const fertig = new Set();
    for (let runde = 0; fertig.size < alle.length; runde++) {
      if (runde > 4000) throw new Error("Wird nicht fertig");
      for (const p of alle) {
        if (fertig.has(p) || p === weg) continue;
        await p.evaluate(() => window.vor(1, () => window.bereit() && !document.querySelector("#bilanz .haupt:disabled"), false));
        const l = await p.evaluate(() => { const P = Chefetage.partie, a = Chefetage.ansicht, S = P?.S; if (!S) return {}; const ist = (id) => !document.getElementById(id).hidden;
          return { runde: S.runde, ende: S.phase === "ende", bilanz: ist("bilanz"), wartet: !!document.querySelector("#bilanz .haupt:disabled"), frage: ist("frage"), offen: !!a.offen, dran: S.dran === P.blick, summe: S.spieler.reduce((x, y) => x + y.stiche, 0), muenzen: Chefetage.b.muenzen.length }; });
        if (l.bilanz && l.ende) { fertig.add(p); console.log(p.name, await p.textContent("#bilanz h2")); continue; }
        if (l.bilanz) { if (!l.wartet) { await p.tap("#bilanz .haupt"); if (!getestet.has("warten")) { getestet.add("warten"); await knipse(p); } } else await p.waitForTimeout(5); continue; }
        if (!l.offen) { await p.waitForTimeout(5); continue; }
        if (!l.dran) throw new Error(p.name + " wird gefragt, ist aber nicht dran");
        if (l.muenzen !== l.summe) throw new Error(`${p.name}: ${l.muenzen} Chips, ${l.summe} Stiche`);
        if (l.frage) { const k = p.locator("#frage button:not([disabled])"); await k.nth(zuege % Math.min(3, await k.count())).tap(); zuege++; continue; }
        // Sieht dieses Handy alles so, wie es ist? Und kennt es keine fremden Karten?
        if (runde % 3 === 0) { const soll = JSON.parse(await p.evaluate(() => JSON.stringify({ stich: Chefetage.partie.S.stich, hand: Chefetage.partie.S.spieler.map((x) => x.hand.length), phase: Chefetage.partie.S.phase, nr: Chefetage.partie.nr }))); for (const q of alle) if (q !== p && q !== weg) { const ist = JSON.parse(await q.evaluate(() => JSON.stringify({ stich: Chefetage.partie?.S?.stich, hand: Chefetage.partie?.S?.spieler.map((x) => x.hand.length), phase: Chefetage.partie?.S?.phase, nr: Chefetage.partie?.nr }))); if (ist.nr === soll.nr && ist.phase === soll.phase && JSON.stringify(ist) !== JSON.stringify(soll)) throw new Error(`${q.name} sieht etwas anderes als ${p.name}: ${JSON.stringify([ist, soll])}`); } }
        if (l.runde >= 3 && !getestet.has("weg") && p !== chef) { getestet.add("weg"); await p.reload(); await p.waitForFunction(() => window.Chefetage); await p.evaluate(() => Chefetage.b.renderer.setAnimationLoop(null)); await p.addScriptTag({ type: "module", content: 'import { darf } from "/src/regeln/spiel.js"; window.erlaubt = darf;' }); await bis(p, () => Chefetage.partie?.S && window.bereit(), "zurück nach Neuladen"); console.log("Neu geladen und zurück im Spiel"); continue; }
        // Funkloch mitten im eigenen Zug: Der Zug geht verloren, nach dem Verbinden wird neu gefragt
        if (l.runde >= 4 && !getestet.has("funkloch")) { getestet.add("funkloch"); await p.evaluate(() => { const v = Chefetage.netz.verbindung; v.ws.close(); v.abgerissen(); const S = Chefetage.partie.S; window.warNr = Chefetage.partie.nr; Chefetage.ansicht.offen(S.phase === "spielen" ? Chefetage.ansicht.hand.map((h) => h.id).find((k) => window.erlaubt(S).includes(k)) : 0); }); if (!(await p.evaluate(() => document.body.classList.contains("getrennt")))) throw new Error("Kein Hinweis auf die Störung"); await knipse(p); await bis(p, () => Chefetage.netz.verbunden && Chefetage.ansicht.offen && Chefetage.partie.nr === window.warNr, "nach dem Funkloch"); console.log("Funkloch überstanden"); continue; }
        // Handy gesperrt und wieder an, während andere warten
        if (l.runde >= 4 && p !== chef && !getestet.has("sperre")) { getestet.add("sperre"); const sperre = (an) => p.evaluate((an) => { Object.defineProperty(document, "hidden", { value: an, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, an); await sperre(true); const i = await p.evaluate(() => Chefetage.partie.blick); await bis(chef, (i) => document.querySelectorAll(".platz")[i]?.classList.contains("fort") || Chefetage.ansicht.inBilanz, "offline bei den anderen", i); await knipse(chef); await sperre(false); await bis(chef, (i) => !Chefetage.partie.fort(i), "wieder da", i); console.log("Sperre überstanden"); continue; }
        if (blatt && l.runde >= 3 && bilder < 2) { bilder++; await knipse(p); }
        await p.evaluate(() => window.vor(0.5, null, false));
        const gespielt = await (async () => { for (let i = 0; i < 20; i++) {
          const o = await p.evaluate((i) => { const h = Chefetage.ansicht.hand, x = h[i], n = h[i + 1]; if (!x) return null; const y = Chefetage.b.zuPixel(Chefetage.karten[x.id].g.position)[1] - x.hoch * 0.35; return { x: n && n.reihe === x.reihe ? x.sx - x.breit / 2 + Math.min(x.breit, n.sx - x.sx) / 2 : x.sx, y }; }, i); if (!o) return false;
          await p.touchscreen.tap(o.x, o.y); await p.evaluate(() => window.vor(0.3, null, false));
          if (await p.evaluate(() => !!Chefetage.ansicht.offen)) { const y = await p.evaluate((i) => { const x = Chefetage.ansicht.hand[i]; return Chefetage.b.zuPixel(Chefetage.karten[x.id].g.position)[1] - x.hoch * 0.35; }, i); await p.touchscreen.tap(o.x, y); await p.evaluate(() => window.vor(0.1, null, false)); }
          if (await p.evaluate(() => !Chefetage.ansicht.offen)) return true;
        } return false; })();
        if (!gespielt) { await p.bild((process.env.TMPDIR || ".") + "/fehler.png", 0.1); throw new Error("Keine Karte ließ sich spielen"); }
        zuege++;
      }
    }
    await chef.tap("#bilanz .haupt"); await bis(chef, () => document.querySelector(".einladen"), "zurück im Raum"); await knipse(chef);
    const p = alle[1]; await p.tap("#bilanz .knoepfe button"); await bis(p, () => !Chefetage.netz.aktiv && document.body.dataset.schirm === "start", "verlassen"); await bis(chef, (n) => Chefetage.netz.raum.plaetze.length === n, "Platz frei", +m + +c - 1);
    console.log({ zuege, spieler: +m + +c });
  } finally { await s.stoppe(); }
}, blatt);
