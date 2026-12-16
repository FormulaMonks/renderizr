/**
 * Which views edit mode changes the layout of (spec 8): only those with a
 * stored layout of their own.
 */

import type { ModelView } from "./types";

export type NotEditableReason = "automaticLayout" | "filtered" | "image";

/**
 * Ignores `applied`: the engine lays an automatic view out on every render, so
 * a stored position would never show.
 */
export function whyNotEditable(view: ModelView): NotEditableReason | null {
    // Structurizr defines no layout data for a Mermaid diagram (ADR 17, 24).
    if (view.type === "Image" || view.type === "Mermaid") return "image";
    if (view.type === "Filtered") return "filtered";
    if (view.automaticLayout) return "automaticLayout";
    return null;
}

export const isEditable = (view: ModelView) => whyNotEditable(view) === null;
