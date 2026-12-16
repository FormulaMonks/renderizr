/**
 * Chooses the sides each edge leaves and enters by, and spreads the edge ends
 * that share a side so their edges do not cross (spec 10.4).
 */

import type { Point, Rect, Side, Span } from "../shapes/types";
import {
    CLEARANCE,
    centerOf,
    isHorizontal,
    isInside,
    outward,
    type RoutingMode,
    SIDES,
} from "./path";

/** In model units: a route with a bend fewer wins unless much longer. */
export const BEND_PENALTY = 50;

/** Outweighs any detour: a blocked pair is a last resort (spec: End markers). */
const BLOCKED_PENALTY = 100 * BEND_PENALTY;

const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;

/** A cost estimate: bends in the simplest axis-aligned route between sides. */
export function bendsBetween(
    from: Point,
    fromSide: Side,
    to: Point,
    toSide: Side,
): number {
    const out = outward(fromSide);
    const into = outward(toSide);
    const toward = { x: to.x - from.x, y: to.y - from.y };
    const ahead = dot(toward, out) > CLEARANCE;
    if (out.x === -into.x && out.y === -into.y) {
        if (!ahead) return 4;
        const across = Math.abs(out.x === 0 ? toward.x : toward.y);
        return across < CLEARANCE ? 0 : 2;
    }
    if (out.x === into.x && out.y === into.y) return 2;
    const behind = -dot(toward, into) > CLEARANCE;
    return ahead && behind ? 1 : 3;
}

const midpointOf = (box: Rect, side: Side): Point => {
    const center = centerOf(box);
    const out = outward(side);
    return {
        x: center.x + (out.x * box.width) / 2,
        y: center.y + (out.y * box.height) / 2,
    };
};

export type EdgeSides = { source: Side; target: Side };

/** How far each end runs straight before its route may bend. */
export type EdgeRoom = {
    source: number;
    target: number;
    /** Each end's marker length. */
    least?: { source: number; target: number };
};

function runsStraight(
    from: Point,
    fromSide: Side,
    to: Point,
    toSide: Side,
): boolean {
    const toward = { x: to.x - from.x, y: to.y - from.y };
    return (
        dot(toward, outward(fromSide)) > CLEARANCE &&
        -dot(toward, outward(toSide)) > CLEARANCE
    );
}

/**
 * Direct and Curved face center to center, as Structurizr does, while that line
 * is clear; otherwise the cheapest pair by length plus `BEND_PENALTY` per bend.
 */
export function chooseSides(
    from: Rect,
    to: Rect,
    mode: RoutingMode,
    isClear: (a: Point, b: Point) => boolean = () => true,
    room: EdgeRoom = { source: 0, target: 0 },
    // The sides each end may take; all four by default.
    allowed: { source?: readonly Side[]; target?: readonly Side[] } = {},
): EdgeSides {
    const sourceSides = allowed.source ?? SIDES;
    const targetSides = allowed.target ?? SIDES;
    const out = (box: Rect, side: Side, by: number): Point => {
        const point = midpointOf(box, side);
        if (!by) return point;
        const direction = outward(side);
        return {
            x: point.x + direction.x * by,
            y: point.y + direction.y * by,
        };
    };
    if (mode !== "Orthogonal") {
        const source = facingSide(from, centerOf(to));
        const target = facingSide(to, centerOf(from));
        if (sourceSides.includes(source) && targetSides.includes(target)) {
            const fitted = fitRoom(from, to, { source, target }, room);
            const a = out(from, source, fitted.fitted ? 0 : fitted.source);
            const b = out(to, target, fitted.fitted ? 0 : fitted.target);
            if (runsStraight(a, source, b, target) && isClear(a, b)) {
                return { source, target };
            }
        }
    }
    let best: EdgeSides = { source: sourceSides[0], target: targetSides[0] };
    let lowest = Number.POSITIVE_INFINITY;
    for (const source of sourceSides) {
        for (const target of targetSides) {
            const fitted = fitRoom(from, to, { source, target }, room);
            const a = out(from, source, fitted.fitted ? 0 : fitted.source);
            const b = out(to, target, fitted.fitted ? 0 : fitted.target);
            const length =
                mode === "Orthogonal"
                    ? Math.abs(b.x - a.x) + Math.abs(b.y - a.y)
                    : Math.hypot(b.x - a.x, b.y - a.y);
            const blocked =
                (room.source > 0 || room.target > 0) &&
                (isInside(a, to) || isInside(b, from));
            const cost =
                length +
                BEND_PENALTY * bendsBetween(a, source, b, target) +
                (blocked ? BLOCKED_PENALTY : 0);
            if (cost < lowest - CLEARANCE) {
                lowest = cost;
                best = { source, target };
            }
        }
    }
    return best;
}

/**
 * Shrinks both straight ends in proportion to fit facing sides closer than
 * their sum, never below `room.least` (spec: End markers).
 */
export function fitRoom(
    from: Rect,
    to: Rect,
    sides: EdgeSides,
    room: EdgeRoom,
): EdgeRoom & { fitted?: true } {
    const out = outward(sides.source);
    const into = outward(sides.target);
    if (out.x !== -into.x || out.y !== -into.y) return room;
    const a = midpointOf(from, sides.source);
    const b = midpointOf(to, sides.target);
    const gap = (b.x - a.x) * out.x + (b.y - a.y) * out.y;
    const total = room.source + room.target;
    if (gap <= 0 || gap >= total) return room;
    const share = gap / total;
    const source = room.source * share;
    const target = room.target * share;
    const least = room.least ?? { source: 0, target: 0 };
    if (source < least.source || target < least.target) return room;
    return { source, target, least, fitted: true };
}

/** The side a ray from the center of `box` toward `point` leaves by. */
export function facingSide(box: Rect, point: Point): Side {
    const center = centerOf(box);
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    if (Math.abs(dx) * box.height > Math.abs(dy) * box.width) {
        return dx > 0 ? "right" : "left";
    }
    return dy < 0 ? "top" : "bottom";
}

export type EdgeEnd = {
    /** Unique among the element's ends. */
    id: string;
    side: Side;
    /** The far element's center, or the nearest vertex. */
    far: Point;
    /** The edge's place in the view, which breaks ties. */
    order: number;
    /** A loop end: the end of the span its corner is at (spec 10.7). */
    toward?: "from" | "to";
    /** An edge with vertices: takes no part in spreading (ADR 19). */
    routed?: boolean;
    centered?: boolean;
    apart?: number;
};

const rankOf = ({ toward }: EdgeEnd) =>
    toward === "from" ? -1 : toward === "to" ? 1 : 0;

/**
 * Where a ray from the center toward `far` crosses the side, as Structurizr
 * aims. A `far` level with the side or behind it aims as if a unit out.
 */
export function aimAlong(box: Rect, side: Side, far: Point): number {
    const center = centerOf(box);
    const out = outward(side);
    const half = isHorizontal(side) ? box.height / 2 : box.width / 2;
    const ahead = Math.max(
        (far.x - center.x) * out.x + (far.y - center.y) * out.y,
        1,
    );
    const across = isHorizontal(side) ? far.x - center.x : far.y - center.y;
    const middle = isHorizontal(side) ? box.width / 2 : box.height / 2;
    return middle + (across * half) / ahead;
}

function compareEnds(a: EdgeEnd, b: EdgeEnd, aim: (end: EdgeEnd) => number) {
    const rank = rankOf(a) - rankOf(b);
    if (rank) return rank;
    if (rankOf(a) > 0) return b.order - a.order;
    if (rankOf(a) < 0) return a.order - b.order;
    return aim(a) - aim(b) || a.order - b.order;
}

/** Pools adjacent violators to keep `gap` apart, moving as little as it can. */
function keepApart(wanted: number[], gap: number, span: Span): number[] {
    const blocks: { sum: number; count: number }[] = [];
    for (const [i, position] of wanted.entries()) {
        let block = { sum: position - i * gap, count: 1 };
        let last = blocks.at(-1);
        while (last && last.sum / last.count >= block.sum / block.count) {
            blocks.pop();
            block = {
                sum: last.sum + block.sum,
                count: last.count + block.count,
            };
            last = blocks.at(-1);
        }
        blocks.push(block);
    }
    const lowest = span.from;
    const highest = span.to - (wanted.length - 1) * gap;
    const placed: number[] = [];
    for (const { sum, count } of blocks) {
        const start = Math.min(Math.max(sum / count, lowest), highest);
        for (let k = 0; k < count; k++) {
            placed.push(start + placed.length * gap);
        }
    }
    return placed;
}

/** Right under `far` when the span reaches, for a perpendicular stub (ADR 19). */
export function routedAlong(
    box: Rect,
    side: Side,
    far: Point,
    span: Span,
): number {
    const under = isHorizontal(side) ? far.x - box.x : far.y - box.y;
    const along =
        under >= span.from && under <= span.to
            ? under
            : aimAlong(box, side, far);
    return Math.min(Math.max(along, span.from), span.to);
}

/**
 * Each end's place along its side, keyed by end id, at least `1 / (n + 1)` of
 * the span apart. Ties keep view order, so A→B and B→A form parallel lanes.
 */
export function spreadEnds(
    ends: EdgeEnd[],
    spans: Partial<Record<Side, Span>>,
    box: Rect,
): Map<string, number> {
    const along = new Map<string, number>();
    for (const side of SIDES) {
        const span = spans[side];
        if (!span) continue;
        const onSide: EdgeEnd[] = [];
        for (const end of ends) {
            if (end.side !== side) continue;
            if (end.routed) {
                along.set(end.id, routedAlong(box, side, end.far, span));
            } else onSide.push(end);
        }
        const aims = new Map(
            onSide.map((end) => [end, aimAlong(box, side, end.far)]),
        );
        const aim = (end: EdgeEnd) => aims.get(end)!;
        const sorted = onSide.sort((a, b) => compareEnds(a, b, aim));
        const length = span.to - span.from;
        const slots = sorted.length;
        const even = length / (slots + 1);
        // Centered ends keep their widest marker apart where the side fits it.
        const apart = Math.max(
            0,
            ...sorted.map((end) => (end.centered && end.apart) || 0),
        );
        const gap =
            apart > even && (slots - 1) * apart <= length ? apart : even;
        const middle = (span.from + span.to) / 2;
        const wanted = sorted.map((end, i) =>
            end.toward
                ? span.from + (i + 1) * even
                : end.centered
                  ? middle + (i - (sorted.length - 1) / 2) * gap
                  : aim(end),
        );
        const placed = keepApart(wanted, gap, span);
        for (const [i, end] of sorted.entries()) along.set(end.id, placed[i]);
    }
    return along;
}
