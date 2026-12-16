/**
 * How a Mermaid diagram's nodes, edges and subgraphs are styled, as layers
 * merged from the least specific to the most (spec: Styling).
 */

import type { ResolvedMermaid } from "./mermaid";
import {
    type ElementStyle,
    explicitElementStyle,
    explicitRelationshipStyle,
    findElementStyle,
    findRelationshipStyle,
    findTaggedGroupStyle,
    type RelationshipStyle,
    shadeColor,
} from "./styles";
import type {
    ColorScheme,
    MermaidConfig,
    MermaidDiagram,
    MermaidEdge,
    MermaidNode,
    MermaidSequence,
    MermaidSource,
    MermaidSubgraph,
} from "./types";
import type { WorkspaceModel } from "./workspace";

export const MERMAID_NODE_TAGS = ["Element", "Mermaid"];
export const MERMAID_EDGE_TAGS = ["Relationship", "Mermaid"];
export const MERMAID_GROUP_TAGS = ["Group", "Mermaid"];

/**
 * Drawn 1.4 times as large (`NAME_SCALE`), a name comes out at Mermaid's
 * 16 px scaled by 1.5.
 */
export const MERMAID_FONT_SIZE = 17;

const MERMAID_TEXT_PX = 16;

export const mermaidFontSize = (px: number) =>
    (px * MERMAID_FONT_SIZE) / MERMAID_TEXT_PX;

/** Mirrors `src/main.css`. */
export const PAGE_PRIMARY_COLORS: Record<ColorScheme, string> = {
    Light: "#145b9e",
    Dark: "#1168bd",
};

/** The entered workspace's (ADR 26). */
let enteredPrimaryColor: string | null = null;

export function setMermaidPrimaryColor(color: string | null) {
    enteredPrimaryColor = color;
}

/** Export draws it as a literal, so it can't come from the stylesheet. */
export const mermaidPrimaryColor = (scheme: ColorScheme) =>
    enteredPrimaryColor ?? PAGE_PRIMARY_COLORS[scheme];

/** Leaves any color but `#rgb` and `#rrggbb` as it is. */
export function shiftChannels(color: string, by: number): string {
    const short = /^#([\da-f])([\da-f])([\da-f])$/i.exec(color);
    const hex = short
        ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`
        : color;
    if (!/^#[\da-f]{6}$/i.test(hex)) return color;
    return `#${[1, 3, 5]
        .map((i) =>
            Math.min(
                255,
                Math.max(0, Number.parseInt(hex.slice(i, i + 2), 16) + by),
            )
                .toString(16)
                .padStart(2, "0"),
        )
        .join("")}`;
}

export type MermaidNodeStyle = ElementStyle & {
    fontFamily?: string;
    /** Bold when unset. */
    fontWeight?: string;
};

export type MermaidEdgeStyle = RelationshipStyle & {
    /** The line's color when unset. */
    labelColor?: string;
    /** The canvas's color when unset. */
    labelBackground?: string;
};

/**
 * Mermaid splits `stroke-dasharray: 9\,5` in two, keeping the backslash.
 * `scripts/mermaid/styling.js` mirrors this.
 */
function joinEscaped(declarations: readonly string[]): string[] {
    const joined: string[] = [];
    let pending: string | undefined;
    for (const piece of declarations) {
        const whole = pending === undefined ? piece : `${pending},${piece}`;
        if (whole.endsWith("\\")) pending = whole.slice(0, -1);
        else {
            joined.push(whole);
            pending = undefined;
        }
    }
    if (pending !== undefined) joined.push(pending);
    return joined;
}

/** The last of each property wins; `!important` drops. */
export function parseCss(
    declarations: readonly string[] = [],
): Record<string, string> {
    const css: Record<string, string> = {};
    for (const declaration of joinEscaped(declarations)) {
        const at = declaration.indexOf(":");
        if (at < 0) continue;
        const property = declaration.slice(0, at).trim().toLowerCase();
        const value = declaration
            .slice(at + 1)
            .replace(/!important\s*$/i, "")
            .trim();
        if (property && value) css[property] = value;
    }
    return css;
}

function pixels(value: string | undefined): number | undefined {
    const match = /^(\d+(?:\.\d+)?)(px)?$/.exec(value?.trim() ?? "");
    return match ? Number(match[1]) : undefined;
}

const dashes = (value: string) => !/^(none|0(px)?)$/i.test(value.trim());

function nodeCss(declarations: readonly string[]): Partial<MermaidNodeStyle> {
    const css = parseCss(declarations);
    const layer: Partial<MermaidNodeStyle> = {};
    if (css.fill) layer.background = css.fill;
    if (css.stroke) layer.stroke = css.stroke;
    const width = pixels(css["stroke-width"]);
    if (width !== undefined) layer.strokeWidth = width;
    if (css["stroke-dasharray"])
        layer.border = dashes(css["stroke-dasharray"]) ? "Dashed" : "Solid";
    if (css.color) layer.color = css.color;
    const size = pixels(css["font-size"]);
    if (size !== undefined) layer.fontSize = mermaidFontSize(size);
    if (css["font-weight"]) layer.fontWeight = css["font-weight"];
    if (css["font-family"]) layer.fontFamily = css["font-family"];
    return layer;
}

function edgeCss(
    declarations: readonly string[],
): Partial<MermaidEdgeStyle> & { dashes?: boolean } {
    const css = parseCss(declarations);
    const layer: Partial<MermaidEdgeStyle> & { dashes?: boolean } = {};
    if (css.stroke) layer.color = css.stroke;
    const width = pixels(css["stroke-width"]);
    if (width !== undefined) layer.thickness = width;
    if (css["stroke-dasharray"]) layer.dashes = dashes(css["stroke-dasharray"]);
    if (css.color) layer.labelColor = css.color;
    return layer;
}

/** Spec: Styling. */
export function mermaidRouting(config: MermaidConfig): string | undefined {
    const curve = config.flowchart?.curve ?? config.curve;
    if (typeof curve !== "string" || !curve) return undefined;
    if (curve === "linear") return "Direct";
    if (/^step(Before|After)?$/.test(curve)) return "Orthogonal";
    return "Curved";
}

/** Goes ahead of `--font` and the fallback stack. */
export const mermaidFontFamily = (
    diagram: MermaidDiagram | undefined,
): string | undefined =>
    diagram?.error === undefined
        ? (diagram as MermaidSource | MermaidSequence | undefined)?.palette
              ?.fontFamily
        : undefined;

/** `classDef default` first. */
function classLayers<T>(
    diagram: MermaidSource,
    classes: readonly string[],
    read: (declarations: readonly string[]) => Partial<T>,
    withDefault: boolean,
): Partial<T>[] {
    const taken = new Set(classes);
    return Object.entries(diagram.classDefs)
        .filter(([name]) =>
            name === "default" ? withDefault : taken.has(name),
        )
        .sort(([a], [b]) => Number(b === "default") - Number(a === "default"))
        .map(([, declarations]) => read(declarations));
}

/** Size and shape never apply to a Mermaid node. */
function workspaceNodeLayer(
    model: WorkspaceModel,
    scheme: ColorScheme,
): Partial<ElementStyle> {
    const {
        width: _width,
        height: _height,
        shape: _shape,
        ...layer
    } = explicitElementStyle(model, MERMAID_NODE_TAGS, scheme);
    return layer;
}

export function mermaidNodeStyle(
    model: WorkspaceModel,
    diagram: ResolvedMermaid,
    node: MermaidNode,
    scheme: ColorScheme,
): MermaidNodeStyle {
    const source = diagram.diagram;
    const { palette } = source;
    const primary = mermaidPrimaryColor(scheme);
    const beneath: Partial<MermaidNodeStyle>[] = [
        {
            fontSize: MERMAID_FONT_SIZE,
            ...(diagram.silent && {
                background: primary,
                stroke: shiftChannels(primary, -50),
                color: "#ffffff",
            }),
        },
        workspaceNodeLayer(model, scheme),
    ];
    const sourced: Partial<MermaidNodeStyle>[] = [
        palette
            ? {
                  ...palette.node,
                  ...(palette.fontSize !== undefined && {
                      fontSize: mermaidFontSize(palette.fontSize),
                  }),
              }
            : {},
        ...classLayers(source, node.classes, nodeCss, true),
        nodeCss(node.styles),
    ];
    const style: MermaidNodeStyle = {
        ...findElementStyle(model, { type: "Custom", tags: "" }, scheme),
    };
    for (const layer of beneath) {
        Object.assign(style, layer);
        // A fill with no stroke takes one 10% darker, not the stroke beneath.
        if (layer.background !== undefined && layer.stroke === undefined)
            style.stroke = shadeColor(layer.background, -10);
    }
    // The source's own fill keeps the border beneath it, as in Mermaid.
    for (const layer of sourced) Object.assign(style, layer);
    return {
        ...style,
        tags: [...MERMAID_NODE_TAGS],
        shape: node.shape,
        strokeWidth: Math.min(10, Math.max(1, style.strokeWidth ?? 2)),
        metadata: false,
        description: false,
    };
}

export function mermaidEdgeStyle(
    model: WorkspaceModel,
    diagram: ResolvedMermaid,
    edge: MermaidEdge,
    scheme: ColorScheme,
): MermaidEdgeStyle {
    const source = diagram.diagram;
    const { palette } = source;
    const routing = mermaidRouting(source.config);
    // A light palette's edges follow the scheme in dark mode, as anything
    // drawn straight on the canvas does; a dark palette's never change.
    const onCanvas = palette && (palette.dark || scheme === "Light");
    const own = edgeCss(edge.styles);
    const { dashes: _dashes, ...linkStyle } = own;
    const layers: Partial<MermaidEdgeStyle>[] = [
        // A silent source routes by the workspace's `routing`, then this.
        { routing: "Orthogonal" },
        explicitRelationshipStyle(model, MERMAID_EDGE_TAGS, scheme),
        {
            ...(onCanvas && palette.edge),
            ...(routing && { routing }),
        },
        linkStyle,
    ];
    const style: MermaidEdgeStyle = {
        ...findRelationshipStyle(model, { tags: "" }, scheme),
    };
    for (const layer of layers) Object.assign(style, layer);
    const thickness = Math.min(10, Math.max(1, style.thickness));
    // The arrow syntax always wins; only the source's own
    // `stroke-dasharray` dashes the rest.
    const line =
        edge.line === "dotted"
            ? "Dotted"
            : edge.line === "dashed" || own.dashes
              ? "Dashed"
              : "Solid";
    return {
        ...style,
        tags: [...MERMAID_EDGE_TAGS],
        style: line,
        dashed: line !== "Solid",
        thickness:
            edge.line === "thick" ? Math.min(10, 2 * thickness) : thickness,
        metadata: false,
    };
}

export function mermaidGroupStyle(
    model: WorkspaceModel,
    diagram: ResolvedMermaid,
    subgraph: MermaidSubgraph | undefined,
    scheme: ColorScheme,
): ElementStyle {
    const source = diagram.diagram;
    const { palette } = source;
    const style = findTaggedGroupStyle(model, MERMAID_GROUP_TAGS, scheme);
    style.fontSize =
        explicitElementStyle(model, MERMAID_GROUP_TAGS, scheme).fontSize ??
        MERMAID_FONT_SIZE;
    const layers: Partial<MermaidNodeStyle>[] = [
        // Mermaid draws a cluster solid, in its palette's colors.
        palette
            ? {
                  ...palette.group,
                  border: "Solid",
                  ...(palette.fontSize !== undefined && {
                      fontSize: mermaidFontSize(palette.fontSize),
                  }),
              }
            : {},
        ...(subgraph
            ? [
                  ...classLayers(source, subgraph.classes, nodeCss, false),
                  nodeCss(subgraph.styles),
              ]
            : []),
    ];
    for (const layer of layers) {
        // A subgraph keeps the diagram's font.
        const { fontFamily: _family, fontWeight: _weight, ...rest } = layer;
        Object.assign(style, rest);
    }
    return style;
}
