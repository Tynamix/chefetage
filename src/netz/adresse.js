// Adresse des Servers bei Cloudflare, zum Beispiel "https://chefetage.beispiel.workers.dev".
// Solange sie leer ist, bietet das Startbild kein Internetspiel an.
const SERVER = "";
export const server = () => globalThis.CHEFETAGE_SERVER ?? SERVER; // Tests setzen ihre eigene
