/**
 * Jump-overs (spec 10.11): semicircles where one route crosses others.
 * `route-view.ts` decides which edge of two draws it.
 */

import type { Point } from "../shapes/types";
import { num } from "../shapes/outline";
import { distance, pathPoint, polylinePath } from "./path";

export const jumpRadius = (thickness: number): number => 3 * thickness + 3;

export type JumpOver = { segment: number; at: Point };

const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;

/** The fraction along `a`–`b`; `null` when parallel, touching or missing. */
function crossing(a: Point, b: Point, c: Point, d: Point): number | null {
    const ab = { x: b.x - a.x, y: b.y - a.y };
    const cd = { x: d.x - c.x, y: d.y - c.y };
    const denominator = cross(ab, cd);
    if (denominator === 0) return null;
    const ac = { x: c.x - a.x, y: c.y - a.y };
    const t = cross(ac, cd) / denominator;
    const u = cross(ac, ab) / denominator;
    return t > 0 && t < 1 && u > 0 && u < 1 ? t : null;
}

/** Skips crossings within two radii of a bend, an end or the last jump-over. */
export function jumpOversOf(
    route: Point[],
    others: Point[][],
    radius: number,
): JumpOver[] {
    const jumpOvers: JumpOver[] = [];
    for (let segment = 0; segment + 1 < route.length; segment++) {
        const a = route[segment];
        const b = route[segment + 1];
        const length = distance(a, b);
        const found: number[] = [];
        for (const other of others) {
            for (let i = 0; i + 1 < other.length; i++) {
                const t = crossing(a, b, other[i], other[i + 1]);
                if (t !== null) found.push(t);
            }
        }
        let last = Number.NEGATIVE_INFINITY;
        for (const t of found.sort((p, q) => p - q)) {
            const along = t * length;
            if (along < 2 * radius || length - along < 2 * radius) continue;
            if (along - last < 2 * radius) continue;
            last = along;
            jumpOvers.push({
                segment,
                at: { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) },
            });
        }
    }
    return jumpOvers;
}

/** Each bulges up on a rightward segment, right on a downward one. */
export function jumpPath(
    route: Point[],
    jumpOvers: JumpOver[],
    radius: number,
): string {
    if (!jumpOvers.length) return polylinePath(route);
    const commands = [`M ${pathPoint(route[0])}`];
    for (let segment = 0; segment + 1 < route.length; segment++) {
        const a = route[segment];
        const b = route[segment + 1];
        const length = distance(a, b);
        const ux = (b.x - a.x) / length;
        const uy = (b.y - a.y) / length;
        const sweep = ux > 0 || (ux === 0 && uy > 0) ? 1 : 0;
        for (const { at } of jumpOvers.filter((j) => j.segment === segment)) {
            const before = { x: at.x - ux * radius, y: at.y - uy * radius };
            const after = { x: at.x + ux * radius, y: at.y + uy * radius };
            commands.push(
                `L ${pathPoint(before)}`,
                `A ${num(radius)} ${num(radius)} 0 0 ${sweep} ${pathPoint(after)}`,
            );
        }
        commands.push(`L ${pathPoint(b)}`);
    }
    return commands.join(" ");
}
