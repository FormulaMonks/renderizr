/**
 * Edit mode's commands on a whole view (spec 9.2, 14, 15), each one layout
 * change handed back through `setLayout` like a drop (ADR 18).
 */

import type {
    Dimensions,
    EditedLayout,
    EditedRoute,
    LayoutChange,
} from "../../model/index";
import type { Bounds } from "../geometry/bounds";
import {
    type CanvasCommand,
    centeringShift,
    clampBox,
    clampPoint,
    resizedCanvas,
} from "../geometry/canvas";
import type { Point } from "../geometry/shapes/types";
import { offOrigin } from "../geometry/snapping";
import type { Graph } from "./graph";

export type CalculateOptions = { vertices: boolean };

export type Fields = {
    elements: Record<string, Point>;
    relationships: Record<string, EditedRoute>;
    dimensions?: Dimensions;
    paperSize?: string | null;
};

const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

const sameRoute = (a: readonly Point[], b: readonly Point[]) =>
    a.length === b.length && a.every((point, i) => same(point, b[i]));

const sameSize = (a: Dimensions, b: Dimensions) =>
    a.width === b.width && a.height === b.height;

/** `point` in whole units, never on (0,0) (spec 7.3). */
const saved = ({ x, y }: Point) =>
    offOrigin({ x: Math.round(x) || 0, y: Math.round(y) || 0 });

const shifted = ({ x, y }: Point, by: Point) => ({ x: x + by.x, y: y + by.y });

/**
 * None in an automatic layout: its drawn vertices are Dagre's, never saved by
 * a first edit (spec 8). The first listing of an edge wins.
 */
export function storedRoutes(graph: Graph): Map<string, readonly Point[]> {
    const routes = new Map<string, readonly Point[]>();
    if (graph.layout === "automatic") return routes;
    for (const edge of graph.edges)
        if (edge.vertices.length > 0 && !routes.has(edge.key))
            routes.set(edge.key, edge.vertices);
    return routes;
}

/**
 * The first change carries every element and the canvas, so the view looks
 * the same after a reload (spec 7.3, 14).
 */
export const isFirstChange = (graph: Graph, edited: EditedLayout | undefined) =>
    graph.elements.some((e) => !edited?.elements?.[e.id]);

export function firstChangeFields(
    graph: Graph,
    edited: EditedLayout | undefined,
) {
    const before: Fields = { elements: {}, relationships: {} };
    const after: Fields = { elements: {}, relationships: {} };
    if (!isFirstChange(graph, edited)) return { before, after };
    for (const { id, x, y } of graph.elements) {
        before.elements[id] = { x, y };
        after.elements[id] = saved({ x, y });
    }
    before.dimensions = graph.canvas;
    after.dimensions = graph.canvas;
    return { before, after };
}

function editedLayoutOf({
    elements,
    relationships,
    ...rest
}: Fields): EditedLayout {
    return {
        ...(Object.keys(elements).length > 0 && { elements }),
        ...(Object.keys(relationships).length > 0 && { relationships }),
        ...rest,
    };
}

export const fieldsChange = (
    view: string,
    before: Fields,
    after: Fields,
): LayoutChange => ({
    view,
    before: editedLayoutOf(before),
    after: editedLayoutOf(after),
});

function shiftAll(graph: Graph, shift: Point, before: Fields, after: Fields) {
    if (shift.x === 0 && shift.y === 0) return;
    for (const { id, x, y } of graph.elements) {
        before.elements[id] = { x, y };
        after.elements[id] = saved(shifted({ x, y }, shift));
    }
    for (const [key, vertices] of storedRoutes(graph)) {
        before.relationships[key] = { vertices };
        after.relationships[key] = {
            vertices: vertices.map((v) => shifted(v, shift)),
        };
    }
}

/** Decrease and Increase delete `paperSize`; Auto keeps it (spec 14). */
export function canvasChange(
    view: string,
    graph: Graph,
    edited: EditedLayout | undefined,
    command: CanvasCommand,
    recenter: boolean,
): LayoutChange | null {
    const { before, after } = firstChangeFields(graph, edited);
    const dimensions = resizedCanvas(command, graph.canvas, graph.bounds);
    const shift = recenter
        ? centeringShift(dimensions, graph.bounds)
        : { x: 0, y: 0 };
    const deletesPaper =
        command !== "auto" &&
        (edited?.paperSize !== undefined
            ? edited.paperSize !== null
            : graph.paperSize !== undefined);
    if (
        sameSize(dimensions, graph.canvas) &&
        !deletesPaper &&
        shift.x === 0 &&
        shift.y === 0 &&
        Object.keys(after.elements).length === 0
    )
        return null;

    before.dimensions = graph.canvas;
    after.dimensions = dimensions;
    if (deletesPaper) {
        before.paperSize = edited?.paperSize ?? graph.paperSize;
        after.paperSize = null;
    }
    shiftAll(graph, shift, before, after);
    return fieldsChange(view, before, after);
}

/** "Bring elements back onto the diagram" (spec 15). */
export function bringBackChange(
    view: string,
    graph: Graph,
    edited: EditedLayout | undefined,
): LayoutChange | null {
    const { before, after } = firstChangeFields(graph, edited);
    let changed = false;
    for (const { id, x, y, width, height } of graph.elements) {
        const to = saved(clampBox({ x, y }, { width, height }, graph.canvas));
        if (same(to, { x, y })) continue;
        changed = true;
        before.elements[id] = { x, y };
        after.elements[id] = to;
    }
    for (const [key, vertices] of storedRoutes(graph)) {
        const to = vertices.map((v) => clampPoint(v, graph.canvas));
        if (sameRoute(to, vertices)) continue;
        changed = true;
        before.relationships[key] = { vertices };
        after.relationships[key] = { vertices: to };
    }
    if (!changed) return null;
    return fieldsChange(view, before, after);
}

/**
 * "Calculate layout" (spec 15): centering on an Auto canvas keeps every element
 * off (0,0). Always one change, so one undo restores it all.
 */
export function calculatedChange(
    view: string,
    graph: Graph,
    calculated: Graph,
    options: CalculateOptions,
): LayoutChange {
    const rounded = (point: Point) => ({
        x: Math.round(point.x) || 0,
        y: Math.round(point.y) || 0,
    });
    const content: Bounds = calculated.bounds;
    const dimensions = resizedCanvas("auto", graph.canvas, content);
    const shift = centeringShift(dimensions, content);

    const before: Fields = {
        elements: {},
        relationships: {},
        dimensions: graph.canvas,
    };
    const after: Fields = { elements: {}, relationships: {}, dimensions };
    for (const { id, x, y } of graph.elements) before.elements[id] = { x, y };
    for (const { id, x, y } of calculated.elements)
        after.elements[id] = offOrigin(rounded(shifted({ x, y }, shift)));

    const stored = storedRoutes(graph);
    for (const edge of calculated.edges) {
        if (after.relationships[edge.key]) continue;
        before.relationships[edge.key] = {
            vertices: stored.get(edge.key) ?? [],
        };
        after.relationships[edge.key] = {
            vertices: options.vertices
                ? edge.vertices.map((v) => rounded(shifted(v, shift)))
                : [],
        };
    }
    return fieldsChange(view, before, after);
}
