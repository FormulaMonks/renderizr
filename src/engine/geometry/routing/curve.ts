/**
 * Curved routes (spec 10.2, 10.3): a Catmull–Rom spline through a Direct
 * route or vertices, eased off where it would swing into a padded element.
 */

import type { Point, Rect } from "../shapes/types";
import { pathPoint, routeCrosses } from "./path";

export type Cubic = { from: Point; c1: Point; c2: Point; to: Point };

/** Path data is written from `cubics` once the line's end is known. */
export type CurvedRoute = { route: Point[]; cubics: Cubic[] };

/** Past the last, the curve is the straight segments between the points. */
const TENSIONS = [1, 0.5, 0.25];

/** Per cubic piece. */
const SAMPLES = 16;

function smooth(points: Point[], tension: number): Cubic[] {
    const cubics: Cubic[] = [];
    for (let i = 0; i + 1 < points.length; i++) {
        const before = points[i - 1] ?? points[i];
        const from = points[i];
        const to = points[i + 1];
        const after = points[i + 2] ?? to;
        const k = tension / 6;
        cubics.push({
            from,
            c1: {
                x: from.x + (to.x - before.x) * k,
                y: from.y + (to.y - before.y) * k,
            },
            c2: {
                x: to.x - (after.x - from.x) * k,
                y: to.y - (after.y - from.y) * k,
            },
            to,
        });
    }
    return cubics;
}

const pointOn = ({ from, c1, c2, to }: Cubic, t: number): Point => {
    const s = 1 - t;
    const a = s * s * s;
    const b = 3 * s * s * t;
    const c = 3 * s * t * t;
    const d = t * t * t;
    return {
        x: a * from.x + b * c1.x + c * c2.x + d * to.x,
        y: a * from.y + b * c1.y + c * c2.y + d * to.y,
    };
};

function sample(cubics: Cubic[]): Point[] {
    const points: Point[] = [];
    for (const cubic of cubics) {
        points.push(cubic.from);
        for (let step = 1; step < SAMPLES; step++) {
            points.push(pointOn(cubic, step / SAMPLES));
        }
    }
    points.push(cubics[cubics.length - 1].to);
    return points;
}

export const curvePath = (cubics: Cubic[]): string =>
    [
        `M ${pathPoint(cubics[0].from)}`,
        ...cubics.map(
            ({ c1, c2, to }) =>
                `C ${pathPoint(c1)} ${pathPoint(c2)} ${pathPoint(to)}`,
        ),
    ].join(" ");

/** The first tension clear of `obstacles` wins (spec 10.2). */
export function curvedRoute(points: Point[], obstacles: Rect[]): CurvedRoute {
    let cubics = smooth(points, 0);
    for (const tension of TENSIONS) {
        const candidate = smooth(points, tension);
        const route = sample(candidate);
        if (!obstacles.some((box) => routeCrosses(route, box))) {
            cubics = candidate;
            break;
        }
    }
    return { route: sample(cubics), cubics };
}

/** How a Curved self-relationship loops. */
export function cubicRoute(
    from: Point,
    c1: Point,
    c2: Point,
    to: Point,
): CurvedRoute {
    const cubics = [{ from, c1, c2, to }];
    return { route: sample(cubics), cubics };
}
