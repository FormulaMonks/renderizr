/**
 * A Mermaid diagram as a resolved view (ADR 24). Its nodes never enter
 * `WorkspaceModel`, so the page reads them from `ResolvedMermaid`.
 */

import type { ResolvedBoundary } from "./boundaries";
import type {
    AutomaticLayoutSettings,
    MermaidDirection,
    MermaidEdge,
    MermaidEntity,
    MermaidErd,
    MermaidFlowchart,
    MermaidNode,
    MermaidSequence,
    MermaidSource,
    MermaidSubgraph,
    ModelElement,
    ModelRelationship,
    ModelView,
} from "./types";

/** Mermaid draws text at 16 px, Renderizr at 24 (spec: Flowchart and ERD
 * layout). */
export const MERMAID_SCALE = 1.5;

/** At Mermaid's 16 px. */
const FLOWCHART_SPACING = { node: 50, rank: 50, edge: 20 };

const ERD_SPACING = { node: 140, rank: 80, edge: 20 };

export const RANK_DIRECTIONS: Record<
    MermaidDirection,
    AutomaticLayoutSettings["rankDirection"]
> = {
    TB: "TopBottom",
    BT: "BottomTop",
    LR: "LeftRight",
    RL: "RightLeft",
};

export type ResolvedMermaid = {
    diagram: MermaidSource;
    /** Keyed by element id; an ERD's entities are Box nodes too. */
    nodes: ReadonlyMap<string, MermaidNode>;
    entities: ReadonlyMap<string, MermaidEntity>;
    edges: ReadonlyMap<string, MermaidEdge>;
    subgraphs: ReadonlyMap<string, MermaidSubgraph>;
    directions: ReadonlyMap<string, AutomaticLayoutSettings["rankDirection"]>;
    /** No `theme` and no `themeVariables` (spec: Styling). */
    silent: boolean;
    /**
     * `sources` matches Mermaid's own layouts; `model` matches `layout: dagre`
     * (spec: Flowchart and ERD layout).
     */
    order: "sources" | "model";
};

export const mermaidNodeId = (id: string) => `mermaid:${id}`;
export const mermaidGroupId = (id: string) => `mermaid-group:${id}`;
export const mermaidEdgeId = (id: string) => `mermaid-edge:${id}`;

type DrawableDiagram = MermaidSource | MermaidSequence;

function drawableOf<K extends DrawableDiagram["kind"]>(
    view: ModelView | undefined,
    kind: K,
): Extract<DrawableDiagram, { kind: K }> | undefined {
    const diagram = view?.mermaid;
    if (diagram?.kind !== kind || diagram.error !== undefined) return undefined;
    return diagram as Extract<DrawableDiagram, { kind: K }>;
}

export const flowchartOf = (view: ModelView | undefined) =>
    drawableOf(view, "flowchart");

export const erdOf = (view: ModelView | undefined) => drawableOf(view, "er");

export const sequenceOf = (view: ModelView | undefined) =>
    drawableOf(view, "sequence");

/** Stands in for `findElementById`, which doesn't know Mermaid nodes. */
export function mermaidNodeOf(
    view: ModelView | undefined,
    elementId: string,
): MermaidNode | undefined {
    return flowchartOf(view)?.nodes.find(
        (node) => mermaidNodeId(node.id) === elementId,
    );
}

export type InertToggles = { descriptions: boolean; technologies: boolean };

/**
 * An ERD's descriptions toggle shows its attributes' comments and a sequence
 * diagram's its notes.
 */
const INERT_TOGGLES: Record<string, InertToggles> = {
    flowchart: { descriptions: true, technologies: true },
    er: { descriptions: false, technologies: true },
    sequence: { descriptions: false, technologies: true },
};

const NO_INERT_TOGGLES: InertToggles = {
    descriptions: false,
    technologies: false,
};

/** The toolbar hides these (spec: Toolbar and label toggles, ADR 24). */
export function inertToggles(view: ModelView): InertToggles {
    const kind = view.type === "Mermaid" ? view.mermaid?.kind : undefined;
    return { ...((kind && INERT_TOGGLES[kind]) || NO_INERT_TOGGLES) };
}

/** An entity toggles only when it has attributes (spec: ERD entities). */
export function hasEntityToggles(view: ModelView): boolean {
    return (
        erdOf(view)?.entities.some((entity) => entity.attributes.length > 0) ??
        false
    );
}

export const NOTHING_TO_EXPORT =
    "Nothing to export: the diagram couldn't be drawn";

export type MermaidResolution = {
    elements: { id: string; x: number; y: number; element: ModelElement }[];
    relationships: { id: string; relationship: ModelRelationship }[];
    boundaries: ResolvedBoundary[];
    automaticLayout: AutomaticLayoutSettings;
    mermaid?: ResolvedMermaid;
    sequence?: MermaidSequence;
};

export function resolveMermaid(view: ModelView): MermaidResolution | undefined {
    const erd = erdOf(view);
    if (erd) return resolveErd(erd);
    // A sequence diagram resolves on its own (`resolveSequence`).
    const diagram = flowchartOf(view);
    if (!diagram) return undefined;

    const nodes = new Map<string, MermaidNode>();
    const elements = diagram.nodes.map((node) => {
        const id = mermaidNodeId(node.id);
        nodes.set(id, node);
        const element: ModelElement = {
            id,
            type: "Custom",
            name: node.label,
            tags: "Element,Mermaid",
            properties: {},
            perspectives: [],
        };
        return { id, x: 0, y: 0, element };
    });

    const known = new Set(diagram.nodes.map((node) => node.id));
    const edges = new Map<string, MermaidEdge>();
    const relationships = diagram.edges
        .filter((edge) => known.has(edge.source) && known.has(edge.target))
        .map((edge) => {
            const id = mermaidEdgeId(edge.id);
            edges.set(id, edge);
            const relationship: ModelRelationship = {
                id,
                sourceId: mermaidNodeId(edge.source),
                destinationId: mermaidNodeId(edge.target),
                description: edge.label,
                tags: "Relationship,Mermaid",
                properties: {},
                perspectives: [],
            };
            return { id, relationship };
        });

    const subgraphs = new Map<string, MermaidSubgraph>();
    const directions = new Map<
        string,
        AutomaticLayoutSettings["rankDirection"]
    >();
    for (const subgraph of diagram.subgraphs) {
        const id = mermaidGroupId(subgraph.id);
        subgraphs.set(id, subgraph);
        if (subgraph.direction)
            directions.set(id, RANK_DIRECTIONS[subgraph.direction]);
    }

    const { config } = diagram;
    const spacing = config.flowchart ?? {};

    return {
        elements,
        relationships,
        boundaries: subgraphBoundaries(diagram),
        automaticLayout: {
            implementation: "Dagre",
            rankDirection: RANK_DIRECTIONS[diagram.direction] ?? "TopBottom",
            rankSeparation: scaled(spacing.rankSpacing, FLOWCHART_SPACING.rank),
            nodeSeparation: scaled(spacing.nodeSpacing, FLOWCHART_SPACING.node),
            edgeSeparation: FLOWCHART_SPACING.edge * MERMAID_SCALE,
            vertices: false,
        },
        mermaid: {
            diagram,
            nodes,
            edges,
            subgraphs,
            entities: new Map(),
            directions,
            silent:
                config.theme === undefined &&
                config.themeVariables === undefined,
            order: config.layout === "dagre" ? "model" : "sources",
        },
    };
}

const scaled = (value: unknown, fallback: number) =>
    (typeof value === "number" && value >= 0 ? value : fallback) *
    MERMAID_SCALE;

/** Each relationship runs from its first entity to its second as written. */
function resolveErd(diagram: MermaidErd): MermaidResolution {
    const nodes = new Map<string, MermaidNode>();
    const entities = new Map<string, MermaidEntity>();
    const elements = diagram.entities.map((entity) => {
        const id = mermaidNodeId(entity.id);
        entities.set(id, entity);
        nodes.set(id, {
            id: entity.id,
            label: entity.label,
            shape: "Box",
            classes: entity.classes,
            styles: entity.styles,
        });
        const element: ModelElement = {
            id,
            type: "Custom",
            name: entity.label,
            tags: "Element,Mermaid",
            properties: {},
            perspectives: [],
        };
        return { id, x: 0, y: 0, element };
    });

    const known = new Set(diagram.entities.map((entity) => entity.id));
    const edges = new Map<string, MermaidEdge>();
    const relationships = diagram.relationships
        .filter((r) => known.has(r.source) && known.has(r.target))
        .map((r) => {
            const id = mermaidEdgeId(r.id);
            edges.set(id, {
                id: r.id,
                source: r.source,
                target: r.target,
                label: r.label,
                line: r.identifying ? "normal" : "dashed",
                start: r.start,
                end: r.end,
                styles: [],
            });
            const relationship: ModelRelationship = {
                id,
                sourceId: mermaidNodeId(r.source),
                destinationId: mermaidNodeId(r.target),
                description: r.label,
                tags: "Relationship,Mermaid",
                properties: {},
                perspectives: [],
            };
            return { id, relationship };
        });

    const { config } = diagram;
    const spacing = config.er ?? {};
    return {
        elements,
        relationships,
        boundaries: [],
        automaticLayout: {
            implementation: "Dagre",
            rankDirection: RANK_DIRECTIONS[diagram.direction] ?? "TopBottom",
            rankSeparation: scaled(spacing.rankSpacing, ERD_SPACING.rank),
            nodeSeparation: scaled(spacing.nodeSpacing, ERD_SPACING.node),
            edgeSeparation: ERD_SPACING.edge * MERMAID_SCALE,
            vertices: false,
        },
        mermaid: {
            diagram,
            nodes,
            entities,
            edges,
            subgraphs: new Map(),
            directions: new Map(),
            silent:
                config.theme === undefined &&
                config.themeVariables === undefined,
            order: "model",
        },
    };
}

function subgraphBoundaries(diagram: MermaidFlowchart): ResolvedBoundary[] {
    const byId = new Map(diagram.subgraphs.map((s) => [s.id, s]));
    const depthOf = (subgraph: MermaidSubgraph): number => {
        let depth = 0;
        for (
            let parent = subgraph.parent && byId.get(subgraph.parent);
            parent;
            parent = parent.parent && byId.get(parent.parent)
        )
            depth++;
        return depth;
    };
    const boundaries: ResolvedBoundary[] = diagram.subgraphs.map(
        (subgraph) => ({
            id: mermaidGroupId(subgraph.id),
            name: subgraph.label,
            ...(subgraph.parent &&
                byId.has(subgraph.parent) && {
                    parent: mermaidGroupId(subgraph.parent),
                }),
            children: [
                ...diagram.nodes
                    .filter((node) => node.parent === subgraph.id)
                    .map((node) => mermaidNodeId(node.id)),
                ...diagram.subgraphs
                    .filter((inner) => inner.parent === subgraph.id)
                    .map((inner) => mermaidGroupId(inner.id)),
            ],
            depth: depthOf(subgraph),
            kind: "Group",
            group: subgraph.label,
        }),
    );
    return boundaries.sort((a, b) => a.depth - b.depth);
}
