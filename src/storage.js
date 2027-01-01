// Remembers settings and the current game on this device. Works without storage (private mode), too.
import { migrate } from "./legacy-storage.js";

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, w) => { try { if (w === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(w)); } catch { /* so be it */ } };
try { migrate(localStorage); } catch { /* no storage */ }

export const loadSettings = () => read("chefetage-settings") || {};
export const saveSettings = (e) => write("chefetage-settings", { ...loadSettings(), ...e });
export function loadGame() { const s = read("chefetage-game"); return s && s.S && s.S.version === 1 ? s : null; }
/** Room of the online game. After a day it no longer exists on the server. */
export function loadRoom() { const r = read("chefetage-room"); return r && Date.now() - r.time < 24 * 3600e3 ? r : null; }
export const saveRoom = (r) => write("chefetage-room", r);
export const saveGame = (s) => write("chefetage-game", s);
