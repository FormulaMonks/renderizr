/**
 * The engine report (spec 15.1): the geometry the island drew, which the
 * acceptance harness checks without reading pixels (ADR 11).
 */

import type { Graph, Point } from "./graph";

export type ReportedElement = {
    id: string;
    shape: string;
    x: number;
    y: number;
    width: number;
    height: number;
};

export type ReportedBoundary = {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    children: string[];
};

export type ReportedEdge = {
    key: string;
    id: string;
    sourceId: string;
    targetId: string;
    order?: string;
    routedByAuthor: boolean;
    route: Point[];
};

export type EngineReport = {
    view: string;
    elements: ReportedElement[];
    boundaries: ReportedBoundary[];
    edges: ReportedEdge[];
};

export function engineReport(graph: Graph): EngineReport {
    return {
        view: graph.key,
        elements: graph.elements.map((element) => ({
            id: element.id,
            shape: element.shape,
            x: element.x,
            y: element.y,
            width: element.width,
            height: element.height,
        })),
        boundaries: graph.boundaries.map((boundary) => ({
            id: boundary.id,
            x: boundary.x,
            y: boundary.y,
            width: boundary.width,
            height: boundary.height,
            children: boundary.children,
        })),
        edges: graph.edges.map((edge) => ({
            key: edge.key,
            id: edge.id,
            sourceId: edge.sourceId,
            targetId: edge.targetId,
            ...(edge.order !== undefined && { order: edge.order }),
            routedByAuthor: edge.vertices.length > 0,
            route: edge.route,
        })),
    };
}
