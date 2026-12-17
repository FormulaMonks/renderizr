/**
 * The diagram card (glossary), plain HTML so it works in every documentation
 * scope and build. Phrasing content only, so it sits in a paragraph or list item.
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { searchOf } from "../../src/model/documentation-scopes.js";
import { CLASSES } from "../../src/model/documentation-classes.js";
import { escapeHtml } from "./html-entities.js";

const require = createRequire(import.meta.url);

const DIAGRAM_ICON = readFileSync(
    require.resolve("bootstrap-icons/icons/diagram-3.svg"),
    "utf8",
)
    .trim()
    .replace(/^<svg /, '<svg aria-hidden="true" focusable="false" ')
    .replace(/\n\s*/g, " ");

/**
 * @param {string} key
 * @param {{ perspective?: string | null }} [options]
 * @returns {string}
 */
export const viewAddress = (key, { perspective = null } = {}) =>
    `#/?${searchOf({ page: "diagrams", view: key, ...(perspective ? { perspective } : {}) })}`;

/**
 * @param {{ type: string, title: string, address: string }} diagram
 * @returns {string}
 */
export function diagramCard({ type, title, address }) {
    return [
        `<a class="${CLASSES.diagramCard}" href="${escapeHtml(address)}">`,
        `<span class="${CLASSES.diagramCardIcon}">${DIAGRAM_ICON}</span>`,
        `<span class="${CLASSES.diagramCardText}">`,
        `<span class="${CLASSES.diagramCardType}">${escapeHtml(type)}</span>`,
        `<span class="${CLASSES.diagramCardTitle}">${escapeHtml(title)}</span>`,
        "</span>",
        `<span class="${CLASSES.diagramCardOpen}">Open in diagrams</span>`,
        "</a>",
    ].join("");
}

/**
 * The note in a card's place when there is no diagram to open. The caller
 * escapes `html`.
 *
 * @param {string} html
 * @returns {string}
 */
export const diagramNote = (html) =>
    `<span class="${CLASSES.diagramNote}" role="note">${html}</span>`;
