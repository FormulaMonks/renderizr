/**
 * Fallback-icon notices (ADR 34), asked of the export's bundle and only
 * when a deployment view asks for a provider style, the one view that draws them.
 */

import { parseViewStyle, STYLE_PROPERTY } from "../src/model/view-style.js";

/** Whether any deployment view of `workspace` names a known provider style. */
const hasProviderView = (workspace) =>
    (workspace.views?.deploymentViews ?? []).some(
        (view) =>
            parseViewStyle(view?.properties?.[STYLE_PROPERTY]).names.length > 0,
    );

/**
 * Each view of `workspace` with elements that draw a fallback icon, as one
 * notice naming them. Read it once the themes and icons are folded in.
 *
 * @param {Record<string, any>} workspace
 * @returns {Promise<string[]>}
 */
export async function fallbackIconNotices(workspace) {
    if (!hasProviderView(workspace)) return [];
    const { loadExportEngine } = await import("./export/engine.js");
    const engine = await loadExportEngine();
    return engine.fallbackIconNotices(new engine.WorkspaceModel(workspace));
}
