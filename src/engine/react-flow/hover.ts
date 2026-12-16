/**
 * The edges a hovered element highlights: every edge that starts or ends at it.
 */

export type HoverableEdge = { sourceId: string; targetId: string };

export const touches = (edge: HoverableEdge, id: string | undefined) =>
    id !== undefined && (edge.sourceId === id || edge.targetId === id);

/**
 * Moves the highlighted edges last, so they paint over the edges they cross.
 */
export function hoverEdges<T extends HoverableEdge>(
    edges: readonly T[],
    id: string | undefined,
): { edge: T; highlighted: boolean }[] {
    const rest: { edge: T; highlighted: boolean }[] = [];
    const raised: { edge: T; highlighted: boolean }[] = [];
    for (const edge of edges)
        if (touches(edge, id)) raised.push({ edge, highlighted: true });
        else rest.push({ edge, highlighted: false });
    return [...rest, ...raised];
}

/** A box in model units. */
export type HoverableBox = {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
};

/**
 * The last box holding `point` wins, since later elements draw over earlier
 * ones.
 */
export function elementAt(
    boxes: readonly HoverableBox[],
    point: { x: number; y: number },
): string | undefined {
    for (let i = boxes.length - 1; i >= 0; i--) {
        const box = boxes[i];
        if (
            point.x >= box.x &&
            point.x <= box.x + box.width &&
            point.y >= box.y &&
            point.y <= box.y + box.height
        )
            return box.id;
    }
    return undefined;
}
