/**
 * End markers for Mermaid edges (spec: End markers): Mermaid 12.2.0's geometry
 * (`markers.js`, `svgDraw.js`), scaled so its arrow matches the C4 arrowhead.
 */

import type { EndMarker } from "../../model/end-markers";
import type { EndFit } from "./routing/route-view";
import { endHeading } from "./routing/path";
import { arrowheadPath, arrowheadSize } from "./line";
import { num } from "./shapes/outline";
import type { Point } from "./shapes/types";

// The names live in the model, which types every Mermaid end with them.
export {
    END_MARKERS,
    type EndMarker,
    isEndMarker,
} from "../../model/end-markers";

export type MarkerPaths = { fill: string; stroke: string };

/** In Mermaid's pixels. */
const MERMAID_ARROW = 8;

const scale = (t: number) => arrowheadSize(t) / MERMAID_ARROW;

/** In Mermaid's pixels, in a frame at the tip: `b` back along the line, `a` across it. */
type Shape = {
    length: number;
    width: number;
    inset: number;
    fill?: (at: At, t: number) => string;
    stroke?: (at: At, t: number) => string;
};

type At = (b: number, a: number) => string;

const circle = (at: At, center: number, r: number, k: number) => {
    const radius = num(r * k);
    const arc = `A ${radius} ${radius} 0 1 0`;
    return `M ${at(center - r, 0)} ${arc} ${at(center + r, 0)} ${arc} ${at(center - r, 0)} Z`;
};

const bar = (at: At, b: number) => `M ${at(b, -9)} L ${at(b, 9)}`;

const crowsFoot = (at: At) =>
    `M ${at(0, -9)} Q ${at(9, -9)} ${at(18, 0)} Q ${at(9, 9)} ${at(0, 9)}`;

/** A hollow marker breaks the line, so it strokes this piece itself. */
const lineIn = (at: At, b: number) => `M ${at(b, 0)} L ${at(0, 0)}`;

const SHAPES: Record<Exclude<EndMarker, "none" | "arrow">, Shape> = {
    // The sequence diagram's `-)`.
    openArrow: {
        length: MERMAID_ARROW,
        width: MERMAID_ARROW,
        inset: 0,
        stroke: (at) =>
            `M ${at(MERMAID_ARROW, -MERMAID_ARROW / 2)} L ${at(0, 0)} L ${at(MERMAID_ARROW, MERMAID_ARROW / 2)}`,
    },
    // `circleEnd`, filled as the flowchart draws it.
    circle: {
        length: 12.1,
        width: 11,
        inset: 6.6,
        fill: (at, t) => circle(at, 6.6, 5.5, scale(t)),
    },
    // `crossEnd`.
    cross: {
        length: 11,
        width: 9,
        inset: 0,
        stroke: (at) =>
            `M ${at(11, -4.5)} L ${at(2, 4.5)} M ${at(11, 4.5)} L ${at(2, -4.5)}`,
    },
    // `onlyOneEnd`.
    one: {
        length: 15,
        width: 18,
        inset: 0,
        stroke: (at) => `${bar(at, 9)} ${bar(at, 15)}`,
    },
    // `zeroOrOneEnd`.
    zeroOrOne: {
        length: 27,
        width: 18,
        inset: 27,
        stroke: (at, t) =>
            `${lineIn(at, 15)} ${bar(at, 9)} ${circle(at, 21, 6, scale(t))}`,
    },
    // `oneOrMoreEnd`.
    oneOrMore: {
        length: 24,
        width: 18,
        inset: 0,
        stroke: (at) => `${crowsFoot(at)} ${bar(at, 24)}`,
    },
    // `zeroOrMoreEnd`.
    zeroOrMore: {
        length: 36,
        width: 18,
        inset: 36,
        stroke: (at, t) =>
            `${lineIn(at, 24)} ${crowsFoot(at)} ${circle(at, 30, 6, scale(t))}`,
    },
};

export function markerLength(marker: EndMarker, t: number): number {
    if (marker === "none") return 0;
    if (marker === "arrow") return arrowheadSize(t);
    return SHAPES[marker].length * scale(t);
}

export function markerWidth(marker: EndMarker, t: number): number {
    if (marker === "none") return 0;
    if (marker === "arrow") return arrowheadSize(t);
    return SHAPES[marker].width * scale(t);
}

/** How far short of the tip the line stops under `marker`. */
export function markerInset(marker: EndMarker, t: number): number {
    if (marker === "none") return 0;
    if (marker === "arrow") return t;
    return SHAPES[marker].inset * scale(t);
}

/** How far an end runs straight before it may bend, so a marker never sits on a bend. */
export function straightEnd(marker: EndMarker, t: number): number {
    if (marker === "none") return 0;
    return markerLength(marker, t) + 2 * t + 4;
}

/** Both ends run straight as far as the longer marker needs. */
export function endFit(
    start: EndMarker,
    end: EndMarker,
    t: number,
): { source: EndFit; target: EndFit } {
    const room = Math.max(straightEnd(start, t), straightEnd(end, t));
    const fit = (marker: EndMarker): EndFit => ({
        room: marker === "none" ? 0 : room,
        length: markerLength(marker, t),
        inset: markerInset(marker, t),
        width: markerWidth(marker, t),
    });
    return { source: fit(start), target: fit(end) };
}

/** `heading` is a unit vector. Sequence messages call this with no router. */
export function markerPaths(
    marker: EndMarker,
    tip: Point,
    heading: Point,
    t: number,
): MarkerPaths {
    if (marker === "none") return { fill: "", stroke: "" };
    if (marker === "arrow") {
        return { fill: arrowheadPath(tip, heading, t), stroke: "" };
    }
    const k = scale(t);
    // Across is to the left of the heading, as `arrowheadPath` has it.
    const at: At = (b, a) =>
        `${num(tip.x - heading.x * b * k - heading.y * a * k)} ${num(tip.y - heading.y * b * k + heading.x * a * k)}`;
    const shape = SHAPES[marker];
    return {
        fill: shape.fill?.(at, t) ?? "",
        stroke: shape.stroke?.(at, t) ?? "",
    };
}

export function edgeMarkers(
    start: EndMarker,
    end: EndMarker,
    route: Point[],
    t: number,
): MarkerPaths {
    const first = markerPaths(
        start,
        route[0],
        endHeading([...route].reverse()),
        t,
    );
    const last = markerPaths(
        end,
        route[route.length - 1],
        endHeading(route),
        t,
    );
    const join = (a: string, b: string) => [a, b].filter(Boolean).join(" ");
    return {
        fill: join(first.fill, last.fill),
        stroke: join(first.stroke, last.stroke),
    };
}
