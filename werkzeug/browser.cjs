// Hilfen für Tests im echten Browser. Die Zeit läuft nur, wenn der Test sie weiterdreht: ohne Grafikkarte wäre alles andere zu langsam.
const { chromium, devices } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const wurzel = path.resolve(process.env.WURZEL || path.join(__dirname, ".."));
const arten = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2" };
/** Mit `blatt` landen alle Bilder zusätzlich nebeneinander in einer Datei. */
exports.mitBrowser = async (tu, blatt) => {
  const bilder = [];
  const dienst = http.createServer((q, s) => { let f = path.join(wurzel, new URL(q.url, "http://x").pathname); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { "content-type": arten[path.extname(f)] || "application/octet-stream" }); s.end(b || ""); }); });
  await new Promise((f) => dienst.listen(0, "127.0.0.1", f));
  const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), fehler = [];
  const herkunft = `http://127.0.0.1:${dienst.address().port}`;
  /** `server`: Adresse fürs Internetspiel, `anker`: Teil hinter #, `kontext`: gleiches Handy wie eine andere Seite */
  const seite = async ({ geraet = "Pixel 7", speicher, server, anker = "", kontext, ...o } = {}) => {
    const k = kontext || await b.newContext({ ...(geraet ? devices[geraet] : {}), deviceScaleFactor: 1, ...o }), p = await k.newPage();
    const f = (t) => { fehler.push(t); console.log("FEHLER", t); };
    p.on("pageerror", (e) => f(e.stack)); p.on("response", (r) => r.status() > 399 && !r.url().includes("favicon") && f(r.status() + " " + r.url()));
    p.on("console", (m) => ["error", "warning"].includes(m.type()) && !/favicon|GPU stall|404/.test(m.text()) && f(m.text().slice(0, 300)));
    if (server) await p.addInitScript((s) => { window.CHEFETAGE_SERVER = s; }, server);
    await p.addInitScript((sp) => {
      if (sp && !sessionStorage.da) { for (const k in sp) localStorage.setItem(k, JSON.stringify(sp[k])); sessionStorage.da = 1; }
      const uhren = new Map(), echt = window.setTimeout.bind(window); let jetzt = 0, nr = 1e6;
      window.setTimeout = (f, ms = 0) => { uhren.set(++nr, { f, t: jetzt + ms / 1000 }); return nr; }; window.clearTimeout = (n) => uhren.delete(n);
      const takt = () => new Promise((f) => echt(f, 0));
      window.vor = async (s, bis, malen = true) => {
        const { b } = window.Chefetage; let t = 0;
        for (; t < s; t += 1 / 30) {
          const o = window.Chefetage.netz?.denker.offen; while (o?.size) await takt();
          jetzt += 1 / 30; for (const [n, u] of [...uhren]) if (u.t <= jetzt) { uhren.delete(n); u.f(); }
          b.schritt(1 / 30); for (let i = 0; i < 8; i++) await null;
          if (bis && bis()) break;
        }
        if (malen) b.renderer.render(b.szene, b.kamera); else b.szene.updateMatrixWorld();
        return t;
      };
      /** Bis zur nächsten Frage an einen Menschen oder zur Bilanz */
      window.bereit = () => { const a = window.Chefetage.ansicht; return !!a.offen || !document.getElementById("bilanz").hidden || !document.getElementById("schutz").hidden; };
    }, speicher);
    await p.goto(`${herkunft}/${anker}`);
    await p.waitForFunction(() => window.Chefetage, null, { timeout: 40000 });
    await p.evaluate(() => window.Chefetage.b.renderer.setAnimationLoop(null));
    p.vor = (s) => p.evaluate((s) => window.vor(s), s);
    p.lade = (st) => p.evaluate((s) => { const c = window.Chefetage; if (c.partie) c.zumStart(); c.start.fortsetzen(s); }, st["chefetage-spiel"]);
    p.bisBereit = (s = 60) => p.evaluate((s) => window.vor(s, window.bereit), s);
    p.bild = async (n, s = 0.6) => { await p.vor(s); await p.waitForTimeout(450); await p.vor(0.04); bilder.push(await p.screenshot(n.includes("/") ? { path: n } : {})); };
    return p;
  };
  try {
    await tu(seite, herkunft);
    if (blatt) {
      const p = await b.newPage({ viewport: { width: 1660, height: 400 } });
      await p.setContent(`<body style="margin:0;background:#555;display:flex;flex-wrap:wrap;gap:4px">${bilder.map((x) => `<img src="data:image/png;base64,${x.toString("base64")}">`).join("")}`);
      await p.waitForFunction(() => [...document.images].every((x) => x.complete)); await p.screenshot({ path: blatt, fullPage: true });
    }
  } finally { await b.close(); dienst.close(); }
  console.log(fehler.length ? `${fehler.length} Fehler` : "Keine Fehler im Browser"); if (fehler.length) process.exitCode = 1;
};
