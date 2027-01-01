# Chefetage

Stichspiel mit Prognosen (Regeln wie bei Wizard) in einem Büro der 60er Jahre, 3D im Browser, 3 bis 6 Spieler an einem Gerät oder übers Internet, Computer spielen mit.

- Kein Build-Schritt: `index.html` über einen beliebigen Webserver ausliefern.
- `src/regeln` Spielregeln ohne Anzeige, `src/ki` Computer-Gegner, `src/szene` 3D-Bühne, `src/ui` Bedienung, `src/partie.js` Ablauf. `src/laden.js` startet alles und zeigt den Ladebalken.
- `src/fremd/three.js` ist ein eigenes, kleines Bündel von three.js. Fehlt etwas: in `werkzeug/three-teile.js` ergänzen und `sh werkzeug/three-buendeln.sh`.
- Kartenbilder liegen in `werkzeug/bilder` (erzeugt mit Nano Banana 3). `pw werkzeug/karten-atlas.cjs` baut daraus `assets/karten.webp`.

## Internetspiel

- `server/` läuft bei Cloudflare (Workers und Durable Objects, kostenloser Tarif): `raum.js` ist die Logik ohne Cloudflare, `index.js` die Hülle. Einstellungen in `wrangler.jsonc`.
- Der Server mischt, prüft jeden Zug und schickt jedem Handy nur die eigenen Karten. Er benutzt dieselben Regeln aus `src/regeln`.
- `src/netz` ist die Seite am Handy. Die Adresse des Servers steht in `src/netz/adresse.js`. Ist sie leer, gibt es kein Internetspiel.
- Für Computer-Gegner rechnet eines der Handys, denn dafür reicht die Rechenzeit im kostenlosen Tarif nicht.
- Einrichten: im Cloudflare-Dashboard unter Workers & Pages dieses Repo verbinden, Name `chefetage`. Danach stellt jeder Merge auf `main` den Server neu bereit.

## Prüfen

- `npm test`: Regeln und Computer-Gegner
- `pw werkzeug/bilanz.cjs [bild.png]`: sind auf allen Bildschirmgrößen alle Säulen der Bilanz ganz zu sehen?
- `pw werkzeug/durchspielen.cjs [spieler] [menschen] [kurz|mittel|voll]`: ganze Partie im Browser mit echten Tipps
- `pw werkzeug/vormerken.cjs`: Karte schon vor dem eigenen Zug wählen und zurückstecken
- `node werkzeug/netztest.cjs`: Partien übers Netz gegen den echten Server, ohne Anzeige. Braucht `wrangler` in einem eigenen Ordner, siehe `werkzeug/server.cjs`
- `pw werkzeug/netzspiel.cjs [menschen] [computer] [kurz|mittel|voll] [bild.png]`: mehrere Handys im Browser übers Netz
- `pw werkzeug/schilder.cjs 360 673`: verdeckt ein Namensschild eine Karte?
- `node werkzeug/turnier.mjs`: Stärke der Computer-Gegner

## Vorschau

`sh werkzeug/vorschau.sh` kopiert den Stand in die Vorschau. Bei Änderungen an CSS oder JS `?v=N` in `index.html` erhöhen.
