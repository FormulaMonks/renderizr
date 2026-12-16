/**
 * Arranging a selection in edit mode (spec 13): align, distribute and
 * nudge, as pure geometry over the selected elements' boxes in selection
 * order, the reference element first. Each answers with the new top-left
 * of every element it moves, in whole units, and leaves the rest out.
 */

import type { Bounds } from "./bounds";
import type { Point } from "./shapes/types";

/**
 * An element's box in model units, with its id, and how far below its top
 * its middle line sits: its icon's center in a provider view (ADR 34),
 * half its height when left out.
 */
export type ArrangedBox = Bounds & { id: string; middle?: number };

/** Where align lines the selection up (spec 13.1). */
export type AlignEdge =
    | "left"
    | "center"
    | "right"
    | "top"
    | "middle"
    | "bottom";

/** Which way distribute spaces the selection (spec 13.2). */
export type DistributeAxis = "horizontal" | "vertical";

/** How many elements align needs (spec 13.1). */
export const ALIGN_MINIMUM = 2;

/** How many elements distribute needs (spec 13.2). */
export const DISTRIBUTE_MINIMUM = 3;

/** The new top-left of each element moved, by id. */
export type Positions = Map<string, Point>;

/** Which axis each edge aligns on, and how far along the box it measures. */
const EDGES: Record<AlignEdge, ["x" | "y", number]> = {
    left: ["x", 0],
    center: ["x", 0.5],
    right: ["x", 1],
    top: ["y", 0],
    middle: ["y", 0.5],
    bottom: ["y", 1],
};

const size = (axis: "x" | "y") => (axis === "x" ? "width" : "height");

/** How far along `axis` from `box`'s start `edge`'s line sits. */
const offsetOf = (box: ArrangedBox, edge: AlignEdge) => {
    const [axis, along] = EDGES[edge];
    return edge === "middle" && box.middle !== undefined
        ? box.middle
        : box[size(axis)] * along;
};

/** `positions` with `box` moved to `at` on `axis`, when that moves it. */
function place(
    positions: Positions,
    box: ArrangedBox,
    axis: "x" | "y",
    at: number,
) {
    const to = { x: box.x, y: box.y, [axis]: Math.round(at) };
    if (to.x !== box.x || to.y !== box.y) positions.set(box.id, to);
}

/**
 * Align `boxes` on `edge` (spec 13.1). Left, right, top and bottom line the
 * selection up with its outermost element on that side, whichever it is;
 * the horizontal and vertical centers line it up with the first, the
 * reference element. The vertical center is each box's middle line, so a
 * provider view lines up icon centers. Nothing moves below `ALIGN_MINIMUM`.
 */
export function align(
    boxes: readonly ArrangedBox[],
    edge: AlignEdge,
): Positions {
    const positions: Positions = new Map();
    if (boxes.length < ALIGN_MINIMUM) return positions;
    const [axis, along] = EDGES[edge];
    const at = (box: ArrangedBox) => box[axis] + offsetOf(box, edge);
    const sides = boxes.map(at);
    const line =
        along === 0
            ? Math.min(...sides)
            : along === 1
              ? Math.max(...sides)
              : sides[0];
    for (const box of boxes)
        place(positions, box, axis, line - offsetOf(box, edge));
    return positions;
}

/**
 * Distribute `boxes` along `axis` (spec 13.2): the outermost two by
 * position stay, and the others move so the gaps between neighbors are
 * equal, edge to edge. Neighbors go by position, a tie by selection order,
 * and the selection order itself is left alone. In a provider view, where
 * the boxes carry their middle lines, vertical distribute spaces those
 * (their icon centers) evenly instead. Nothing moves below
 * `DISTRIBUTE_MINIMUM`.
 */
export function distribute(
    boxes: readonly ArrangedBox[],
    axis: DistributeAxis,
): Positions {
    const positions: Positions = new Map();
    if (boxes.length < DISTRIBUTE_MINIMUM) return positions;
    if (axis === "vertical" && boxes.some((box) => box.middle !== undefined))
        return distributeMiddles(boxes);
    const on = axis === "horizontal" ? "x" : "y";
    const length = size(on);
    // `sort` is stable, so a tie keeps the selection order.
    const sorted = [...boxes].sort((a, b) => a[on] - b[on]);
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const taken = sorted.reduce((sum, box) => sum + box[length], 0);
    const gap =
        (last[on] + last[length] - first[on] - taken) / (sorted.length - 1);
    let at = first[on] + first[length] + gap;
    for (const box of sorted.slice(1, -1)) {
        place(positions, box, on, at);
        at += box[length] + gap;
    }
    return positions;
}

/**
 * `boxes` moved so their middle lines are evenly spaced, the outermost two
 * staying, neighbors by middle line and a tie by selection order.
 */
function distributeMiddles(boxes: readonly ArrangedBox[]): Positions {
    const positions: Positions = new Map();
    const middle = (box: ArrangedBox) => box.y + offsetOf(box, "middle");
    // `sort` is stable, so a tie keeps the selection order.
    const sorted = [...boxes].sort((a, b) => middle(a) - middle(b));
    const first = middle(sorted[0]);
    const step =
        (middle(sorted[sorted.length - 1]) - first) / (sorted.length - 1);
    sorted.slice(1, -1).forEach((box, index) => {
        const at = first + step * (index + 1);
        place(positions, box, "y", at - offsetOf(box, "middle"));
    });
    return positions;
}

/**
 * Move every box by `step` (spec 13.3), from where it is and with no
 * snapping: 5 units for an arrow key, 50 with Shift.
 */
export function nudge(boxes: readonly ArrangedBox[], step: Point): Positions {
    return new Map(
        boxes.map((box) => [box.id, { x: box.x + step.x, y: box.y + step.y }]),
    );
}
