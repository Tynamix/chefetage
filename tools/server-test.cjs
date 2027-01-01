// Plays over the network against the real server, without display: node tools/server-test.cjs
// Against the server on the internet: SERVER_URL=https://… node tools/server-test.cjs
const assert = require("node:assert/strict"), path = require("path"), { pathToFileURL } = require("url");
const { startServer } = require("./server.cjs"), l = (f) => import(pathToFileURL(path.join(__dirname, "..", f)).href);
const ORIGIN = process.env.SERVER_URL ? "https://chefetage.gh.implement.software" : "https://allowed.test", wait = (ms) => new Promise((f) => setTimeout(f, ms));
(async () => {
  const { fillHands, applyServerMove } = await l("src/net/mirror.js"), { think, observe } = await l("src/ai/opponent.js"), { collectTrick } = await l("src/rules/game.js");
  const s = process.env.SERVER_URL ? { address: process.env.SERVER_URL, stop() {} } : await startServer(), wsUrl = s.address.replace("http", "ws");
  const connectTo = (path, headers = { Origin: ORIGIN }) => new Promise((f) => { const w = new WebSocket(wsUrl + path, { headers }); w.onopen = () => f(w); w.onerror = () => f(null); });
  class Phone {
    constructor(name) { this.name = name; this.token = "secret-token-" + name; this.errors = []; this.moves = 0; }
    async connect(path) {
      const w = this.w = await connectTo(path); assert.ok(w, "connection");
      w.onmessage = ({ data }) => { if (data !== "pong") this.receive(JSON.parse(data)); else this.pong = true; }; w.onclose = (e) => { if (this.w === w) this.closed = e.code; };
      this.say({ t: "hello", token: this.token, name: this.name }); return this;
    }
    say(m) { this.w?.send(JSON.stringify(m)); }
    receive(m) {
      if (m.t === "room") this.room = m; if (m.t === "error") this.errors.push(m.kind);
      if (m.t === "state") { this.S = fillHands(m.S); this.num = m.num; this.me = m.me; if (m.forced) this.forced = true; }
      if (m.t === "move") { assert.equal(m.num, this.num + 1); assert.ok(applyServerMove(this.S, m.answer).ok); this.num++; if (this.S.phase === "trick") collectTrick(this.S); }
      if (m.t === "compute") return this.say({ t: "computed", num: m.num, answer: think(m.v) });
      if (m.t !== "state" && m.t !== "move" || this.muted) return;
      if (this.S.phase === "scoring") this.say({ t: "continue" });
      else if (this.S.phase !== "ended" && this.S.turn === this.me) { this.moves++; this.say({ t: "move", num: this.num + 1, answer: think({ ...observe(this.S), level: "easy" }) }); }
    }
  }
  const until = async (f, what) => { for (let i = 0; i < 1600; i++) { if (f()) return; await wait(25); } throw new Error("Takes too long: " + what); };
  try {
    assert.equal(await connectTo("/new", { Origin: "https://foreign.test" }), null, "foreign site rejected"); assert.equal(await connectTo("/new", {}), null);
    assert.equal(await (await fetch(s.address)).text(), "Chefetage: the server is running.");
    const wrong = await new Phone("Kim").connect("/room/ZZZZZ"); await until(() => wrong.closed, "unknown room"); assert.deepEqual([wrong.errors, wrong.closed], [["unknown"], 4004]);
    const kim = await new Phone("Kim").connect("/new"); await until(() => kim.room, "room"); const { code } = kim.room; assert.match(code, /^[A-Z]{5}$/);
    const alex = await new Phone("Alex").connect("/room/" + code.toLowerCase()), toni = await new Phone("Toni").connect("/room/" + code);
    await until(() => kim.room.seats.length === 3, "everyone is here"); kim.say({ t: "computer" }); await until(() => alex.room.seats.length === 4, "computer");
    kim.w.send("ping"); await until(() => kim.pong, "sign of life"); kim.w.send("not json"); kim.w.send("x".repeat(5000));
    const t = Date.now(); kim.say({ t: "start", gameLength: "medium" });
    await until(() => kim.S?.round === 3, "round 3"); toni.muted = true; toni.w.close();
    await until(() => kim.room.seats[2].online === false, "absence"); await wait(500); const num = kim.num; await wait(300); assert.equal(kim.num, num, "waits for Toni"); toni.muted = false;
    const late = await new Phone("New").connect("/room/" + code); await until(() => late.errors.length, "too late"); assert.deepEqual(late.errors, ["running"]);
    await toni.connect("/room/" + code); await until(() => kim.S.round >= 5, "goes on");
    const old = alex.w; const second = new Phone("Alex"); alex.w = null; await second.connect("/room/" + code); await until(() => old.readyState === 3, "old window closed");
    for (const h of [kim, second, toni]) h.done = () => h.S.phase === "ended"; await until(() => [kim, second, toni].every((h) => h.done()), "end");
    assert.ok(alex.errors.includes("elsewhere")); assert.deepEqual(kim.S.players.map((x) => x.score), toni.S.players.map((x) => x.score)); assert.ok(![kim, toni].some((h) => h.forced));
    console.log("Game of 10 rounds in", Date.now() - t, "ms, moves", kim.num);
    await until(() => !kim.room.running, "lobby"); for (const h of [kim, second, toni]) h.say({ t: "bye" }); await until(() => kim.closed && second.closed && toni.closed, "goodbye");
    const gone = await new Phone("Kim").connect("/room/" + code); await until(() => gone.closed, "room deleted"); assert.deepEqual(gone.errors, ["unknown"]);
    console.log("All good");
  } finally { await s.stop(); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
