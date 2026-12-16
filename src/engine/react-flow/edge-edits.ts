/**
 * Edit mode's changes to one edge (spec 12): vertices, edge ends, label
 * position and routing, handed back through `setLayout` like a drop (ADR 18).
 */

import type {
    EditedLayout,
    EditedRoute,
    LayoutChange,
} from "../../model/index";
import type { Bounds } from "../geometry/bounds";
import {
    holdsSide,
    nearestSide,
    sideVertex,
    vertexIndex,
} from "../geometry/edge-editing";
import type { Point, Rect } from "../geometry/shapes/types";
import { fieldsChange, firstChangeFields } from "./commands";
import type { EdgeLine, Graph } from "./graph";

const rounded = ({ x, y }: Point): Point => ({
    x: Math.round(x) || 0,
    y: Math.round(y) || 0,
});

const sameRoute = (a: readonly Point[] = [], b: readonly Point[] = []) =>
    a.length === b.length &&
    a.every((point, i) => point.x === b[i].x && point.y === b[i].y);

const drawnRoute = (edge: EdgeLine, route: EditedRoute): EditedRoute => ({
    ...(route.vertices && { vertices: edge.vertices }),
    ...(route.routing && { routing: edge.routing }),
    ...(route.position !== undefined && { position: edge.labelPosition }),
});

/**
 * `before` holds the fields as drawn, routing from styles included; a view's
 * first change also carries every element and the canvas (spec 7.3, 9.2).
 */
export function routeChange(
    view: string,
    graph: Graph,
    edited: EditedLayout | undefined,
    key: string,
    route: EditedRoute,
): LayoutChange | null {
    const edge = graph.edges.find((each) => each.key === key);
    if (!edge) return null;
    const was = drawnRoute(edge, route);
    if (
        sameRoute(was.vertices, route.vertices) &&
        was.routing === route.routing &&
        was.position === route.position
    )
        return null;
    const { before, after } = firstChangeFields(graph, edited);
    before.relationships[key] = was;
    after.relationships[key] = route;
    return fieldsChange(view, before, after);
}

/** Adds the vertex on the leg of the route that holds `point` (spec 12.3). */
export function withVertex(edge: EdgeLine, point: Point): Point[] {
    const vertices = [...edge.vertices];
    vertices.splice(
        vertexIndex(edge.route, vertices, point),
        0,
        rounded(point),
    );
    return vertices;
}

/**
 * The side vertex replaces the end vertex when that one holds a side, else
 * goes ahead of it (spec 12.4). `reach` is the snap distance in model units.
 */
export function sideChange(
    edge: EdgeLine,
    box: Rect,
    end: "source" | "target",
    pointer: Point,
    reach: number,
): Point[] {
    const vertex = sideVertex(box, nearestSide(box, pointer), pointer, reach);
    const vertices = [...edge.vertices];
    const source = end === "source";
    const nearest = source ? vertices[0] : vertices[vertices.length - 1];
    const replace = nearest !== undefined && holdsSide(box, nearest) ? 1 : 0;
    if (source) vertices.splice(0, replace, vertex);
    else vertices.splice(vertices.length - replace, replace, vertex);
    return vertices;
}

/**
 * What a dragged vertex snaps to (spec 11): elements, other vertices and its
 * edge ends.
 */
export function vertexTargets(
    graph: Graph,
    key: string,
    index: number,
): Bounds[] {
    const point = ({ x, y }: Point): Bounds => ({ x, y, width: 0, height: 0 });
    const targets: Bounds[] = [...graph.elements];
    for (const edge of graph.edges) {
        const own = edge.key === key;
        for (const [i, vertex] of edge.vertices.entries())
            if (!own || i !== index) targets.push(point(vertex));
        if (own) targets.push(point(edge.source), point(edge.target));
    }
    return targets;
}
