/**
 * An edge's dashes and arrowhead, sized from its thickness (spec 10.10).
 * Opacity lives on one shared `<g>`, so the overlap's alpha is not doubled.
 */

import { num } from "./shapes/outline";
import type { Point } from "./shapes/types";

export type LineStyle = "Solid" | "Dashed" | "Dotted";

/** Dots rely on round caps. */
export function lineDashes(style: LineStyle, t: number): string | undefined {
    if (style === "Dashed") return `${4 * t} ${4 * t}`;
    if (style === "Dotted") return `${t} ${2 * t}`;
    return undefined;
}

/** Upstream's cap. */
const ARROWHEAD_MAX = 50;

/** Length and base width, as upstream's `calculateArrowHead` sizes it. */
export function arrowheadSize(t: number): number {
    return Math.min(10 * t, ARROWHEAD_MAX);
}

/** `tip` is the route's last point, on the target's outline (spec 10.5). */
export function arrowheadPath(tip: Point, heading: Point, t: number): string {
    const size = arrowheadSize(t);
    const base = { x: tip.x - heading.x * size, y: tip.y - heading.y * size };
    const half = { x: -heading.y * (size / 2), y: heading.x * (size / 2) };
    const at = ({ x, y }: Point) => `${num(x)} ${num(y)}`;
    const left = { x: base.x + half.x, y: base.y + half.y };
    const right = { x: base.x - half.x, y: base.y - half.y };
    return `M ${at(tip)} L ${at(left)} L ${at(right)} Z`;
}
