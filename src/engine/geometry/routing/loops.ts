/**
 * Self-relationships (spec 10.7): loops round the corner with the fewest
 * other edge ends. Loops on one element share that corner and nest outward.
 */

import type { Point, Rect, ShapeGeometry, Side } from "../shapes/types";
import {
    isHorizontal,
    onOutline,
    outward,
    type RoutingMode,
    sidePoint,
} from "./path";

/** The side a loop leaves by and the next side clockwise. */
export type Corner = readonly [Side, Side];

/** Top-right first: the fallback when they tie. */
export const CORNERS: readonly Corner[] = [
    ["top", "right"],
    ["right", "bottom"],
    ["bottom", "left"],
    ["left", "top"],
];

/** Beyond what the innermost loop needs to clear its corner. */
const LOOP_REACH = 40;

const LOOP_STEP = 20;

export function loopCorner(endCounts: Record<Side, number>): Corner {
    let best = CORNERS[0];
    for (const corner of CORNERS) {
        const count = endCounts[corner[0]] + endCounts[corner[1]];
        if (count < endCounts[best[0]] + endCounts[best[1]]) best = corner;
    }
    return best;
}

/** Spans run left to right and top to bottom: clockwise is `to` on top, right. */
export function cornerEnd(side: Side, corner: Corner): "from" | "to" {
    const clockwise = side === "top" || side === "right" ? "to" : "from";
    if (side === corner[0]) return clockwise;
    return clockwise === "to" ? "from" : "to";
}

function fromCorner(box: Rect, side: Side, along: number, corner: Corner) {
    const length = isHorizontal(side) ? box.width : box.height;
    return cornerEnd(side, corner) === "to" ? length - along : along;
}

/**
 * `nest` 0 is innermost. Curved returns one cubic's ends and control points.
 * `room` lets a Mermaid edge's legs run past its markers (spec: End markers).
 */
export function selfLoop(
    box: Rect,
    geometry: ShapeGeometry,
    corner: Corner,
    leaveAlong: number,
    enterAlong: number,
    nest: number,
    mode: RoutingMode,
    room = 0,
): Point[] {
    const [leave, enter] = corner;
    // Ends far from the corner need more reach or the loop clips it; the
    // geometric mean of their distances clears it.
    const clear = Math.sqrt(
        fromCorner(box, leave, leaveAlong, corner) *
            fromCorner(box, enter, enterAlong, corner),
    );
    const reach = Math.max(LOOP_REACH, room) + LOOP_STEP * nest + clear;
    // Control points sit a third past the curve, so Curved matches the others.
    const distance = mode === "Curved" ? (reach * 4) / 3 : reach;
    const out = (side: Side, along: number) => {
        const edgeEnd = sidePoint(box, side, along);
        const direction = outward(side);
        return {
            x: edgeEnd.x + direction.x * distance,
            y: edgeEnd.y + direction.y * distance,
        };
    };
    const start = onOutline(box, geometry, leave, leaveAlong);
    const end = onOutline(box, geometry, enter, enterAlong);
    const first = out(leave, leaveAlong);
    const last = out(enter, enterAlong);
    if (mode !== "Orthogonal") return [start, first, last, end];
    const across = outward(enter);
    const turn = {
        x: across.x !== 0 ? last.x : first.x,
        y: across.y !== 0 ? last.y : first.y,
    };
    return [start, first, turn, last, end];
}
