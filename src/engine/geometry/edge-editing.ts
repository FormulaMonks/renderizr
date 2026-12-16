/**
 * The geometry of editing edges in edit mode (spec 12, ADR 19): vertex
 * insertion, label drags and edge-end side drops.
 */

import {
    isHorizontal,
    lengthOf,
    outward,
    SIDES,
    sidePoint,
} from "./routing/path";
import type { Point, Rect, Side } from "./shapes/types";
import { snapToGrid } from "./snapping";

/** Spec 12.4. */
export const SIDE_OFFSET = 20;

/** The share of a side at either end a side vertex keeps out of. */
const SIDE_INSET = 0.1;

export function lengthTo(route: readonly Point[], point: Point): number {
    let best = Number.POSITIVE_INFINITY;
    let at = 0;
    let walked = 0;
    for (let i = 1; i < route.length; i++) {
        const a = route[i - 1];
        const b = route[i];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const t = length
            ? Math.min(
                  Math.max(
                      ((point.x - a.x) * (b.x - a.x) +
                          (point.y - a.y) * (b.y - a.y)) /
                          length ** 2,
                      0,
                  ),
                  1,
              )
            : 0;
        const distance = Math.hypot(
            a.x + t * (b.x - a.x) - point.x,
            a.y + t * (b.y - a.y) - point.y,
        );
        if (distance < best) {
            best = distance;
            at = walked + t * length;
        }
        walked += length;
    }
    return at;
}

/** Splits the leg under the pointer, whatever bends its mode adds (spec 12.3). */
export const vertexIndex = (
    route: readonly Point[],
    vertices: readonly Point[],
    point: Point,
): number => {
    const at = lengthTo(route, point);
    return vertices.filter((vertex) => lengthTo(route, vertex) < at).length;
};

/** Whole percent of the route's length, 0 to 100 (spec 12.7). */
export const labelPositionAt = (route: readonly Point[], point: Point) =>
    Math.round((100 * lengthTo(route, point)) / (lengthOf([...route]) || 1));

const sideOf = (box: Rect, side: Side) =>
    isHorizontal(side)
        ? { start: box.x, length: box.width }
        : { start: box.y, length: box.height };

const lineOf = (box: Rect, side: Side) => {
    const corner = sidePoint(box, side, 0);
    return isHorizontal(side) ? corner.y : corner.x;
};

const outAt = (box: Rect, side: Side) =>
    lineOf(box, side) + (outward(side).x + outward(side).y) * SIDE_OFFSET;

function distanceToSide(box: Rect, side: Side, point: Point): number {
    const { start, length } = sideOf(box, side);
    const [along, across] = isHorizontal(side)
        ? [point.x, point.y]
        : [point.y, point.x];
    const past = Math.max(start - along, 0, along - (start + length));
    return Math.hypot(past, across - lineOf(box, side));
}

/** A tie goes clockwise from the top (spec 12.4). */
export const nearestSide = (box: Rect, point: Point): Side =>
    SIDES.reduce((best, side) =>
        distanceToSide(box, side, point) < distanceToSide(box, best, point)
            ? side
            : best,
    );

/**
 * Spec 12.4: snaps to the side's middle within `reach` model units, else to
 * the grid, and stays out of the side's outer 10%.
 */
export function sideVertex(
    box: Rect,
    side: Side,
    pointer: Point,
    reach: number,
): Point {
    const { start, length } = sideOf(box, side);
    const middle = start + length / 2;
    const grid = snapToGrid(pointer);
    const wanted = isHorizontal(side) ? pointer.x : pointer.y;
    const snapped =
        Math.abs(wanted - middle) <= reach
            ? middle
            : isHorizontal(side)
              ? grid.x
              : grid.y;
    // In whole units, as saved, rounded inward at either end.
    const along = Math.min(
        Math.max(Math.round(snapped), Math.ceil(start + SIDE_INSET * length)),
        Math.floor(start + (1 - SIDE_INSET) * length),
    );
    const across = Math.round(outAt(box, side));
    return isHorizontal(side)
        ? { x: along, y: across }
        : { x: across, y: along };
}

/** Whether a side drop saved `vertex`, so a later drop replaces it (spec 12.4). */
export const holdsSide = (box: Rect, vertex: Point) =>
    SIDES.some((side) => {
        const { start, length } = sideOf(box, side);
        const [along, across] = isHorizontal(side)
            ? [vertex.x, vertex.y]
            : [vertex.y, vertex.x];
        return (
            Math.abs(across - outAt(box, side)) < 0.5 &&
            along >= start &&
            along <= start + length
        );
    });
