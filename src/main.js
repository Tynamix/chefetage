// Entry point: connects start screen, game, view and stage.
import { Stage } from "./scene/stage.js";
import { GameView } from "./ui/game-view.js";
import { Start } from "./ui/start.js";
import { openMenu } from "./ui/dialogs.js";
import { $ } from "./ui/dom.js";
import { LocalGame } from "./local-game.js";
import { Thinker } from "./ai/thinker.js";
import { server } from "./net/server-url.js";
import { Network } from "./net/network.js";
import * as sound from "./sound.js";
import { loadSettings, loadGame, saveSettings } from "./storage.js";
import { Quaternion, Vector3 } from "./vendor/three.js";

const setScreen = (n) => { document.body.dataset.screen = n; };
const FAN_CARDS = [0, 22, 56, 38, 52]; // cards on the start screen

/** @param {{image: string, report: Function, yieldToPaint: Function}} loading address of the card image and callbacks for the progress bar */
export async function boot({ image, report, yieldToPaint }) {
  let b; await yieldToPaint();
  try { b = new Stage($("stage")); } catch (e) { console.error(e); return setScreen("error"); }
  b.resize(); report("stage"); await yieldToPaint();
  await Promise.all([b.load(image), document.fonts.load("60px Shrikhand"), document.fonts.load("600 16px Jost")]);
  const cards = Array.from({ length: 60 }, (_, id) => b.card(id)); cards.forEach((k) => k.hide());
  const view = new GameView(b, cards), thinker = new Thinker(), e = loadSettings();
  let game = null, lastOptions = null;
  view.tempo = e.tempo || "normal"; sound.setMuted(!!e.muted);
  addEventListener("pointerdown", () => sound.wake(), { capture: true });

  const inGame = view.everyFrame.bind(view);
  let first = true;
  b.onFrame = (dt) => {
    if (document.body.dataset.screen !== "start") return inGame(dt);
    // fan of cards behind the start sheet
    const sheet = $("start").getBoundingClientRect(), isWide = innerWidth > innerHeight * 1.1, available = isWide ? sheet.left : innerWidth;
    const width = Math.min(available * 0.25, innerHeight * 0.28, 210), top = isWide ? innerHeight * 0.62 + width * 0.6 : sheet.top;
    FAN_CARDS.forEach((id, i) => {
      const u = i - 2, k = cards[id], y = top - width * 0.6 + u * u * width * 0.09 + Math.sin(b.time * 1.2 + i) * 3;
      const z = b.inFrontOfCamera((available / 2 + u * width * 0.72) / innerWidth * 2 - 1, 1 - y / innerHeight * 2, 6.4 - i * 0.05);
      z.q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -u * 0.12));
      const f = first ? 1 : 1 - Math.exp(-dt * 9), s = z.viewWidth * width / innerWidth;
      k.show(); k.g.position.lerp(z.p, f); k.g.quaternion.slerp(z.q, f); k.g.scale.setScalar(k.g.scale.x + (s - k.g.scale.x) * f); k.bend(0.08);
    });
    first = false;
  };

  function enterGame() { cards.forEach((k) => k.hide()); game = new LocalGame(view, thinker); setScreen("game"); }
  const begin = (o) => { sound.wake(); lastOptions = o; enterGame(); game.begin(o); };
  const network = new Network({
    view, thinker, redraw: () => start.show(), showStart: () => toStart(),
    showGame: () => { game?.leave(); game = null; cards.forEach((k) => k.hide()); setScreen("game"); },
  });
  const start = new Start({ network, begin, resume: (s) => { sound.wake(); lastOptions = { gameLength: start.gameLength, hookRule: s.S.hookRule, players: s.S.players.map(({ name, type, level }) => ({ name, type, level })) }; enterGame(); game.resumeGame(s); } });
  function toStart() { game?.leave(); game = null; first = true; start.show(); setScreen("start"); b.moveCamera("start", 0.9); }
  view.onQuit = (w) => { if (network.game) { if (w === "again") network.toRoom(); else network.leave(); } else if (w === "again") { game.leave(); begin(lastOptions); } else toStart(); };
  $("menu").onclick = () => openMenu({
    S: () => (network.game || game).S, tempo: view.tempo, network: !!network.game, quit: () => (network.game ? network.leave() : toStart()),
    onTempo: (t) => { view.tempo = t; b.tempo = 1 / view.factor; saveSettings({ tempo: t }); }, onSound: (s) => { sound.setMuted(s); saveSettings({ muted: s }); },
  });

  let timer;
  addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => { b.resize(); view.resize(); }, 60); });
  report("cards", 0.5); await yieldToPaint();
  // Draw once invisibly: the first time takes long and is still part of loading
  start.show(); b.moveCamera("start", 0); b.updateCamera(); cards[0].show(); b.renderer.render(b.scene, b.camera);
  report("cards"); await yieldToPaint();
  setScreen("start"); b.startLoop();
  // page reloaded: back into the room
  if (server() && network.invite && network.invite === network.remembered?.code) network.joinRoom(network.invite);
  window.Chefetage = { b, view, cards, start, toStart, network, get game() { return network.game || game; } }; // for testing in the console
}
