/** Boxes in model units, shared so boundaries and graph bounds agree. */
export type Size = { width: number; height: number };

/** `x` and `y` are the top-left corner. */
export type Bounds = { x: number; y: number; width: number; height: number };

/**
 * `middle` is the middle line's offset from the top: the icon's center in a
 * provider view, half the height when left out.
 */
export type MiddleBounds = Bounds & { middle?: number };

export function boundsOf(boxes: readonly Bounds[]): Bounds | undefined {
    if (!boxes.length) return undefined;
    const left = Math.min(...boxes.map((b) => b.x));
    const top = Math.min(...boxes.map((b) => b.y));
    const right = Math.max(...boxes.map((b) => b.x + b.width));
    const bottom = Math.max(...boxes.map((b) => b.y + b.height));
    return { x: left, y: top, width: right - left, height: bottom - top };
}
