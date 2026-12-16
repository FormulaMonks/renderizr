/**
 * The style colors and border dashes each shape part takes (spec 9.4). The
 * island applies opacity to the whole element with `<g opacity>`.
 */

import type { Paint } from "./shapes/types";

/** Dash lengths follow the spec rather than upstream's `sw 2sw`. */
export function borderDashes(
    border: string,
    strokeWidth: number,
): string | undefined {
    if (border === "Dashed") return `${4 * strokeWidth} ${4 * strokeWidth}`;
    if (border === "Dotted") return `${strokeWidth} ${strokeWidth}`;
    return undefined;
}

export type PartStyle = {
    background: string;
    stroke: string;
    strokeWidth: number;
    border: string;
};

export type PartPaint = {
    fill: string;
    stroke: string;
    strokeWidth: number;
    strokeDasharray: string | undefined;
};

/** Dashes go on `body`, `frame` and `rule` parts only, as upstream dashes them. */
export function paintPart(paint: Paint, style: PartStyle): PartPaint {
    const { background, stroke, strokeWidth, border } = style;
    switch (paint) {
        case "body":
            return {
                fill: background,
                stroke,
                strokeWidth,
                strokeDasharray: borderDashes(border, strokeWidth),
            };
        case "frame":
            return {
                fill: stroke,
                stroke,
                strokeWidth,
                strokeDasharray: borderDashes(border, strokeWidth),
            };
        case "screen":
            return {
                fill: background,
                stroke: "none",
                strokeWidth: 0,
                strokeDasharray: undefined,
            };
        case "ink":
            return {
                fill: stroke,
                stroke: "none",
                strokeWidth: 0,
                strokeDasharray: undefined,
            };
        case "rule":
            return {
                fill: "none",
                stroke,
                strokeWidth: 1,
                strokeDasharray: borderDashes(border, strokeWidth),
            };
        case "grille":
            return {
                fill: "none",
                stroke: background,
                strokeWidth: 2,
                strokeDasharray: undefined,
            };
    }
}
