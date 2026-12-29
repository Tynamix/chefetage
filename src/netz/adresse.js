// Adresse des Servers bei Cloudflare. Ist sie leer, bietet das Startbild kein Internetspiel an.
const SERVER = "https://chefetage.romanumfrage.workers.dev";
export const server = () => globalThis.CHEFETAGE_SERVER ?? SERVER; // Tests setzen ihre eigene
