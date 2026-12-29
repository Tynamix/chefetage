/** Baut ein Element. Texte landen immer als Text im Dokument, nie als HTML. */
export function el(name, attribute = {}, ...kinder) {
  const e = document.createElement(name);
  for (const [k, w] of Object.entries(attribute)) {
    if (k.startsWith("on")) e[k] = w;
    else if (w === true) e.setAttribute(k, "");
    else if (w !== false && w != null) e.setAttribute(k, w);
  }
  e.append(...kinder.flat(Infinity).filter((k) => k != null && k !== false));
  return e;
}
export const $ = (id) => document.getElementById(id);

const FORM = {
  0: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3.8a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8Zm-5 8.7a2.4 2.4 0 1 1 4.2 2.4A2.4 2.4 0 0 1 7 14.500Zm5.900.8a2.400 2.400 0 1 1 4.700-.8 2.400 2.400 0 0 1-4.700.8Z"/>',
  1: '<path d="M8 7V5.200C8 4 9 3 10.200 3h3.600C15 3 16 4 16 5.200V7h-2V5h-4v2ZM2 9a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v3.500h-8V11h-4v1.500H2ZM2 14h8v1.500h4V14h8v4.500a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"/>',
  2: '<path d="M2 9h5l11-6v16L8.500 14.500 10 21H6.500L5 14.500H2ZM19.500 7.500a4.500 4.500 0 0 1 0 7Z"/>',
  3: '<path fill-rule="evenodd" d="M6 1.500h12A2 2 0 0 1 20 3.500v17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-17a2 2 0 0 1 2-2Zm.800 2.800v4.400h10.400V4.300ZM6.800 11v2.600h2.700V11Zm3.900 0v2.600h2.700V11Zm3.900 0v2.600h2.700V11Zm-7.800 5v2.600h2.700V16Zm3.900 0v2.600h2.700V16Zm3.900 0v2.600h2.700V16Z"/>',
  kaffee: '<path d="M3 9h14v1h1.500a3.500 3.500 0 0 1 0 7H16a6 6 0 0 1-5 3H9a6 6 0 0 1-6-6Zm14 3v3h1.300a1.500 1.500 0 0 0 0-3ZM6 2h2v5H6Zm3.500 0h2v5h-2ZM13 2h2v5h-2Z"/>',
  keiner: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3a7 7 0 0 1 4.100 1.300L6.300 16.100A7 7 0 0 1 12 5Zm5.700 2.900A7 7 0 0 1 7.900 17.700Z"/>',
};
/** Zeichen einer Abteilung als kleines Bild. Fester Inhalt, keine fremden Texte. */
export function zeichen(art) {
  const s = el("span", { class: "zeichen", "data-art": art, "aria-hidden": "true" });
  s.innerHTML = `<svg viewBox="0 0 24 24">${FORM[art]}</svg>`;
  return s;
}
