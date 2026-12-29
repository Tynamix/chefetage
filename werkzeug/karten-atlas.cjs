// Erzeugt assets/karten.webp neu. Aufruf im Projektordner: pw werkzeug/karten-atlas.cjs [vorschau.png karte karte …]
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, "..");
const typ = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const srv = http.createServer((q, s) => fs.readFile(path.join(root, new URL(q.url, "http://x").pathname), (e, b) => { s.writeHead(e ? 404 : 200, { "content-type": typ[path.extname(q.url)] || "application/octet-stream" }); s.end(b || ""); }));
srv.listen(0, "127.0.0.1", async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1600, height: 620 } });
    p.on("pageerror", (e) => console.log("FEHLER", e.message));
    await p.goto(`http://127.0.0.1:${srv.address().port}/werkzeug/karten-atlas.html`);
    await p.waitForFunction(() => window.fertig, null, { timeout: 80000 });
    const d = Buffer.from((await p.evaluate(() => window.fertig)).split(",")[1], "base64");
    fs.writeFileSync(path.join(root, "assets/karten.webp"), d);
    console.log("karten.webp", Math.round(d.length / 1024), "KB, Bilder fehlen:", await p.evaluate(() => window.fehlend));
    const [bild, ...karten] = process.argv.slice(2);
    if (bild) {
      await p.evaluate((ks) => {
        const c = document.getElementById("c"), z = document.createElement("canvas"), je = Math.min(10, ks.length), m = ks.length > 10 ? 0.5 : 1;
        z.width = je * 400 * m; z.height = Math.ceil(ks.length / je) * 600 * m;
        const g = z.getContext("2d"); g.fillStyle = "#6b4a30"; g.fillRect(0, 0, z.width, z.height); g.imageSmoothingQuality = "high";
        ks.forEach((k, i) => g.drawImage(c, (k % 10) * 384, Math.floor(k / 10) * 576, 384, 576, ((i % je) * 400 + 8) * m, (Math.floor(i / je) * 600 + 12) * m, 384 * m, 576 * m));
        c.remove(); z.id = "z"; document.body.append(z);
      }, karten.map(Number));
      await (await p.$("#z")).screenshot({ path: bild });
    }
  } finally { await b.close(); srv.close(); }
});
