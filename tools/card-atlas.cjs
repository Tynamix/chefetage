// Recreates assets/cards.webp. Run in the project folder: pw tools/card-atlas.cjs [preview.png card card …]
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, "..");
const mimeTypes = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const srv = http.createServer((q, s) => fs.readFile(path.join(root, new URL(q.url, "http://x").pathname), (e, b) => { s.writeHead(e ? 404 : 200, { "content-type": mimeTypes[path.extname(q.url)] || "application/octet-stream" }); s.end(b || ""); }));
srv.listen(0, "127.0.0.1", async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1600, height: 620 } });
    p.on("pageerror", (e) => console.log("ERROR", e.message));
    await p.goto(`http://127.0.0.1:${srv.address().port}/tools/card-atlas.html`);
    await p.waitForFunction(() => window.done, null, { timeout: 80000 });
    const d = Buffer.from((await p.evaluate(() => window.done)).split(",")[1], "base64");
    fs.writeFileSync(path.join(root, "assets/cards.webp"), d);
    console.log("cards.webp", Math.round(d.length / 1024), "KB, missing images:", await p.evaluate(() => window.missingImages));
    const [preview, ...cards] = process.argv.slice(2);
    if (preview) {
      await p.evaluate((ks) => {
        const c = document.getElementById("c"), z = document.createElement("canvas"), perRow = Math.min(10, ks.length), m = ks.length > 10 ? 0.5 : 1;
        z.width = perRow * 400 * m; z.height = Math.ceil(ks.length / perRow) * 600 * m;
        const g = z.getContext("2d"); g.fillStyle = "#6b4a30"; g.fillRect(0, 0, z.width, z.height); g.imageSmoothingQuality = "high";
        ks.forEach((k, i) => g.drawImage(c, (k % 10) * 384, Math.floor(k / 10) * 576, 384, 576, ((i % perRow) * 400 + 8) * m, (Math.floor(i / perRow) * 600 + 12) * m, 384 * m, 576 * m));
        c.remove(); z.id = "z"; document.body.append(z);
      }, cards.map(Number));
      await (await p.$("#z")).screenshot({ path: preview });
    }
  } finally { await b.close(); srv.close(); }
});
