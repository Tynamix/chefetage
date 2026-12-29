// Merkt sich Einstellungen und das laufende Spiel auf diesem Gerät. Ohne Speicher (privater Modus) geht es auch.
const lies = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const schreibe = (k, w) => { try { if (w === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(w)); } catch { /* dann eben nicht */ } };

export const ladeEinstellungen = () => lies("chefetage-einstellungen") || {};
export const merkeEinstellungen = (e) => schreibe("chefetage-einstellungen", { ...ladeEinstellungen(), ...e });
export function ladeSpiel() { const s = lies("chefetage-spiel"); return s && s.S && s.S.version === 1 ? s : null; }
/** Raum im Internetspiel. Nach einem Tag gibt es ihn auf dem Server nicht mehr. */
export function ladeRaum() { const r = lies("chefetage-raum"); return r && Date.now() - r.zeit < 24 * 3600e3 ? r : null; }
export const merkeRaum = (r) => schreibe("chefetage-raum", r);
export const merkeSpiel = (s) => schreibe("chefetage-spiel", s);
