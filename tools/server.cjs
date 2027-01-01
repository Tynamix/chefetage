// Starts the server of the online game locally in the real Cloudflare runtime.
// Needs wrangler in a folder outside the project: WORKBENCH=<folder with node_modules>
const path = require("path"), { createRequire } = require("module");
exports.startServer = async (o = {}) => {
  const load = createRequire(path.resolve(process.env.WORKBENCH || path.join(__dirname, "../../../.workbench"), "x.js"));
  const { Miniflare, convertV4MiniflareOptions } = load("miniflare"), r = await load("esbuild").build({ entryPoints: [path.join(__dirname, "../server/index.js")], bundle: true, format: "esm", write: false, external: ["cloudflare:workers"] });
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: r.outputFiles[0].text, compatibilityDate: "2026-12-01", host: "127.0.0.1", port: 0,
    durableObjects: { ROOM: { className: "GameRoom", useSQLite: true } }, bindings: { ALLOWED_ORIGINS: "https://allowed.test" }, ...o,
  }));
  const url = await mf.ready;
  return { address: url.origin, stop: () => mf.dispose(), mf };
};
