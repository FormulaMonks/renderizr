/**
 * Align, distribute and nudge a selection in edit mode (spec 13), answering
 * with whole-unit top-lefts of the elements that move.
 */
import type { Bounds } from "./bounds";
import type { Point } from "./shapes/types";

export type ArrangedBox = Bounds & { id: string };

export type AlignEdge =
    | "left"
    | "center"
    | "right"
    | "top"
    | "middle"
    | "bottom";

export type DistributeAxis = "horizontal" | "vertical";

export const ALIGN_MINIMUM = 2;

export const DISTRIBUTE_MINIMUM = 3;

export type Positions = Map<string, Point>;

/** How far along the box each edge measures. */
const EDGES: Record<AlignEdge, ["x" | "y", number]> = {
    left: ["x", 0],
    center: ["x", 0.5],
    right: ["x", 1],
    top: ["y", 0],
    middle: ["y", 0.5],
    bottom: ["y", 1],
};

const size = (axis: "x" | "y") => (axis === "x" ? "width" : "height");

function place(
    positions: Positions,
    box: ArrangedBox,
    axis: "x" | "y",
    at: number,
) {
    const to = { x: box.x, y: box.y, [axis]: Math.round(at) };
    if (to.x !== box.x || to.y !== box.y) positions.set(box.id, to);
}

/** Sides align on the outermost element, centers on the reference element. */
export function align(
    boxes: readonly ArrangedBox[],
    edge: AlignEdge,
): Positions {
    const positions: Positions = new Map();
    if (boxes.length < ALIGN_MINIMUM) return positions;
    const [axis, along] = EDGES[edge];
    const at = (box: ArrangedBox) => box[axis] + box[size(axis)] * along;
    const sides = boxes.map(at);
    const line =
        along === 0
            ? Math.min(...sides)
            : along === 1
              ? Math.max(...sides)
              : sides[0];
    for (const box of boxes)
        place(positions, box, axis, line - box[size(axis)] * along);
    return positions;
}

/** The outermost two stay; gaps between neighbors come out equal. */
export function distribute(
    boxes: readonly ArrangedBox[],
    axis: DistributeAxis,
): Positions {
    const positions: Positions = new Map();
    if (boxes.length < DISTRIBUTE_MINIMUM) return positions;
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

/** No snapping (spec 13.3). */
export function nudge(boxes: readonly ArrangedBox[], step: Point): Positions {
    return new Map(
        boxes.map((box) => [box.id, { x: box.x + step.x, y: box.y + step.y }]),
    );
}
