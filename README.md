# Chefetage

Trick-taking game with bids (rules as in Wizard) in a 1960s office, 3D in the browser, 3 to 6 players on one device or over the internet, computers play along.

- No build step: serve `index.html` from any web server.
- `src/rules` game rules without display, `src/ai` computer players, `src/scene` 3D stage, `src/ui` controls, `src/local-game.js` flow of a local game. `src/loader.js` starts everything and shows the progress bar.
- `src/vendor/three.js` is a small bundle of three.js of our own. If something is missing: add it to `tools/three-parts.js` and run `sh tools/bundle-three.sh`.
- The card images are in `tools/images` (made with Nano Banana 3). `pw tools/card-atlas.cjs` turns them into `assets/cards.webp`.
- Code, file names, comments and docs are in English, everything players see is in German. See `CLAUDE.md`.

## Online game

- `server/` runs at Cloudflare (Workers and Durable Objects, free plan): `room.js` is the logic without Cloudflare, `index.js` the shell. Settings are in `wrangler.jsonc`.
- The server shuffles, checks every move and sends every phone only its own cards. It uses the same rules from `src/rules`.
- `src/net` is the phone's side. The address of the server is in `src/net/server-url.js`. If it is empty, there is no online game.
- One of the phones computes the moves of the computer players, because the computing time of the free plan is not enough for that.
- Setup: in the Cloudflare dashboard under Workers & Pages, connect this repo with the name `chefetage`. From then on every merge to `main` deploys the server.

## Checks

- `npm test`: rules, computer players, rooms of the online game, old saved games
- `pw tools/standings.cjs [image.png]`: are all bars of the standings fully visible on all screen sizes?
- `pw tools/playthrough.cjs [players] [humans] [short|medium|full]`: a whole game in the browser with real taps
- `pw tools/preselect.cjs`: choose a card before the own turn and put it back
- `node tools/server-test.cjs`: games over the network against the real server, without display. Needs `wrangler` in a folder of its own, see `tools/server.cjs`
- `pw tools/online-playthrough.cjs [humans] [computers] [short|medium|full] [image.png]`: several phones in the browser over the network
- `pw tools/label-overlap.cjs 360 673`: does a name label cover a card?
- `node tools/tournament.mjs`: strength of the computer players

## Preview

`sh tools/preview.sh` copies the current state to the preview. When CSS or JS changes, raise `?v=N` in `index.html`.
