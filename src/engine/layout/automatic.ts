/**
 * Automatic layout with Dagre in compound mode (spec 7.1, ADR 4), fed as
 * Structurizr's JointJS adapter feeds it, so its look carries over.
 */
import dagre from "@dagrejs/dagre";

import type { AutomaticLayoutSettings } from "../../model/index";
import type { Bounds, Size } from "../geometry/bounds";
import type { Point } from "../geometry/shapes/types";
import {
    addSubgraphConstraints,
    buildLayerGraph,
    buildLayerMatrix,
    crossCount,
    type Graph,
    initOrder,
    maxRank as maxRankOf,
    range,
    sortSubgraph,
} from "./dagre-order";

export type { Point };

export type LayoutNode = {
    id: string;
    width: number;
    height: number;
    parent?: string;
};

export type LayoutBoundary = {
    id: string;
    parent?: string;
    /** Like a deployment node upstream, which hands it to Dagre first. */
    behind?: boolean;
};

export type LayoutEdge = {
    id: string;
    source: string;
    target: string;
    /** Dagre keeps room for it on a rank of its own between the ends. */
    label?: Size;
};

export type CompoundGraph = {
    nodes: LayoutNode[];
    boundaries: LayoutBoundary[];
    edges: LayoutEdge[];
};

export type LayoutSettings = Pick<
    AutomaticLayoutSettings,
    | "rankDirection"
    | "rankSeparation"
    | "nodeSeparation"
    | "edgeSeparation"
    | "vertices"
>;

export type Layout = {
    /** Top-left corners, not Dagre's centers (spec 7.1). */
    boxes: Map<string, Bounds>;
    /** Source to target, without the two ends. */
    edges: Map<string, Point[]>;
};

const RANK_DIRECTION = {
    TopBottom: "TB",
    BottomTop: "BT",
    LeftRight: "LR",
    RightLeft: "RL",
} as const;

/** The threshold upstream simplifies Dagre's routes with. */
const COLLINEAR_THRESHOLD = 0.001;

/** Network simplex stops scaling past about 125 elements (ADR 14). */
export const LARGE_VIEW_ELEMENTS = 100;

export function rankerFor(
    graph: CompoundGraph,
): "network-simplex" | "tight-tree" {
    return graph.nodes.length > LARGE_VIEW_ELEMENTS
        ? "tight-tree"
        : "network-simplex";
}

/**
 * The order upstream's cells reach Dagre, which breaks ties by it: boundaries
 * drawn behind are sent to the back as made, so the last made comes first.
 */
export function layoutOrder(graph: CompoundGraph): string[] {
    const parent = new Map<string, string | undefined>();
    for (const boundary of graph.boundaries)
        parent.set(boundary.id, boundary.parent);
    for (const node of graph.nodes) parent.set(node.id, node.parent);

    const children = new Map<string, string[]>();
    const seen = new Set<string>();
    const appear = (id: string) => {
        if (seen.has(id)) return;
        const around = parent.get(id);
        if (around !== undefined) appear(around);
        seen.add(id);
        const siblings = children.get(around ?? "") ?? [];
        children.set(around ?? "", [...siblings, id]);
    };
    for (const node of graph.nodes) appear(node.id);
    for (const boundary of graph.boundaries) appear(boundary.id);

    const made = graph.boundaries.filter((b) => b.behind).map((b) => b.id);
    const behind = (ids: string[]) => made.filter((id) => ids.includes(id));
    const rest = (ids: string[]) => ids.filter((id) => !made.includes(id));
    const inside = (id: string) => {
        const ids = children.get(id) ?? [];
        return [...rest(ids), ...behind(ids)];
    };
    const outermost = children.get("") ?? [];

    const order: string[] = [];
    for (const top of [...behind(outermost).reverse(), ...rest(outermost)]) {
        order.push(top);
        const queue = inside(top);
        for (const id of queue) {
            order.push(id);
            queue.push(...inside(id));
        }
    }
    return order;
}

/**
 * Graphlib's node object lists integer-like keys first, so a bare element id
 * would reach Dagre in another order than upstream's cell ids.
 */
const keyOf = (id: string) => `#${id}`;

/**
 * Leaves out edges that end on a boundary: Dagre throws on them, which loses
 * Big Bank's whole Live deployment layout upstream (spec 10.6).
 */
export function layOut(graph: CompoundGraph, settings: LayoutSettings): Layout {
    const g = new dagre.graphlib.Graph({
        compound: true,
        multigraph: true,
        directed: true,
    });
    g.setGraph({
        rankdir: RANK_DIRECTION[settings.rankDirection] ?? "TB",
        ranksep: settings.rankSeparation,
        nodesep: settings.nodeSeparation,
        edgesep: settings.edgeSeparation,
        ranker: rankerFor(graph),
        marginx: 0,
        marginy: 0,
    });
    g.setDefaultEdgeLabel(() => ({}));

    const leaves = new Map(graph.nodes.map((node) => [node.id, node]));
    const parent = new Map<string, string | undefined>();
    for (const boundary of graph.boundaries)
        parent.set(boundary.id, boundary.parent);
    for (const node of graph.nodes) parent.set(node.id, node.parent);
    for (const id of layoutOrder(graph)) {
        const leaf = leaves.get(id);
        g.setNode(
            keyOf(id),
            leaf ? { width: leaf.width, height: leaf.height } : {},
        );
        const around = parent.get(id);
        if (around) g.setParent(keyOf(id), keyOf(around));
    }

    const edges = graph.edges.filter(
        (e) => leaves.has(e.source) && leaves.has(e.target),
    );
    for (const edge of edges)
        g.setEdge(
            keyOf(edge.source),
            keyOf(edge.target),
            {
                minlen: 1,
                weight: 1,
                labelpos: "c",
                labeloffset: 0,
                width: edge.label?.width ?? 0,
                height: edge.label?.height ?? 0,
            },
            edge.id,
        );

    dagre.layout(g, {
        customOrder: (layoutGraph, dagreOrder) => {
            dagreOrder(layoutGraph, {});
            if (!placesEachOnce(layoutGraph)) order(layoutGraph);
        },
    });

    const boxes = new Map<string, Bounds>();
    for (const node of graph.nodes) {
        const placed = g.node(keyOf(node.id));
        boxes.set(node.id, {
            x: placed.x - node.width / 2,
            y: placed.y - node.height / 2,
            width: node.width,
            height: node.height,
        });
    }

    const routes = new Map<string, Point[]>();
    for (const edge of edges) {
        const { points = [] } = g.edge(
            keyOf(edge.source),
            keyOf(edge.target),
            edge.id,
        );
        routes.set(
            edge.id,
            settings.vertices
                ? simplify(points, COLLINEAR_THRESHOLD)
                      .slice(1, -1)
                      .map(({ x, y }) => ({ x, y }))
                : [],
        );
    }
    return { boxes, edges: routes };
}

type Ranked = {
    rank?: number;
    minRank?: number;
    maxRank?: number;
    order: number;
};
const ranked = (g: Graph, v: string) => g.node(v) as unknown as Ranked;

/**
 * Dagre's ordering step (`lib/order/index.ts`, 3.1.1), except no constraint
 * closes a cycle, which makes Dagre drop boundaries from a rank and throw.
 */
function order(g: Graph): void {
    const maxRank = maxRankOf(g);
    const nodesByRank = new Map<number, string[]>();
    const addToRank = (rank: number, v: string) => {
        const nodes = nodesByRank.get(rank);
        if (nodes) nodes.push(v);
        else nodesByRank.set(rank, [v]);
    };
    for (const v of g.nodes()) {
        const { rank, minRank, maxRank: last } = ranked(g, v);
        if (typeof rank === "number") addToRank(rank, v);
        if (typeof minRank === "number" && typeof last === "number")
            for (let r = minRank; r <= last; r++)
                if (r !== rank) addToRank(r, v);
    }
    const layerGraphs = (
        ranks: number[],
        relationship: "inEdges" | "outEdges",
    ) =>
        ranks.map((rank) =>
            buildLayerGraph(g, rank, relationship, nodesByRank.get(rank) ?? []),
        );
    const down = layerGraphs(range(1, maxRank + 1), "inEdges");
    const up = layerGraphs(range(maxRank - 1, -1, -1), "outEdges");

    assignOrder(g, initOrder(g));
    let bestCrossings = Number.POSITIVE_INFINITY;
    let best: string[][] = [];
    for (let i = 0, lastBest = 0; lastBest < 4; ++i, ++lastBest) {
        sweep(i % 2 ? down : up, i % 4 >= 2);
        const layering = buildLayerMatrix(g);
        const crossings = crossCount(g, layering);
        if (crossings < bestCrossings) {
            lastBest = 0;
            best = layering;
            bestCrossings = crossings;
        } else if (crossings === bestCrossings) {
            best = layering;
        }
    }
    assignOrder(g, best);
}

function placesEachOnce(g: Graph): boolean {
    const counts = new Map<number, number>();
    for (const v of g.nodes()) {
        const { rank } = ranked(g, v);
        if (rank !== undefined) counts.set(rank, (counts.get(rank) ?? 0) + 1);
    }
    // Two nodes in one place leave a hole in the sparse layer, which `every`
    // would skip.
    return buildLayerMatrix(g).every((layer, rank) => {
        if (layer.length !== (counts.get(rank) ?? 0)) return false;
        for (let i = 0; i < layer.length; i++)
            if (layer[i] === undefined) return false;
        return true;
    });
}

/** Ties break right; with `switchBias`, a rank that broke one flips it. */
function sweep(layerGraphs: Graph[], switchBias: boolean): void {
    let biasRight = true;
    const constraints = new dagre.graphlib.Graph();
    const setEdge = constraints.setEdge.bind(constraints);
    constraints.setEdge = ((v: string, w: string) =>
        reaches(constraints, w, v)
            ? constraints
            : setEdge(v, w)) as typeof constraints.setEdge;
    for (const lg of layerGraphs) {
        const { root } = lg.graph() as { root: string };
        const { result, usedBias } = sortSubgraph(
            lg,
            root,
            constraints,
            biasRight,
        );
        if (switchBias && usedBias) biasRight = !biasRight;
        const { vs } = result;
        vs.forEach((v, i) => {
            ranked(lg, v).order = i;
        });
        addSubgraphConstraints(lg, constraints, vs);
    }
}

function reaches(g: Graph, from: string, to: string): boolean {
    const seen = new Set([from]);
    const stack = [from];
    for (let v = stack.pop(); v !== undefined; v = stack.pop()) {
        if (v === to) return true;
        for (const w of g.successors(v) ?? [])
            if (!seen.has(w)) {
                seen.add(w);
                stack.push(w);
            }
    }
    return false;
}

function assignOrder(g: Graph, layering: string[][]): void {
    for (const layer of layering)
        layer.forEach((v, i) => {
            ranked(g, v).order = i;
        });
}

/** Drops each point within `threshold` of the line from last kept to next. */
export function simplify(points: Point[], threshold: number): Point[] {
    if (points.length < 3) return points;
    const kept = [points[0]];
    for (let i = 1; i < points.length - 1; i++) {
        const a = kept[kept.length - 1];
        const b = points[i];
        const c = points[i + 1];
        const length = Math.hypot(c.x - a.x, c.y - a.y);
        const distance =
            length === 0
                ? Math.hypot(b.x - a.x, b.y - a.y)
                : Math.abs(
                      (c.x - a.x) * (a.y - b.y) - (a.x - b.x) * (c.y - a.y),
                  ) / length;
        if (distance > threshold) kept.push(b);
    }
    kept.push(points[points.length - 1]);
    return kept;
}

/* ------------------------------------------------------- Mermaid diagrams */

export type ClusterOptions = {
    /** Includes the boundary's padding and label band. */
    boxFor: (
        id: string,
        placed: ReadonlyMap<string, Bounds>,
    ) => Bounds | undefined;
    direction: (id: string) => LayoutSettings["rankDirection"] | undefined;
    /** Added to the rank separation inside a boundary laid out on its own. */
    rankBonus: number;
    order: "sources" | "model";
};

export function sourcesFirst(graph: CompoundGraph): CompoundGraph {
    const fed = new Set(
        graph.edges.filter((e) => e.source !== e.target).map((e) => e.target),
    );
    const sources = graph.nodes.filter((node) => !fed.has(node.id));
    if (!sources.length) return graph;
    return {
        ...graph,
        nodes: [...sources, ...graph.nodes.filter((node) => fed.has(node.id))],
    };
}

/**
 * Mermaid lays out a boundary no edge crosses on its own, in the flipped
 * direction, then places it as one node (spec: Flowchart and ERD layout).
 */
export function layOutClusters(
    graph: CompoundGraph,
    settings: LayoutSettings,
    options: ClusterOptions,
): Layout {
    const parentOf = new Map<string, string | undefined>();
    for (const b of graph.boundaries) parentOf.set(b.id, b.parent);
    for (const n of graph.nodes) parentOf.set(n.id, n.parent);
    const inside = (id: string, cluster: string) => {
        for (let p = parentOf.get(id); p; p = parentOf.get(p))
            if (p === cluster) return true;
        return false;
    };
    const crossed = (cluster: string) =>
        graph.edges.some(
            (e) => inside(e.source, cluster) !== inside(e.target, cluster),
        );
    const own = graph.boundaries.filter(
        (b) => !crossed(b.id) && graph.nodes.some((n) => inside(n.id, b.id)),
    );
    const top = own.filter(
        (b) => !own.some((o) => o.id !== b.id && inside(b.id, o.id)),
    );
    const ordered = (g: CompoundGraph) =>
        options.order === "sources" ? sourcesFirst(g) : g;
    if (!top.length) return layOut(ordered(graph), settings);

    const flip = (d: LayoutSettings["rankDirection"]) =>
        d === "TopBottom" || d === "BottomTop" ? "LeftRight" : "TopBottom";
    const placedInside = new Map<string, { layout: Layout; box: Bounds }>();
    for (const cluster of top) {
        const lift = (p: string | undefined) =>
            p === cluster.id ? undefined : p;
        const sub: CompoundGraph = {
            nodes: graph.nodes
                .filter((n) => inside(n.id, cluster.id))
                .map((n) => ({ ...n, parent: lift(n.parent) })),
            boundaries: graph.boundaries
                .filter((b) => inside(b.id, cluster.id))
                .map((b) => ({ ...b, parent: lift(b.parent) })),
            edges: graph.edges.filter((e) => inside(e.source, cluster.id)),
        };
        const layout = layOutClusters(
            sub,
            {
                ...settings,
                rankDirection:
                    options.direction(cluster.id) ??
                    flip(settings.rankDirection),
                rankSeparation: settings.rankSeparation + options.rankBonus,
            },
            options,
        );
        const box = options.boxFor(cluster.id, layout.boxes);
        if (box) placedInside.set(cluster.id, { layout, box });
    }

    const outside = (id: string) =>
        !top.some((c) => c.id === id || inside(id, c.id));
    const outer: CompoundGraph = {
        nodes: [
            ...graph.nodes.filter((n) => outside(n.id)),
            ...top.flatMap((c) => {
                const placed = placedInside.get(c.id);
                return placed
                    ? [
                          {
                              id: c.id,
                              width: placed.box.width,
                              height: placed.box.height,
                              parent: c.parent,
                          },
                      ]
                    : [];
            }),
        ],
        boundaries: graph.boundaries.filter((b) => outside(b.id)),
        edges: graph.edges.filter((e) => outside(e.source)),
    };
    const layout = layOut(ordered(outer), settings);
    const boxes = new Map<string, Bounds>();
    const edges = new Map<string, Point[]>();
    for (const [id, box] of layout.boxes)
        if (!placedInside.has(id)) boxes.set(id, box);
    for (const [id, route] of layout.edges) edges.set(id, route);
    for (const [id, { layout: inner, box }] of placedInside) {
        const at = layout.boxes.get(id)!;
        const dx = at.x - box.x;
        const dy = at.y - box.y;
        for (const [child, b] of inner.boxes)
            boxes.set(child, { ...b, x: b.x + dx, y: b.y + dy });
        for (const [edge, route] of inner.edges)
            edges.set(
                edge,
                route.map((p) => ({ x: p.x + dx, y: p.y + dy })),
            );
    }
    return { boxes, edges };
}
