// Startet den Server fürs Internetspiel hier in der echten Cloudflare-Laufzeit.
// Braucht wrangler in einem Ordner außerhalb des Projekts: WERKBANK=<ordner mit node_modules>
const path = require("path"), { createRequire } = require("module");
exports.starteServer = async (o = {}) => {
  const lade = createRequire(path.resolve(process.env.WERKBANK || path.join(__dirname, "../../../.werkbank"), "x.js"));
  const { Miniflare, convertV4MiniflareOptions } = lade("miniflare"), r = await lade("esbuild").build({ entryPoints: [path.join(__dirname, "../server/index.js")], bundle: true, format: "esm", write: false, external: ["cloudflare:workers"] });
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: r.outputFiles[0].text, compatibilityDate: "2026-12-01", host: "127.0.0.1", port: 0,
    durableObjects: { RAUM: { className: "Spielraum", useSQLite: true } }, bindings: { ERLAUBT: "https://erlaubt.test" }, ...o,
  }));
  const url = await mf.ready;
  return { adresse: url.origin, stoppe: () => mf.dispose(), mf };
};
