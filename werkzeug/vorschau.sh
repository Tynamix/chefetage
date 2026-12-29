#!/bin/sh
# Kopiert die fertigen Dateien in die Vorschau
set -e
P=$(cd "$(dirname "$0")/.." && pwd); Z="$P/../preview/chefetage"
mkdir -p "$Z"
for o in css src assets; do rm -rf "$Z/$o"; cp -r "$P/$o" "$Z/$o"; done
cp "$P/index.html" "$Z/"
# Jede Datei bekommt den Zeitstempel als Version, damit kein Browser alte und neue Teile mischt
V=$(date +%s)
find "$Z/src" -name '*.js' ! -path '*/fremd/*' -exec sed -i -E "s#(from \"|import\(\"|new URL\(\")(\.[^\"?]+\.(js|webp))\"#\1\2?v=$V\"#g" {} +
sed -i -E "s#\?v=[0-9]+#?v=$V#g" "$Z/index.html"
