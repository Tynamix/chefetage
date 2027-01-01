// Runs in its own thread so that the frames do not stutter while thinking.
import { think } from "./opponent.js";
self.onmessage = ({ data: { num, v } }) => self.postMessage({ num, answer: think(v) });
