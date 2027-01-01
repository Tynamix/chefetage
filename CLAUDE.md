# Rules for this repo

## Language

- **The code is completely English:** file and folder names, identifiers, string constants, CSS classes, IDs and variables, storage keys, network messages, comments, tests, output of the tools, README.
- **Everything players see or hear stays German:** texts in the game, rules, buttons, messages, `aria-label`, names of cards, suits and computer players, and the page title and description in `index.html`.
- The only German words in code are data from older versions: `src/legacy-storage.js` and the renamed class in `wrangler.jsonc`.

Names for the game terms, so that they stay the same everywhere:

| In the game | In the code |
| --- | --- |
| Stich | trick |
| Trumpf | trump |
| Prognose, angesagt | bid |
| Abteilung (Farbe) | suit |
| Chef | boss |
| Kaffeemaschine | coffee |
| Geber | dealer |
| Bilanz | standings |
| Prognosen dürfen nicht aufgehen | hookRule |
