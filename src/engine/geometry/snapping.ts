/** Snapping for edit mode (spec 11): where a moving box rests, with guides. */

import { type Bounds, boundsOf, type MiddleBounds } from "./bounds";
import type { Point } from "./shapes/types";

/** In model units. */
export const GRID = 5;

const toGrid = (value: number) => Math.round(value / GRID) * GRID || 0;

export const snapToGrid = ({ x, y }: Point): Point => ({
    x: toGrid(x),
    y: toGrid(y),
});

/** ADR 10 reads (0,0) as unplaced, so an edit moves it to (5,0) (spec 7.3). */
export const offOrigin = (point: Point): Point =>
    point.x === 0 && point.y === 0 ? { x: GRID, y: 0 } : point;

/** In screen pixels. */
export const GUIDE_REACH = 8;

export const guideReach = (zoom: number) => GUIDE_REACH / zoom;

/** In model units. */
export type Guide = { from: Point; to: Point };

export type Snap = { offset: Point; guides: Guide[] };

/** A box's start, middle and end on one axis. */
type Lines = [number, number, number];

const linesX = (b: MiddleBounds): Lines => [
    b.x,
    b.x + b.width / 2,
    b.x + b.width,
];
const linesY = (b: MiddleBounds): Lines => [
    b.y,
    b.y + (b.middle ?? b.height / 2),
    b.y + b.height,
];

/** Ties go to the first found. */
function nearestLine(
    moving: Lines,
    targets: readonly Lines[],
    reach: number,
): { shift: number; at: number } | undefined {
    let best: { shift: number; at: number } | undefined;
    for (const theirs of targets)
        for (const mine of moving)
            for (const at of theirs) {
                const shift = at - mine;
                if (Math.abs(shift) > reach) continue;
                if (best && Math.abs(best.shift) <= Math.abs(shift)) continue;
                best = { shift, at };
            }
    return best;
}

const onLine = (lines: Lines, at: number) =>
    lines.some((line) => Math.abs(line - at) < 1e-6);

/**
 * Spec 11: aligns to a target's edge or center within `reach`, else to grid.
 * The center is a box's middle line, so icon centers snap to icon centers.
 */
export function snapBox(
    box: MiddleBounds,
    targets: readonly MiddleBounds[],
    reach: number,
): Snap {
    const vertical = nearestLine(linesX(box), targets.map(linesX), reach);
    const horizontal = nearestLine(linesY(box), targets.map(linesY), reach);
    const offset = {
        x: vertical ? vertical.shift : toGrid(box.x) - box.x,
        y: horizontal ? horizontal.shift : toGrid(box.y) - box.y,
    };
    const moved = { ...box, x: box.x + offset.x, y: box.y + offset.y };
    const guides: Guide[] = [];
    if (vertical) {
        const along = boundsOf([
            moved,
            ...targets.filter((t) => onLine(linesX(t), vertical.at)),
        ]) as Bounds;
        guides.push({
            from: { x: vertical.at, y: along.y },
            to: { x: vertical.at, y: along.y + along.height },
        });
    }
    if (horizontal) {
        const along = boundsOf([
            moved,
            ...targets.filter((t) => onLine(linesY(t), horizontal.at)),
        ]) as Bounds;
        guides.push({
            from: { x: along.x, y: horizontal.at },
            to: { x: along.x + along.width, y: horizontal.at },
        });
    }
    return { offset, guides };
}
