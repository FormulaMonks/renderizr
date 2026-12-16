/**
 * Names an export's file. Plain JavaScript, so the CLI in `scripts/` runs
 * the same rule as the toolbar.
 */

import { slugOf } from "../model/slug.js";

/**
 * @param {string} text
 * @returns {string}
 */
function kebab(text) {
    return text
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
        .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

/**
 * `<workspace>-<view key>[-<perspective>][-step-N][-dark].<ext>`, with the
 * perspective as its slug (ADR 30).
 *
 * @param {import("./export-name").ExportedView} exported
 * @returns {string}
 */
export function exportFileName(exported) {
    const { workspace, view, perspective, step, scheme, format } = exported;
    const parts = [kebab(workspace) || "workspace", kebab(view)];
    const perspectiveSlug = perspective ? slugOf(perspective) : "";
    if (perspectiveSlug) parts.push(perspectiveSlug);
    if (step !== null && step !== undefined) parts.push(`step-${step}`);
    if (scheme === "dark") parts.push("dark");
    return `${parts.join("-")}.${format}`;
}
