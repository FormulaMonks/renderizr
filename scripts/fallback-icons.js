/**
 * The notices of the views whose elements draw a fallback icon (ADR 34),
 * for the build, `pnpm dev`, edit mode and `renderizr export` to print once
 * per view. The engine decides which elements those are, so this asks the
 * export's bundle of it (`export/engine.js`), and only when some deployment
 * view asks for a provider style: no other view draws a fallback icon, so
 * no other build loads the export.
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
