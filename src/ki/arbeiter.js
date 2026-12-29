// Läuft in einem eigenen Thread, damit die Bilder beim Nachdenken nicht stocken.
import { denke } from "./gegner.js";
self.onmessage = ({ data: { nr, v } }) => self.postMessage({ nr, antwort: denke(v) });
