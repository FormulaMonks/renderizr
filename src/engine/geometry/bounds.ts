/**
 * Axis-aligned boxes in model units, and the box around a set of them. Shared
 * by the boundary derivation and the graph's overall bounds, so both agree on
 * what "around" means.
 */

/** How big something is, in model units. */
export type Size = { width: number; height: number };

/** A box in model units: top-left corner, width and height. */
export type Bounds = { x: number; y: number; width: number; height: number };

/**
 * A box and how far below its top its middle line sits: its icon's center
 * in a provider view (ADR 34), half its height when left out.
 */
export type MiddleBounds = Bounds & { middle?: number };

/** The box around `boxes`, or undefined when there are none. */
export function boundsOf(boxes: readonly Bounds[]): Bounds | undefined {
    if (!boxes.length) return undefined;
    const left = Math.min(...boxes.map((b) => b.x));
    const top = Math.min(...boxes.map((b) => b.y));
    const right = Math.max(...boxes.map((b) => b.x + b.width));
    const bottom = Math.max(...boxes.map((b) => b.y + b.height));
    return { x: left, y: top, width: right - left, height: bottom - top };
}
