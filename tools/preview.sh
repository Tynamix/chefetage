#!/bin/sh
# Copies the finished files to the preview
set -e
P=$(cd "$(dirname "$0")/.." && pwd); Z="$P/../preview/chefetage"
mkdir -p "$Z"
for o in css src assets; do rm -rf "$Z/$o"; cp -r "$P/$o" "$Z/$o"; done
cp "$P/index.html" "$Z/"
# Every file gets the timestamp as its version so that no browser mixes old and new parts
V=$(date +%s)
find "$Z/src" -name '*.js' ! -path '*/vendor/*' -exec sed -i -E "s#(from \"|import\(\"|new URL\(\")(\.[^\"?]+\.(js|webp))\"#\1\2?v=$V\"#g" {} +
sed -i -E "s#\?v=[0-9]+#?v=$V#g" "$Z/index.html"
