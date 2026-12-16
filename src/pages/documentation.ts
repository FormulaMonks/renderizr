/**
 * The documentation and decision pages behind one dynamic import, so the bundler
 * emits one chunk for them: `renderizr-docs.js` under `--artifact`.
 */
export { default as DecisionsPage } from "./adrs";
export { default as DocsPage } from "./docs";
