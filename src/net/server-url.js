// Address of the server at Cloudflare. If it is empty, the start screen offers no online game.
const SERVER = "https://chefetage.romanumfrage.workers.dev";
export const server = () => globalThis.CHEFETAGE_SERVER ?? SERVER; // tests set their own
