#!/bin/sh
# Holt three.js und esbuild in einen Wegwerfordner und schreibt src/fremd/three.js
set -e
P=$(cd "$(dirname "$0")/.." && pwd); D=$(mktemp -d); trap 'cd /; rm -rf "$D"' EXIT
cd "$D"; export npm_config_cache="$D/cache"
npm init -y >/dev/null; npm i --silent --no-audit --no-fund three@0.188.0 esbuild
cp "$P/werkzeug/three-teile.js" teile.js
npx esbuild teile.js --bundle --format=esm --minify --target=es2022 --legal-comments=eof --outfile="$P/src/fremd/three.js"
