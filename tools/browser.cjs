// Helpers for tests in a real browser. Time only passes when the test advances it: without a graphics card anything else would be too slow.
const { chromium, devices } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const root = path.resolve(process.env.ROOT || path.join(__dirname, ".."));
const mimeTypes = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2" };
/** With `sheet` all images additionally end up side by side in one file. */
exports.withBrowser = async (action, sheet) => {
  const shots = [];
  const httpServer = http.createServer((q, s) => { let f = path.join(root, new URL(q.url, "http://x").pathname); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { "content-type": mimeTypes[path.extname(f)] || "application/octet-stream" }); s.end(b || ""); }); });
  await new Promise((f) => httpServer.listen(0, "127.0.0.1", f));
  const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), errors = [];
  const origin = `http://127.0.0.1:${httpServer.address().port}`;
  /** `server`: address for the online game, `fragment`: part after #, `context`: same phone as another page */
  const openPage = async ({ device = "Pixel 7", storage, server, fragment = "", context, ...o } = {}) => {
    const k = context || await b.newContext({ ...(device ? devices[device] : {}), deviceScaleFactor: 1, ...o }), p = await k.newPage();
    const f = (t) => { errors.push(t); console.log("ERROR", t); };
    p.on("pageerror", (e) => f(e.stack)); p.on("response", (r) => r.status() > 399 && !r.url().includes("favicon") && f(r.status() + " " + r.url()));
    p.on("console", (m) => ["error", "warning"].includes(m.type()) && !/favicon|GPU stall|404/.test(m.text()) && f(m.text().slice(0, 300)));
    if (server) await p.addInitScript((s) => { window.CHEFETAGE_SERVER = s; }, server);
    await p.addInitScript((sp) => {
      if (sp && !sessionStorage.seeded) { for (const k in sp) localStorage.setItem(k, JSON.stringify(sp[k])); sessionStorage.seeded = 1; }
      const timers = new Map(), realSetTimeout = window.setTimeout.bind(window); let now = 0, num = 1e6;
      window.setTimeout = (f, ms = 0) => { timers.set(++num, { f, t: now + ms / 1000 }); return num; }; window.clearTimeout = (n) => timers.delete(n);
      const tick = () => new Promise((f) => realSetTimeout(f, 0));
      window.advanceTime = async (s, until, draw = true) => {
        const { b } = window.Chefetage; let t = 0;
        for (; t < s; t += 1 / 30) {
          const o = window.Chefetage.network?.thinker.pending; while (o?.size) await tick();
          now += 1 / 30; for (const [n, u] of [...timers]) if (u.t <= now) { timers.delete(n); u.f(); }
          b.step(1 / 30); for (let i = 0; i < 8; i++) await null;
          if (until && until()) break;
        }
        if (draw) b.renderer.render(b.scene, b.camera); else b.scene.updateMatrixWorld();
        return t;
      };
      /** Until the next question to a human or the standings */
      window.ready = () => { const a = window.Chefetage.view; return !!a.pending || !document.getElementById("standings").hidden || !document.getElementById("cover").hidden; };
    }, storage);
    await p.goto(`${origin}/${fragment}`);
    await p.waitForFunction(() => window.Chefetage, null, { timeout: 40000 });
    await p.evaluate(() => window.Chefetage.b.renderer.setAnimationLoop(null));
    p.advanceTime = (s) => p.evaluate((s) => window.advanceTime(s), s);
    p.load = (st) => p.evaluate((s) => { const c = window.Chefetage; if (c.game) c.toStart(); c.start.resume(s); }, st["chefetage-game"]);
    p.untilReady = (s = 60) => p.evaluate((s) => window.advanceTime(s, window.ready), s);
    p.shot = async (n, s = 0.6) => { await p.advanceTime(s); await p.waitForTimeout(450); await p.advanceTime(0.04); shots.push(await p.screenshot(n.includes("/") ? { path: n } : {})); };
    return p;
  };
  try {
    await action(openPage, origin);
    if (sheet) {
      const p = await b.newPage({ viewport: { width: 1660, height: 400 } });
      await p.setContent(`<body style="margin:0;background:#555;display:flex;flex-wrap:wrap;gap:4px">${shots.map((x) => `<img src="data:image/png;base64,${x.toString("base64")}">`).join("")}`);
      await p.waitForFunction(() => [...document.images].every((x) => x.complete)); await p.screenshot({ path: sheet, fullPage: true });
    }
  } finally { await b.close(); httpServer.close(); }
  console.log(errors.length ? `${errors.length} errors` : "No errors in the browser"); if (errors.length) process.exitCode = 1;
};
