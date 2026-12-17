/**
 * The router (ADR 8): routes every edge of a view in one synchronous pass
 * (spec 10.12). Pure, so the layout editor can rerun it when something moves.
 */

import type { Point, Rect, ShapeGeometry, Side } from "../shapes/types";
import {
    directRoute,
    isStraightClear,
    obstaclePadding,
    obstaclesFor,
    orthogonalRoute,
    orthogonalThrough,
} from "./avoid";
import { type Cubic, cubicRoute, curvedRoute, curvePath } from "./curve";
import { type JumpOver, jumpOversOf, jumpPath, jumpRadius } from "./jumps";
import { type Corner, cornerEnd, loopCorner, selfLoop } from "./loops";
import {
    centerOf,
    type DrawnRoute,
    distance,
    endHeading,
    isHorizontal,
    onOutline,
    outward,
    polylinePath,
    type RoutingMode,
    SIDES,
    sidePoint,
} from "./path";
import {
    chooseSides,
    type EdgeEnd,
    type EdgeRoom,
    type EdgeSides,
    facingSide,
    fitRoom,
    spreadEnds,
} from "./sides";

export type { RoutingMode };

/** Boundaries are never one. */
export type RoutingElement = {
    id: string;
    /** Top-left, in model units. */
    x: number;
    y: number;
    geometry: ShapeGeometry;
    /** The sides its edge ends may take; all four by default. */
    sides?: readonly Side[];
    /** How far below its geometry an end on its bottom sits, past its name. */
    below?: number;
};

export type RoutingEdge = {
    key: string;
    sourceId: string;
    targetId: string;
    routing: RoutingMode;
    /** Any vertex at all turns avoidance off. */
    vertices: Point[];
    jump: boolean;
    /** Pads obstacles, sizes jump-overs and shortens the line at its target. */
    thickness: number;
    /** Mermaid only: ends spread evenly around their sides' middles. */
    centered?: boolean;
    /** Provider view only: facing sides run straight where an end can move. */
    straight?: boolean;
    /** Mermaid only. Without it the line stops `thickness` short of its target. */
    ends?: { source: EndFit; target: EndFit };
};

/** Spec: End markers. */
export type EndFit = {
    /** How far the end runs straight out of its side before it may bend. */
    room: number;
    /** The least `room` shrinks to between close facing sides. */
    length: number;
    inset: number;
    width: number;
};

/** The path stops `thickness` short so the arrowhead covers its butt end. */
export type RoutedEdge = DrawnRoute & {
    key: string;
    /** Unit vector along the last segment, toward the target. */
    heading: Point;
};

type RouteDraft = { route: Point[]; cubics?: Cubic[] };

type Loop = { corner: Corner; nest: number };

export function routingModeOf(name: string | undefined): RoutingMode {
    return name === "Orthogonal" || name === "Curved" ? name : "Direct";
}

const boxOf = ({ x, y, geometry }: RoutingElement): Rect => ({
    x,
    y,
    width: geometry.width,
    height: geometry.height,
});

const pastBelow = (element: RoutingElement, side: Side, point: Point) =>
    side === "bottom" && element.below
        ? { x: point.x, y: point.y + element.below }
        : point;

/** Where an end on `side` lands on `element`'s drawn shape (spec 10.5). */
const endOn = (element: RoutingElement, side: Side, along: number): Point =>
    pastBelow(element, side, onOutline(element, element.geometry, side, along));

const sourceEnd = (index: number) => `${index}:source`;
const targetEnd = (index: number) => `${index}:target`;

const roomOf = ({ ends }: RoutingEdge): EdgeRoom => ({
    source: ends?.source.room ?? 0,
    target: ends?.target.room ?? 0,
    ...(ends && {
        least: { source: ends.source.length, target: ends.target.length },
    }),
});

const offset = (point: Point, direction: Point, by: number): Point => ({
    x: point.x + direction.x * by,
    y: point.y + direction.y * by,
});

const straightCubic = (from: Point, to: Point): Cubic => ({
    from,
    c1: { x: from.x + (to.x - from.x) / 3, y: from.y + (to.y - from.y) / 3 },
    c2: {
        x: from.x + ((to.x - from.x) * 2) / 3,
        y: from.y + ((to.y - from.y) * 2) / 3,
    },
    to,
});

export function routeView(
    elements: RoutingElement[],
    edges: RoutingEdge[],
): RoutedEdge[] {
    const byId = new Map(elements.map((element) => [element.id, element]));
    const elementsOf = (edge: RoutingEdge) => {
        const source = byId.get(edge.sourceId);
        const target = byId.get(edge.targetId);
        if (!source || !target) {
            throw new Error(
                `Edge ${edge.key} joins ${edge.sourceId} and ${edge.targetId}; expected both among the elements routed`,
            );
        }
        return { source, target };
    };

    /* ---------------- sides */

    const sides = new Map<number, EdgeSides>();
    const rooms = new Map<number, EdgeRoom>();
    const edgeEndsOn = new Map<string, EdgeEnd[]>();
    const addEnd = (elementId: string, end: EdgeEnd) =>
        edgeEndsOn.set(elementId, [...(edgeEndsOn.get(elementId) ?? []), end]);
    for (const [index, edge] of edges.entries()) {
        const { source, target } = elementsOf(edge);
        if (source === target) continue;
        const from = boxOf(source);
        const to = boxOf(target);
        const { vertices } = edge;
        const others = elements
            .filter((element) => element !== source && element !== target)
            .map(boxOf);
        const padding = obstaclePadding(edge.thickness);
        const chosen = vertices.length
            ? {
                  source: facingSide(from, vertices[0]),
                  target: facingSide(to, vertices[vertices.length - 1]),
              }
            : chooseSides(
                  from,
                  to,
                  edge.routing,
                  (a, b) => isStraightClear(a, b, others, [from, to], padding),
                  roomOf(edge),
                  { source: source.sides, target: target.sides },
              );
        sides.set(index, chosen);
        rooms.set(
            index,
            vertices.length
                ? roomOf(edge)
                : fitRoom(from, to, chosen, roomOf(edge)),
        );
        addEnd(source.id, {
            id: sourceEnd(index),
            side: chosen.source,
            far: vertices[0] ?? centerOf(to),
            order: index,
            routed: vertices.length > 0,
            ...(edge.centered && { centered: true }),
            ...(edge.ends && { apart: edge.ends.source.width }),
        });
        addEnd(target.id, {
            id: targetEnd(index),
            side: chosen.target,
            far: vertices[vertices.length - 1] ?? centerOf(from),
            order: index,
            routed: vertices.length > 0,
            ...(edge.centered && { centered: true }),
            ...(edge.ends && { apart: edge.ends.target.width }),
        });
    }

    /* ---------------- loop corners */

    // Count ends before any loop's own join, so every loop on an element
    // shares one corner and nests (spec 10.7).
    const loops = new Map<number, Loop>();
    const corners = new Map<string, Corner>();
    const nests = new Map<string, number>();
    for (const [index, edge] of edges.entries()) {
        const { source, target } = elementsOf(edge);
        if (source !== target) continue;
        let corner = corners.get(source.id);
        if (!corner) {
            const endCounts = Object.fromEntries(
                SIDES.map((side) => [side, 0]),
            ) as Record<Side, number>;
            for (const end of edgeEndsOn.get(source.id) ?? []) {
                endCounts[end.side]++;
            }
            corner = loopCorner(endCounts);
            corners.set(source.id, corner);
        }
        const nest = nests.get(source.id) ?? 0;
        nests.set(source.id, nest + 1);
        loops.set(index, { corner, nest });
        // A loop's far end is its own element; `toward` places it instead.
        const far = centerOf(boxOf(source));
        const [leave, enter] = corner;
        addEnd(source.id, {
            id: sourceEnd(index),
            side: leave,
            far,
            order: index,
            toward: cornerEnd(leave, corner),
        });
        addEnd(source.id, {
            id: targetEnd(index),
            side: enter,
            far,
            order: index,
            toward: cornerEnd(enter, corner),
        });
    }

    /* ---------------- spreading */

    const along = new Map<string, number>();
    for (const element of elements) {
        const spread = spreadEnds(
            edgeEndsOn.get(element.id) ?? [],
            element.geometry.spans,
            boxOf(element),
        );
        for (const [id, position] of spread) along.set(id, position);
    }
    alignFacingEnds(edges, sides, loops, edgeEndsOn, elementsOf, along);
    const roomAt = (index: number) => rooms.get(index) ?? roomOf(edges[index]);
    const sourceAlong = (index: number) => along.get(sourceEnd(index)) ?? 0;
    const targetAlong = (index: number) => along.get(targetEnd(index)) ?? 0;

    /* ---------------- routes */

    const draftOf = (index: number): RouteDraft => {
        const edge = edges[index];
        const { source, target } = elementsOf(edge);
        const loop = loops.get(index);
        if (loop) {
            return loopOf(
                source,
                edge.routing,
                loop,
                sourceAlong(index),
                targetAlong(index),
                roomOf(edge),
            );
        }
        return routeOf(
            edge,
            source,
            target,
            sides.get(index)!,
            sourceAlong(index),
            targetAlong(index),
            elements,
            roomAt(index),
        );
    };
    const drafts = edges.map((_, index) => draftOf(index));

    /* ---------------- shared lines */

    // Two Mermaid edges never share a line: a lone end moves along its side
    // and the move stays only if it parts them without joining another.
    const separable = (index: number) =>
        edges[index].centered === true &&
        !loops.has(index) &&
        !edges[index].vertices.length;
    const sharesWithAny = (index: number) =>
        drafts.some(
            (other, j) =>
                j !== index &&
                separable(j) &&
                sharesRun(drafts[index].route, other.route),
        );
    const separate = (index: number, from: number): boolean => {
        const chosen = sides.get(index);
        if (!chosen) return false;
        const { source, target } = elementsOf(edges[index]);
        const ends = [
            {
                element: source,
                side: chosen.source,
                id: sourceEnd(index),
                far: target,
            },
            {
                element: target,
                side: chosen.target,
                id: targetEnd(index),
                far: source,
            },
        ];
        for (const end of ends) {
            const onSide = (edgeEndsOn.get(end.element.id) ?? []).filter(
                (e) => e.side === end.side,
            );
            const span = end.element.geometry.spans[end.side];
            if (onSide.length !== 1 || !span) continue;
            const was = along.get(end.id) ?? 0;
            const axis = isHorizontal(end.side) ? "x" : "y";
            const toward = Math.sign(
                centerOf(boxOf(end.far))[axis] -
                    centerOf(boxOf(end.element))[axis],
            );
            const moved = Math.min(
                span.to,
                Math.max(span.from, was + (toward || 1) * SHARED_LINE_STEP),
            );
            if (moved === was) continue;
            const before = drafts[index];
            along.set(end.id, moved);
            drafts[index] = draftOf(index);
            if (
                !sharesRun(drafts[index].route, drafts[from].route) &&
                !sharesWithAny(index)
            ) {
                return true;
            }
            along.set(end.id, was);
            drafts[index] = before;
        }
        return false;
    };
    for (const i of edges.keys()) {
        for (let j = i + 1; j < edges.length; j++) {
            if (!separable(i) || !separable(j)) continue;
            if (!sharesRun(drafts[i].route, drafts[j].route)) continue;
            if (!separate(j, i)) separate(i, j);
        }
    }

    /* ---------------- jump-overs */

    const jumps = (edge: RoutingEdge) => edge.jump && edge.routing !== "Curved";
    // No jump-over sits on any edge's straight end.
    const straightEnds: [Point, Point][] = [];
    for (const index of edges.keys()) {
        const { route } = drafts[index];
        const room = roomAt(index);
        if (room.source > 0) {
            const back = endHeading([...route].reverse());
            straightEnds.push([route[0], offset(route[0], back, -room.source)]);
        }
        if (room.target > 0) {
            const end = route[route.length - 1];
            straightEnds.push([
                end,
                offset(end, endHeading(route), -room.target),
            ]);
        }
    }
    return edges.map((edge, index) => {
        const { route, cubics } = drafts[index];
        const { key, thickness } = edge;
        const heading = endHeading(route);
        const end = route[route.length - 1];
        const lineEnd = offset(
            end,
            heading,
            -(edge.ends?.target.inset ?? thickness),
        );
        const startInset = edge.ends?.source.inset ?? 0;
        const lineStart = startInset
            ? offset(route[0], endHeading([...route].reverse()), -startInset)
            : route[0];
        if (cubics) {
            const pieces = [
                { ...cubics[0], from: lineStart },
                ...cubics.slice(1),
            ];
            const last = pieces[pieces.length - 1];
            const path = curvePath([
                ...pieces.slice(0, -1),
                { ...last, to: lineEnd },
            ]);
            return { key, route, heading, path };
        }
        const line = [lineStart, ...route.slice(1, -1), lineEnd];
        if (!jumps(edge)) {
            return { key, route, heading, path: polylinePath(line) };
        }
        // Of two jumping edges the later draws the jump-over; a non-jumping
        // edge, Curved included, is always jumped.
        const others: Point[][] = [];
        for (const [other, { route: theirs }] of drafts.entries()) {
            if (other === index || (jumps(edges[other]) && other > index)) {
                continue;
            }
            others.push(theirs);
        }
        const radius = jumpRadius(thickness);
        const room = roomAt(index);
        const jumpOvers = jumpOversOf(route, others, radius).filter(
            (jump) =>
                !onStraightEnd(jump, route, room, radius) &&
                !straightEnds.some(([a, b]) => isOnSegment(jump.at, a, b)),
        );
        return {
            key,
            route,
            heading,
            path: jumpPath(line, jumpOvers, radius),
        };
    });
}

const ON_SEGMENT = 1e-3;

function isOnSegment(point: Point, a: Point, b: Point): boolean {
    const length = distance(a, b);
    if (!length) return distance(point, a) < ON_SEGMENT;
    const ux = (b.x - a.x) / length;
    const uy = (b.y - a.y) / length;
    const dx = point.x - a.x;
    const dy = point.y - a.y;
    const t = dx * ux + dy * uy;
    return (
        Math.abs(dx * uy - dy * ux) < ON_SEGMENT &&
        t > -ON_SEGMENT &&
        t < length + ON_SEGMENT
    );
}

function onStraightEnd(
    { segment, at }: JumpOver,
    route: Point[],
    room: EdgeRoom,
    radius: number,
): boolean {
    if (!(room.source > 0 || room.target > 0)) return false;
    let before = distance(route[segment], at);
    for (let i = 0; i < segment; i++) {
        before += distance(route[i], route[i + 1]);
    }
    let total = 0;
    for (let i = 0; i + 1 < route.length; i++) {
        total += distance(route[i], route[i + 1]);
    }
    return (
        (room.source > 0 && before - radius < room.source) ||
        (room.target > 0 && total - before - radius < room.target)
    );
}

const SHARED_LINE_STEP = 30;

function sharesRun(a: Point[], b: Point[]): boolean {
    const runs = (route: Point[]) =>
        route.slice(1).flatMap((end, i) => {
            const start = route[i];
            if (
                Math.abs(start.y - end.y) < 0.5 &&
                Math.abs(start.x - end.x) > 0.5
            ) {
                return [
                    {
                        horizontal: true,
                        at: start.y,
                        from: Math.min(start.x, end.x),
                        to: Math.max(start.x, end.x),
                    },
                ];
            }
            if (
                Math.abs(start.x - end.x) < 0.5 &&
                Math.abs(start.y - end.y) > 0.5
            ) {
                return [
                    {
                        horizontal: false,
                        at: start.x,
                        from: Math.min(start.y, end.y),
                        to: Math.max(start.y, end.y),
                    },
                ];
            }
            return [];
        });
    const theirs = runs(b);
    return runs(a).some((p) =>
        theirs.some(
            (q) =>
                p.horizontal === q.horizontal &&
                Math.abs(p.at - q.at) < 0.5 &&
                Math.min(p.to, q.to) - Math.max(p.from, q.from) > 0.5,
        ),
    );
}

/**
 * A lone end of a Mermaid edge between facing sides moves to face its
 * off-center partner, so the edge runs straight. Mutates `along`.
 */
function alignFacingEnds(
    edges: RoutingEdge[],
    sides: Map<number, EdgeSides>,
    loops: Map<number, Loop>,
    edgeEndsOn: Map<string, EdgeEnd[]>,
    elementsOf: (edge: RoutingEdge) => {
        source: RoutingElement;
        target: RoutingElement;
    },
    along: Map<string, number>,
): void {
    const facing = (a: Side, b: Side) =>
        outward(a).x === -outward(b).x && outward(a).y === -outward(b).y;
    const alone = (element: RoutingElement, side: Side) =>
        (edgeEndsOn.get(element.id) ?? []).filter((end) => end.side === side)
            .length === 1;
    for (const [index, edge] of edges.entries()) {
        const chosen = sides.get(index);
        if (!(edge.centered || edge.straight) || loops.has(index) || !chosen)
            continue;
        if (!facing(chosen.source, chosen.target)) continue;
        const { source, target } = elementsOf(edge);
        const ends = [
            { element: source, side: chosen.source, id: sourceEnd(index) },
            { element: target, side: chosen.target, id: targetEnd(index) },
        ];
        const origin = (element: RoutingElement, side: Side) =>
            isHorizontal(side) ? boxOf(element).x : boxOf(element).y;
        for (const [mover, partner] of [ends, [...ends].reverse()]) {
            if (!alone(mover.element, mover.side)) continue;
            const span = mover.element.geometry.spans[mover.side];
            const at =
                origin(partner.element, partner.side) +
                (along.get(partner.id) ?? 0) -
                origin(mover.element, mover.side);
            if (!span || at < span.from || at > span.to) continue;
            along.set(mover.id, at);
            break;
        }
    }
}

function routeOf(
    edge: RoutingEdge,
    source: RoutingElement,
    target: RoutingElement,
    sides: EdgeSides,
    sourceAlong: number,
    targetAlong: number,
    elements: RoutingElement[],
    room: EdgeRoom,
): RouteDraft {
    const from = boxOf(source);
    const to = boxOf(target);
    const start = pastBelow(
        source,
        sides.source,
        sidePoint(from, sides.source, sourceAlong),
    );
    const end = pastBelow(
        target,
        sides.target,
        sidePoint(to, sides.target, targetAlong),
    );
    const others = elements
        .filter((element) => element !== source && element !== target)
        .map(boxOf);
    const padding = obstaclePadding(edge.thickness);
    const { vertices } = edge;
    if (!vertices.length && (room.source > 0 || room.target > 0)) {
        return straightEndRoute(
            edge,
            source,
            target,
            sides,
            sourceAlong,
            targetAlong,
            others,
            room,
        );
    }

    let points: Point[];
    if (edge.routing === "Orthogonal") {
        points = vertices.length
            ? orthogonalThrough(
                  [start, ...vertices, end],
                  sides.source,
                  sides.target,
              )
            : orthogonalRoute(
                  start,
                  sides.source,
                  end,
                  sides.target,
                  others,
                  [from, to],
                  padding,
              );
    } else {
        points = vertices.length
            ? [start, ...vertices, end]
            : directRoute(start, end, others, [from, to], padding);
    }
    // The arrowhead's tip lands on the drawn shape, not its box (spec 10.5).
    points[0] = endOn(source, sides.source, sourceAlong);
    points[points.length - 1] = endOn(target, sides.target, targetAlong);

    if (edge.routing !== "Curved") return { route: points };
    // Clear the padded elements, as the Direct route under it did (spec 10.2).
    return curvedRoute(
        points,
        vertices.length ? [] : obstaclesFor(others, [start, end], padding),
    );
}

/** Routes between straight stubs `room` out of each side (spec: End markers). */
function straightEndRoute(
    edge: RoutingEdge,
    source: RoutingElement,
    target: RoutingElement,
    sides: EdgeSides,
    sourceAlong: number,
    targetAlong: number,
    others: Rect[],
    room: EdgeRoom,
): RouteDraft {
    const from = boxOf(source);
    const to = boxOf(target);
    const stub = (box: Rect, side: Side, at: number, by: number) =>
        offset(sidePoint(box, side, at), outward(side), by);
    const leave = stub(from, sides.source, sourceAlong, room.source);
    const enter = stub(to, sides.target, targetAlong, room.target);
    const padding = obstaclePadding(edge.thickness);
    const between =
        edge.routing === "Orthogonal"
            ? orthogonalRoute(
                  leave,
                  sides.source,
                  enter,
                  sides.target,
                  others,
                  [from, to],
                  padding,
                  true,
              )
            : directRoute(leave, enter, others, [from, to], padding, true);
    // Onto the drawn shape, keeping the stubs straight (spec 10.5).
    const start = endOn(source, sides.source, sourceAlong);
    const end = endOn(target, sides.target, targetAlong);
    if (edge.routing !== "Curved") {
        return { route: [start, ...between, end] };
    }
    const curve = curvedRoute(
        between,
        obstaclesFor(others, [leave, enter], padding, true),
    );
    return {
        route: [start, ...curve.route, end],
        cubics: [
            straightCubic(start, leave),
            ...curve.cubics,
            straightCubic(enter, end),
        ],
    };
}

function loopOf(
    element: RoutingElement,
    mode: RoutingMode,
    { corner, nest }: Loop,
    leaveAlong: number,
    enterAlong: number,
    room: EdgeRoom,
): RouteDraft {
    const reach = Math.max(room.source, room.target);
    const points = selfLoop(
        boxOf(element),
        element.geometry,
        corner,
        leaveAlong,
        enterAlong,
        nest,
        mode,
        reach,
    );
    if (mode !== "Curved") return { route: points };
    const [start, c1, c2, end] = points;
    if (!reach) return cubicRoute(start, c1, c2, end);
    const [leave, enter] = corner;
    const out = outward(leave);
    const into = outward(enter);
    const first = offset(start, out, reach);
    const last = offset(end, into, reach);
    const bow = cubicRoute(
        first,
        offset(c1, out, reach),
        offset(c2, into, reach),
        last,
    );
    return {
        route: [start, ...bow.route, end],
        cubics: [
            straightCubic(start, first),
            ...bow.cubics,
            straightCubic(last, end),
        ],
    };
}
