/**
 * Installs the Vite-shaped module hooks and the DOM, then imports `src/` through `importSrc`.
 * Import it before anything under `src/`.
 */

import { register } from "node:module";
import { test } from "node:test";
import { installDOM } from "./dom.js";

register("./vite-hooks.js", import.meta.url);

/** Extension optional. */
export const importSrc = (path) =>
    import(new URL(`../../src/${path}`, import.meta.url).href);

export const srcTest = test;

/** Here rather than in each test, because `src/` modules read `window` as they evaluate. */
export const dom = installDOM();

/** Compiles edit mode in or out (ADR 15); a test of edit mode sets it to true. */
globalThis.__RENDERIZR_EDIT_MODE__ ??= false;

globalThis.__RENDERIZR_PRIMARY_COLOR__ ??= null;

/**
 * A detached `<div>`, whose `html` strips the `.markdown-renderer` wrapper and
 * whose `listeners` exposes its click handlers.
 */
export function stubElement() {
    const element = dom.document.createElement("div");

    Object.defineProperties(element, {
        listeners: {
            get() {
                return this.listenersFor("click");
            },
        },
        html: {
            get() {
                const wrapper = this.querySelector(".markdown-renderer");
                return (wrapper?.innerHTML ?? this.innerHTML).trim();
            },
        },
    });

    return element;
}
