// Einstieg: verbindet Startbild, Partie, Ansicht und Bühne.
import { Buehne } from "./szene/buehne.js";
import { Ansicht } from "./ui/ansicht.js";
import { Start } from "./ui/start.js";
import { menue } from "./ui/dialoge.js";
import { $ } from "./ui/dom.js";
import { Partie } from "./partie.js";
import { Denker } from "./ki/denker.js";
import { server } from "./netz/adresse.js";
import { Netz } from "./netz/netz.js";
import * as klang from "./klang.js";
import { ladeEinstellungen, ladeSpiel, merkeEinstellungen } from "./speicher.js";
import { Quaternion, Vector3 } from "./fremd/three.js";

const schirm = (n) => { document.body.dataset.schirm = n; };
const FAECHER = [0, 22, 56, 38, 52]; // Karten im Startbild

/** @param {{bild: string, melde: Function, atme: Function}} laden Adresse des Kartenbilds und Meldungen für den Ladebalken */
export async function los({ bild, melde, atme }) {
  let b; await atme();
  try { b = new Buehne($("buehne")); } catch (e) { console.error(e); return schirm("fehler"); }
  b.passeAn(); melde("buehne"); await atme();
  await Promise.all([b.lade(bild), document.fonts.load("60px Shrikhand"), document.fonts.load("600 16px Jost")]);
  const karten = Array.from({ length: 60 }, (_, id) => b.karte(id)); karten.forEach((k) => k.verstecke());
  const ansicht = new Ansicht(b, karten), denker = new Denker(), e = ladeEinstellungen();
  let partie = null, letzte = null;
  ansicht.tempo = e.tempo || "normal"; klang.setzeStumm(!!e.stumm);
  addEventListener("pointerdown", () => klang.wecke(), { capture: true });

  const imSpiel = ansicht.jedesBild.bind(ansicht);
  let erstes = true;
  b.proBild = (dt) => {
    if (document.body.dataset.schirm !== "start") return imSpiel(dt);
    // Kartenfächer hinter dem Startzettel
    const zettel = $("start").getBoundingClientRect(), quer = innerWidth > innerHeight * 1.1, frei = quer ? zettel.left : innerWidth;
    const breit = Math.min(frei * 0.25, innerHeight * 0.28, 210), oben = quer ? innerHeight * 0.62 + breit * 0.6 : zettel.top;
    FAECHER.forEach((id, i) => {
      const u = i - 2, k = karten[id], y = oben - breit * 0.6 + u * u * breit * 0.09 + Math.sin(b.zeit * 1.2 + i) * 3;
      const z = b.vorKamera((frei / 2 + u * breit * 0.72) / innerWidth * 2 - 1, 1 - y / innerHeight * 2, 6.4 - i * 0.05);
      z.q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -u * 0.12));
      const f = erstes ? 1 : 1 - Math.exp(-dt * 9), s = z.breite * breit / innerWidth;
      k.zeige(); k.g.position.lerp(z.p, f); k.g.quaternion.slerp(z.q, f); k.g.scale.setScalar(k.g.scale.x + (s - k.g.scale.x) * f); k.biege(0.08);
    });
    erstes = false;
  };

  function insSpiel() { karten.forEach((k) => k.verstecke()); partie = new Partie(ansicht, denker); schirm("spiel"); }
  const beginne = (o) => { klang.wecke(); letzte = o; insSpiel(); partie.beginne(o); };
  const netz = new Netz({
    ansicht, denker, neuzeichnen: () => start.zeige(), zeigeStart: () => zumStart(),
    zeigeSpiel: () => { partie?.verlasse(); partie = null; karten.forEach((k) => k.verstecke()); schirm("spiel"); },
  });
  const start = new Start({ netz, beginne, fortsetzen: (s) => { klang.wecke(); letzte = { laenge: start.laenge, reibung: s.S.reibung, spieler: s.S.spieler.map(({ name, typ, staerke }) => ({ name, typ, staerke })) }; insSpiel(); partie.setzeFort(s); } });
  function zumStart() { partie?.verlasse(); partie = null; erstes = true; start.zeige(); schirm("start"); b.fahre("start", 0.9); }
  ansicht.beimBeenden = (w) => { if (netz.partie) { if (w === "nochmal") netz.zumRaum(); else netz.verlasse(); } else if (w === "nochmal") { partie.verlasse(); beginne(letzte); } else zumStart(); };
  $("menue").onclick = () => menue({
    S: () => (netz.partie || partie).S, tempo: ansicht.tempo, netz: !!netz.partie, beenden: () => (netz.partie ? netz.verlasse() : zumStart()),
    beiTempo: (t) => { ansicht.tempo = t; b.tempo = 1 / ansicht.faktor; merkeEinstellungen({ tempo: t }); }, beiTon: (s) => { klang.setzeStumm(s); merkeEinstellungen({ stumm: s }); },
  });

  let uhr;
  addEventListener("resize", () => { clearTimeout(uhr); uhr = setTimeout(() => { b.passeAn(); ansicht.passeAn(); }, 60); });
  melde("karten", 0.5); await atme();
  // Einmal unsichtbar zeichnen: Das dauert beim ersten Mal und gehört noch zum Laden
  start.zeige(); b.fahre("start", 0); b.stelleKamera(); karten[0].zeige(); b.renderer.render(b.szene, b.kamera);
  melde("karten"); await atme();
  schirm("start"); b.starte();
  // Seite neu geladen: zurück in den Raum
  if (server() && netz.einladung && netz.einladung === netz.gemerkt?.code) netz.trittBei(netz.einladung);
  window.Chefetage = { b, ansicht, karten, start, zumStart, netz, get partie() { return netz.partie || partie; } }; // zum Testen in der Konsole
}
