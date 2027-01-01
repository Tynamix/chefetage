// Karte vor dem eigenen Zug wählen: Wird sie gespielt, und lässt sie sich zurückstecken? pw werkzeug/vormerken.cjs
const { mitBrowser } = require("./browser.cjs"), path = require("path");
mitBrowser(async (seite) => {
  const { neuesSpiel } = await import(path.join(__dirname, "../src/regeln/spiel.js"));
  const p = await seite({ hasTouch: true }), vor = (s) => p.evaluate((s) => window.vor(s, null, false), s);
  // Drei Computer spielen vor mir Abteilung 0 aus. Ich habe davon 0 und 5, die 13 darf ich nicht legen.
  const stelle = async () => {
    const S = neuesSpiel({ laenge: "mittel", spieler: ["Kim", "Robin", "Alex", "Toni"].map((name, i) => ({ name, typ: i ? "computer" : "mensch", staerke: "leicht" })) });
    [[0, 5, 13], [1, 2, 3], [4, 6, 7], [8, 9, 10]].forEach((hand, i) => Object.assign(S.spieler[i], { hand, prognose: 1 }));
    Object.assign(S, { runde: 3, geber: 0, dran: 1, phase: "spielen", trumpfKarte: 30, trumpf: 2 });
    await p.evaluate(() => { Chefetage.ansicht.tempo = "ruhig"; }); await p.lade({ "chefetage-spiel": { S, blick: 0 } }); await vor(0.5);
  };
  const ort = (id) => p.evaluate((id) => { const h = Chefetage.ansicht.hand.find((x) => x.id === id); return [h.sx - h.breit * 0.3, Chefetage.b.zuPixel(Chefetage.karten[id].g.position)[1] - h.hoch * 0.3]; }, id);
  const tippe = async (id) => { await p.touchscreen.tap(...(await ort(id))); await vor(0.3); };
  const daneben = async () => { await p.touchscreen.tap(...(await p.evaluate(() => [innerWidth / 2, Chefetage.ansicht.handOben - 110]))); await vor(0.1); };
  const druecke = async (id) => { await p.mouse.move(...(await ort(id))); await p.mouse.down(); };
  /** Bis ich gefragt werde oder meine Karte liegt */
  const bisZug = () => p.evaluate(() => window.vor(15, () => !!Chefetage.ansicht.offen || Chefetage.partie.S.gelegt.some((k) => [0, 5, 13].includes(k)), false));
  const lage = () => p.evaluate(() => { const { S } = Chefetage.partie, a = Chefetage.ansicht; return { gespielt: S.gelegt.find((k) => [0, 5, 13].includes(k)) ?? null, gefragt: !!a.offen, oben: a.gewaehlt }; });
  const pruefe = async (was, soll) => { const ist = await lage(); if (JSON.stringify(ist) !== JSON.stringify(soll)) throw new Error(`${was}: ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`); console.log("ok:", was); };
  const gefragt = { gespielt: null, gefragt: true, oben: null }, wartet = (oben) => ({ gespielt: null, gefragt: false, oben });

  await stelle(); await vor(1.5); // erst muss die Kamera vom Startbild am Tisch sein
  await stelle(); await tippe(5); await pruefe("angehoben", wartet(5)); await bisZug(); await pruefe("vorgemerkte Karte wird gespielt", { gespielt: 5, gefragt: false, oben: null });
  await stelle(); await tippe(5); await tippe(0); await bisZug(); await pruefe("umentschieden", { gespielt: 0, gefragt: false, oben: null });
  await stelle(); await tippe(5); await tippe(5); await pruefe("noch ein Tipp steckt zurück", wartet(null)); await bisZug(); await pruefe("danach wird gefragt", gefragt);
  await stelle(); await tippe(5); await daneben(); await pruefe("Tipp daneben steckt zurück", wartet(null)); await bisZug(); await pruefe("danach wird gefragt", gefragt);
  await stelle(); await tippe(13); await bisZug(); await pruefe("unpassende Karte wird nicht gespielt", gefragt);
  await stelle(); await druecke(5); await bisZug(); await pruefe("Finger liegt noch", { ...gefragt, oben: 5 }); await p.mouse.up(); await pruefe("Loslassen spielt", { gespielt: 5, gefragt: false, oben: null });
  await stelle(); await tippe(5); await druecke(5); await bisZug(); await p.mouse.up(); await pruefe("Zurückstecken gilt auch, wenn der Zug dazwischenkommt", gefragt);
  await vor(0.3); await tippe(5); await pruefe("am Zug hebt der erste Tipp an", { ...gefragt, oben: 5 }); await tippe(5); await pruefe("der zweite spielt", { gespielt: 5, gefragt: false, oben: null });
});
