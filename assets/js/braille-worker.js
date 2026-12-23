/* reads the photo on another thread, so the lamp never stutters */
import { read } from "./braille-core.js";
onmessage = ({ data: d }) => postMessage({ id: d.id, r: read(d.grey, d.mask, d.w, d.h, d.gap) });
