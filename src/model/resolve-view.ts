/** Resolves a view key into what the engine draws: elements, edges, layout. */

import { type ResolvedBoundary, resolveBoundaries } from "./boundaries";
import { type EditedLayout, relationshipKeys } from "./edited-layout";
import {
    elementPasses,
    filterOf,
    relationshipPasses,
    type ViewFilter,
} from "./filter";
import { type ResolvedMermaid, resolveMermaid } from "./mermaid";
import { resolveSequence } from "./mermaid-sequence";
import type {
    AutomaticLayoutSettings,
    MermaidSequence,
    ModelElement,
    ModelRelationship,
    ModelView,
    RelationshipView,
    ViewType,
} from "./types";
import type { WorkspaceModel } from "./workspace";

export const DEFAULT_AUTOMATIC_LAYOUT: AutomaticLayoutSettings = {
    implementation: "Dagre",
    rankDirection: "LeftRight",
    rankSeparation: 100,
    nodeSeparation: 50,
    edgeSeparation: 50,
    vertices: true,
};

/**
 * By how many elements, boundaries aside, sit at (0,0): all, none or some
 * (spec 7).
 */
export type LayoutMode = "automatic" | "stored" | "unplaced";

export type ResolvedElement = {
    id: string;
    /** Top-left, in model units; a missing coordinate is 0. */
    x: number;
    y: number;
    element: ModelElement;
};

export type ResolvedRelationship = RelationshipView & {
    relationship: ModelRelationship;
};

/** `IMAGE_FIELDS` in `scripts/assets.js` names the same three. */
const IMAGE_FIELDS = ["content", "contentLight", "contentDark"] as const;

export type ImageContent = Pick<ModelView, (typeof IMAGE_FIELDS)[number]>;

const imageContentOf = (view: ModelView): ImageContent =>
    Object.fromEntries(IMAGE_FIELDS.map((field) => [field, view[field]]));

export type ResolvedView = {
    key: string;
    type: ViewType;
    title: string;
    description: string;
    elements: ResolvedElement[];
    relationships: ResolvedRelationship[];
    boundaries: ResolvedBoundary[];
    layout: LayoutMode;
    unplaced: string[];
    automaticLayout: AutomaticLayoutSettings;
    filter?: ViewFilter;
    image?: ImageContent;
    mermaid?: ResolvedMermaid;
    sequence?: MermaidSequence;
    view: ModelView;
};

/**
 * A filtered view keeps its own key, title and description (spec 12). The
 * `edited` layout (ADR 18) applies first, so the layout mode follows it.
 */
export function resolveView(
    model: WorkspaceModel,
    key: string,
    edited?: EditedLayout,
): ResolvedView | undefined {
    const requested = model.findViewByKey(key);
    if (!requested) return undefined;
    if (requested.type === "Mermaid")
        return resolveMermaidView(model, requested);
    const filter =
        requested.type === "Filtered" ? filterOf(requested) : undefined;
    const view = filter ? model.findViewByKey(filter.baseViewKey) : requested;
    if (!view || view.type === "Filtered") return undefined;

    const elements: ResolvedElement[] = [];
    for (const placement of view.elements ?? []) {
        const element = model.findElementById(placement.id);
        if (!element) continue;
        if (filter && !elementPasses(model, filter, element)) continue;
        const at = edited?.elements?.[placement.id] ?? placement;
        elements.push({
            id: placement.id,
            x: at.x ?? 0,
            y: at.y ?? 0,
            element,
        });
    }

    const survivors = new Set(elements.map((e) => e.id));
    const relationships: ResolvedRelationship[] = [];
    // "1" and "01" are one edge, and a repeat gets a null key (spec 11).
    const listings = view.relationships ?? [];
    const keys = relationshipKeys(listings, view.type === "Dynamic");
    for (const [index, placement] of listings.entries()) {
        const key = keys[index];
        if (key === null) continue;
        const relationship = model.findRelationshipById(placement.id);
        if (!relationship) continue;
        if (
            filter &&
            (!relationshipPasses(model, filter, relationship) ||
                !survivors.has(relationship.sourceId) ||
                !survivors.has(relationship.destinationId))
        ) {
            continue;
        }
        const route = edited?.relationships?.[key];
        relationships.push({
            ...placement,
            // Shared, not copied: nothing downstream mutates the vertices.
            ...(route as RelationshipView | undefined),
            relationship,
        });
    }

    const boundaries = resolveBoundaries(
        model,
        view,
        elements.map((e) => e.element),
        filter ? requested : undefined,
    );
    const boundaryIds = new Set(boundaries.map((b) => b.id));
    const drawn = elements.filter((e) => !boundaryIds.has(e.id));
    const atOrigin = drawn.filter((e) => e.x === 0 && e.y === 0);

    const layout: LayoutMode =
        atOrigin.length === drawn.length
            ? "automatic"
            : atOrigin.length > 0
              ? "unplaced"
              : "stored";

    const { applied: _applied, ...settings } = view.automaticLayout ?? {};

    return {
        key: requested.key,
        type: view.type,
        title: model.getTitleForView(requested),
        description: requested.description ?? "",
        elements,
        relationships,
        boundaries,
        layout,
        unplaced: layout === "unplaced" ? atOrigin.map((e) => e.id) : [],
        automaticLayout: { ...DEFAULT_AUTOMATIC_LAYOUT, ...settings },
        ...(filter && { filter }),
        ...(view.type === "Image" && { image: imageContentOf(view) }),
        view: requested,
    };
}

/** Resolved the way a custom view is, and always automatic (ADR 24). */
function resolveMermaidView(
    model: WorkspaceModel,
    view: ModelView,
): ResolvedView | undefined {
    const resolved = resolveMermaid(view) ?? resolveSequence(view);
    if (!resolved) return undefined;
    return {
        key: view.key,
        type: "Mermaid",
        title: model.getTitleForView(view),
        description: view.description ?? "",
        elements: resolved.elements,
        relationships: resolved.relationships,
        boundaries: resolved.boundaries,
        layout: "automatic",
        unplaced: [],
        automaticLayout: resolved.automaticLayout,
        ...(resolved.mermaid && { mermaid: resolved.mermaid }),
        ...(resolved.sequence && { sequence: resolved.sequence }),
        view,
    };
}
