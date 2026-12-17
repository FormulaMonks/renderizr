/**
 * The application's history singleton, imported after `./dom.js` because `history/hash`
 * reads `document.defaultView` as it evaluates. Tests import this, never `history/hash.js`.
 */

import "./dom.js";

export { default } from "history/hash.js";
