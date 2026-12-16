/**
 * Writes the engine report into a JSON script element that `--dump-dom` carries
 * out (spec 15.1). Only `RENDERIZR_ENGINE_REPORT=1` builds call these.
 */

import type { EngineReport } from "./report";

export const REPORT_ID = "engine-report";

/** Escapes `<` so no name in the workspace can close the element early. */
export function writeReport(document: Document, report: EngineReport) {
    let script = document.getElementById(REPORT_ID);
    if (!script) {
        script = document.createElement("script");
        script.setAttribute("id", REPORT_ID);
        script.setAttribute("type", "application/json");
        document.body.appendChild(script);
    }
    script.textContent = JSON.stringify(report).replace(/</g, "\\u003c");
}

export function removeReport(document: Document) {
    document.getElementById(REPORT_ID)?.remove();
}

/** Lets the export parity test draw an export with no toolbar button. */
export const EXPORT_HOOK = "renderizrExportView";

type Hooked = Record<typeof EXPORT_HOOK, unknown>;

export function exposeExport(target: object, exportView: unknown) {
    (target as Hooked)[EXPORT_HOOK] = exportView;
}

export function removeExport(target: object) {
    delete (target as Partial<Hooked>)[EXPORT_HOOK];
}
