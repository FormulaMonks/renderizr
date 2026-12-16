/**
 * Which steps a view plays (spec 11), and the check that a dynamic view's
 * orders are integers (spec 13).
 */

import { mermaidEdgeId, mermaidNodeId } from "./mermaid";
import type { ResolvedView } from "./resolve-view";
import type { ModelView } from "./types";
import type { WorkspaceModel } from "./workspace";

/** A static view's step adds to what earlier steps revealed (spec 11). */
export type Step = {
    order: number;
    elements: string[];
    relationships: string[];
};

export type ViewAnimation = {
    /** A dynamic view highlights one step; a static view reveals up to it. */
    kind: "dynamic" | "static";
    steps: Step[];
    /** `structurizr.zoomOnAnimation`: fit each step, and the view on stop. */
    zoom: boolean;
};

/**
 * Digits only, as Structurizr writes them (spec 11). `validateWorkspace` in
 * `scripts/assets.js` mirrors it, since the build cannot import TypeScript.
 */
export function orderOf(placement: { order?: unknown }): number | undefined {
    const text = String(placement.order ?? "").trim();
    return /^\d+$/.test(text) ? Number(text) : undefined;
}

/**
 * Matches `validateWorkspace` in `scripts/assets.js`; `test/animation.test.js`
 * holds the two together (spec 13).
 */
export function findOrderError(
    model: WorkspaceModel,
    view: ModelView,
): string | undefined {
    if (view.type !== "Dynamic") return undefined;
    for (const placement of view.relationships ?? []) {
        const { order } = placement;
        if (order === undefined || order === null) continue;
        if (orderOf(placement) !== undefined) continue;
        const relationship = model.findRelationshipById(placement.id);
        const name = (id: string | undefined) =>
            (id && model.findElementById(id)?.name) || id;
        const label = relationship
            ? `${name(relationship.sourceId)} → ${name(relationship.destinationId)}`
            : placement.id;
        return `Dynamic view "${view.key}": relationship "${label}" has order "${placement.order}"; orders must be integers.`;
    }
    return undefined;
}

/**
 * The first view that sets it wins, then the view set, as Structurizr's
 * `getViewOrViewSetProperty` reads it.
 */
function zoomOnAnimation(
    model: WorkspaceModel,
    ...views: (ModelView | undefined)[]
): boolean {
    const name = "structurizr.zoomOnAnimation";
    const value = [
        ...views.map((view) => view?.properties?.[name]),
        model.configuration.properties?.[name],
    ].find((set) => set !== undefined && set !== null && set !== "");
    return (
        String(value ?? "")
            .trim()
            .toLowerCase() === "true"
    );
}

/**
 * A static view needs two `animations` entries; an entry without an integer
 * order takes its 1-based place in the list (spec 11).
 */
export function animationOf(
    model: WorkspaceModel,
    view: ResolvedView,
): ViewAnimation | undefined {
    const base = view.filter
        ? model.findViewByKey(view.filter.baseViewKey)
        : view.view;
    const zoom = zoomOnAnimation(model, view.view, base);

    if (view.sequence) {
        const steps = view.sequence.items.flatMap((item) =>
            item.kind === "message"
                ? [
                      {
                          elements: [
                              ...new Set(
                                  [item.from, item.to].map(mermaidNodeId),
                              ),
                          ],
                          relationships: [mermaidEdgeId(item.id)],
                      },
                  ]
                : [],
        );
        if (steps.length === 0) return undefined;
        return {
            kind: "dynamic",
            steps: steps.map((step, i) => ({ order: i + 1, ...step })),
            zoom,
        };
    }

    if (view.type === "Dynamic") {
        const byOrder = new Map<number, Step>();
        for (const placed of view.relationships) {
            const order = orderOf(placed);
            if (order === undefined) continue;
            const step = byOrder.get(order) ?? {
                order,
                elements: [],
                relationships: [],
            };
            byOrder.set(order, step);
            step.relationships.push(placed.id);
            const { sourceId, destinationId } = placed.relationship;
            for (const id of [sourceId, destinationId]) {
                if (!step.elements.includes(id)) step.elements.push(id);
            }
        }
        if (byOrder.size === 0) return undefined;
        const steps = [...byOrder.values()].sort((a, b) => a.order - b.order);
        for (const step of steps) step.elements.sort(byViewOrder(view));
        return { kind: "dynamic", steps, zoom };
    }

    const entries = base?.animations ?? [];
    if (entries.length < 2) return undefined;
    const drawnElements = new Set(view.elements.map((e) => e.id));
    const drawnRelationships = new Set(view.relationships.map((r) => r.id));
    const steps = entries
        .map((entry, index) => ({
            order: orderOf(entry) ?? index + 1,
            elements: (entry.elements ?? []).filter((id) =>
                drawnElements.has(id),
            ),
            relationships: (entry.relationships ?? []).filter((id) =>
                drawnRelationships.has(id),
            ),
        }))
        .sort((a, b) => a.order - b.order);
    return { kind: "static", steps, zoom };
}

function byViewOrder(view: ResolvedView) {
    const index = new Map(view.elements.map((e, i) => [e.id, i]));
    return (a: string, b: string) =>
        (index.get(a) ?? Number.MAX_SAFE_INTEGER) -
        (index.get(b) ?? Number.MAX_SAFE_INTEGER);
}
