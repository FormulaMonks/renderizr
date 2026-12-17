/**
 * One view's export with no page around it, for `renderizr export` (ADR 32).
 * The CLI bundles it for Node, so nothing it reaches may touch the DOM.
 */

import {
    type ModelView,
    mermaidFontFamily,
    setMermaidPrimaryColor,
    storedCanvasOf,
    WorkspaceModel,
} from "../../model";
import type { MeasureText } from "../geometry/boundary";
import type { ColorScheme, Labels } from "../contract";
import { exportFrame } from "../geometry/canvas";
import { stepStateOf } from "./animation";
import { titleBlockText } from "./export-file";
import type { ExportedSvg } from "./export-svg";
import { exportSvg } from "./export-svg";
import { diagramFontFamily } from "./fonts";
import { buildGraph } from "./graph";
import { parseViewStyle, STYLE_PROPERTY } from "../../model/view-style.js";

export { setMermaidPrimaryColor, WorkspaceModel };
export { pngSize } from "./export-file";

export const EXPORT_LABELS: Labels = {
    descriptions: true,
    technologies: true,
    entitiesCollapsed: false,
};

export type ExportText = {
    measure: MeasureText;
    ascent: number;
    descent: number;
    /** Null names the fallback stack and embeds nothing, as without `--font`. */
    font: string | null;
    fontFaces: string;
};

export type ExportViewOptions = {
    scheme: ColorScheme;
    perspective?: string | null;
    text: ExportText;
    /** The date the title block falls back to without `lastModifiedDate`. */
    built: unknown;
    version: string | null;
};

export type ViewExport =
    | { kind: "svg"; exported: ExportedSvg; perspective: string | null }
    | { kind: "image" }
    | { kind: "error"; message: string };

export const exportableViews = (model: WorkspaceModel): ModelView[] =>
    model.getViews();

/** Exports view `key` the way the toolbar does at its full view (ADR 21). */
export function exportView(
    model: WorkspaceModel,
    workspace: Record<string, unknown>,
    key: string,
    options: ExportViewOptions,
    labels: Labels = EXPORT_LABELS,
): ViewExport {
    const view = model.findViewByKey(key);
    if (!view) throw new Error(`No view ${key}`);
    const { measure, ascent, descent, font, fontFaces } = options.text;
    const graph = buildGraph(
        model,
        key,
        options.scheme,
        labels,
        measure,
        undefined,
        options.perspective ?? null,
    );
    if (!graph) throw new Error(`No view ${key}`);
    if (graph.image) return { kind: "image" };
    if (graph.error) return { kind: "error", message: graph.error };
    const exported = exportSvg({
        graph,
        step: stepStateOf(graph, null),
        frame: exportFrame(storedCanvasOf(view), graph.bounds),
        titleBlock: titleBlockText(
            workspace,
            graph.title,
            view.description,
            options.built,
            options.version,
            graph.perspective,
        ),
        text: {
            measure,
            ascent,
            descent,
            // Names a Mermaid source's family, but measures in the run's font.
            family: diagramFontFamily(font, mermaidFontFamily(view.mermaid)),
            fontFaces: font ? fontFaces : "",
        },
    });
    return { kind: "svg", exported, perspective: graph.perspective ?? null };
}

/**
 * The fallback-icon notice of every view of `model` that has one (ADR 34),
 * for the build to print once per view.
 */
export function fallbackIconNotices(model: WorkspaceModel): string[] {
    return model.getViews().flatMap((view) => {
        const style = view.properties?.[STYLE_PROPERTY];
        if (view.type !== "Deployment" || !parseViewStyle(style).names.length)
            return [];
        const graph = buildGraph(model, view.key, "light", EXPORT_LABELS);
        return graph?.fallbackNotice ? [graph.fallbackNotice] : [];
    });
}
