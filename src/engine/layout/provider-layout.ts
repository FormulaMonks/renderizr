/**
 * Group-first layout: automatic layout for a view with a provider style
 * (ADR 34, amending ADR 4).
 *
 * Provider diagrams read as nested boundaries, each a block of icons, with
 * sibling boundaries side by side. Dagre's compound mode keeps a boundary's
 * children together but ranks the whole view at once, so a boundary that
 * spans ranks 0 to 2 and a sibling on rank 1 can only stack. Here Dagre lays
 * out every boundary's children on their own, deepest first, and the
 * boundary joins the layout around it as one node, so siblings sit side by
 * side along the rank direction. An edge between two boundaries ranks them
 * at the level where they are siblings: it lifts to the children of their
 * nearest common boundary. Nothing here routes edges: Dagre's vertices drop
 * and the router draws every edge around the placed icons.
 *
 * Each node goes to Dagre centered on an icon, across the ranks: an element
 * on its own icon, so its name hangs below whatever its length; a boundary
 * on the icon of the child its edges leave from, so a band on top does not
 * push that icon off the line. Neighbors' icons share a center line and the
 * edges between them run straight.
 */

import type { Bounds } from "../geometry/bounds";
import type { Point } from "../geometry/shapes/types";
import {
    type CompoundGraph,
    type Layout,
    type LayoutSettings,
    layOut,
} from "./automatic";

/** The element width the separations scale to. */
const SCALED_WIDTH = 120;

/** The width of a default C4 box, which Structurizr's separations suit. */
const C4_WIDTH = 450;

/**
 * A provider view's separations, scaled to icon-only elements: the gaps
 * Structurizr's defaults leave between 450-wide boxes, shrunk by 120/450,
 * so the default 300 becomes 80. Dagre still gives edge labels their own
 * room. "Calculate layout" takes its dialog's separations as they are.
 */
export function scaleSeparations<
    T extends Pick<
        LayoutSettings,
        "rankSeparation" | "nodeSeparation" | "edgeSeparation"
    >,
>(settings: T): T {
    const scale = SCALED_WIDTH / C4_WIDTH;
    return {
        ...settings,
        rankSeparation: Math.round(settings.rankSeparation * scale),
        nodeSeparation: Math.round(settings.nodeSeparation * scale),
        edgeSeparation: Math.round(settings.edgeSeparation * scale),
    };
}

export type GroupFirstOptions = {
    /** The box a boundary takes around `placed`, its padding and band included. */
    boxFor: (
        id: string,
        placed: ReadonlyMap<string, Bounds>,
    ) => Bounds | undefined;
    /** How far below an element's top its icon's center sits, by id. */
    anchors: ReadonlyMap<string, number>;
};

/**
 * `graph` laid out group-first by `settings`: every element's box, and no
 * vertices for any edge.
 */
export function layOutGroupFirst(
    graph: CompoundGraph,
    settings: LayoutSettings,
    options: GroupFirstOptions,
): Layout {
    const parentOf = new Map<string, string | undefined>();
    for (const b of graph.boundaries) parentOf.set(b.id, b.parent);
    for (const n of graph.nodes) parentOf.set(n.id, n.parent);
    const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
    // Ranks run along x in a left-right layout, so icons line up along y.
    const across =
        settings.rankDirection === "LeftRight" ||
        settings.rankDirection === "RightLeft"
            ? "y"
            : "x";
    const extent = across === "y" ? "height" : "width";

    /** The ancestor-or-self of `id` that sits directly in `boundary`. */
    const lift = (id: string, boundary: string | undefined) => {
        for (let at: string | undefined = id; at; at = parentOf.get(at))
            if (parentOf.get(at) === boundary) return at;
        return undefined;
    };
    const within = (id: string, boundary: string) =>
        lift(id, boundary) !== undefined;

    /** Where an element's icon center sits across the ranks, from its top-left. */
    const leafAnchor = (id: string) => {
        const node = nodes.get(id)!;
        return across === "y"
            ? (options.anchors.get(id) ?? node.height / 2)
            : node.width / 2;
    };

    /**
     * A boundary's anchor: the icon of the first child an edge leaves it
     * from, or of its first child, measured from its box's top-left.
     */
    const boundaryAnchor = (
        boundary: string,
        boxes: ReadonlyMap<string, Bounds>,
        box: Bounds,
    ) => {
        const crossing = graph.edges.flatMap((e) => {
            const s = within(e.source, boundary);
            const t = within(e.target, boundary);
            return s && !t ? [e.source] : t && !s ? [e.target] : [];
        });
        const id = [...crossing, ...boxes.keys()].find((c) => boxes.has(c));
        if (!id) return box[extent] / 2;
        return boxes.get(id)![across] + leafAnchor(id) - box[across];
    };

    const level = (
        boundary: string | undefined,
    ): { boxes: Map<string, Bounds>; anchor?: number } => {
        const members = [
            ...graph.nodes
                .filter((n) => n.parent === boundary)
                .map((n) => n.id),
            ...graph.boundaries
                .filter((b) => b.parent === boundary)
                .map((b) => b.id),
        ];
        // Each child boundary, laid out on its own first.
        const inner = new Map<
            string,
            { boxes: Map<string, Bounds>; box: Bounds; anchor: number }
        >();
        for (const id of members) {
            if (nodes.has(id)) continue;
            const { boxes } = level(id);
            const box = boxes.size ? options.boxFor(id, boxes) : undefined;
            if (box)
                inner.set(id, {
                    boxes,
                    box,
                    anchor: boundaryAnchor(id, boxes, box),
                });
        }
        const sized = (id: string) => {
            const node = nodes.get(id);
            if (node) return { size: node, anchor: leafAnchor(id) };
            const b = inner.get(id);
            return b ? { size: b.box, anchor: b.anchor } : undefined;
        };
        // Dagre lines up node centers, so every node's anchor must sit the
        // same distance before its center. That distance is the most any
        // element's own anchor sits before its center, so elements need
        // little padding and stacked siblings stay close; a node whose
        // anchor sits further back is padded before it, one whose anchor
        // sits nearer is padded after it.
        const offset = (s: {
            size: { width: number; height: number };
            anchor: number;
        }) => s.size[extent] / 2 - s.anchor;
        const lead = Math.max(
            0,
            ...members.flatMap((id) => {
                const s = nodes.has(id) ? sized(id) : undefined;
                return s ? [offset(s)] : [];
            }),
        );
        const padding = new Map<string, { before: number; after: number }>();
        const placed: CompoundGraph = {
            nodes: members.flatMap((id) => {
                const s = sized(id);
                if (!s) return [];
                const off = offset(s);
                const pad =
                    off > lead
                        ? { before: 2 * (off - lead), after: 0 }
                        : { before: 0, after: 2 * (lead - off) };
                padding.set(id, pad);
                const length = s.size[extent] + pad.before + pad.after;
                return [
                    {
                        id,
                        width: across === "x" ? length : s.size.width,
                        height: across === "y" ? length : s.size.height,
                    },
                ];
            }),
            boundaries: [],
            edges: graph.edges.flatMap((edge) => {
                const source = lift(edge.source, boundary);
                const target = lift(edge.target, boundary);
                return source && target && source !== target
                    ? [{ ...edge, source, target }]
                    : [];
            }),
        };
        const layout = layOut(placed, { ...settings, vertices: false });
        const boxes = new Map<string, Bounds>();
        for (const [id, at] of layout.boxes) {
            const start = at[across] + padding.get(id)!.before;
            const corner =
                across === "y" ? { x: at.x, y: start } : { x: start, y: at.y };
            const node = nodes.get(id);
            if (node) {
                boxes.set(id, {
                    ...corner,
                    width: node.width,
                    height: node.height,
                });
                continue;
            }
            const inside = inner.get(id)!;
            const dx = corner.x - inside.box.x;
            const dy = corner.y - inside.box.y;
            for (const [child, b] of inside.boxes)
                boxes.set(child, { ...b, x: b.x + dx, y: b.y + dy });
        }
        return { boxes };
    };

    return {
        boxes: level(undefined).boxes,
        edges: new Map(graph.edges.map((e) => [e.id, [] as Point[]])),
    };
}
