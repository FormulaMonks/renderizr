/**
 * Edited layouts: a view's layout fields as changed this session, laid over
 * its stored layout until saved (ADR 18). Model units, top-left origin.
 */

import { orderOf } from "./animation";
import type { Vertex } from "./types";

export type Dimensions = { width: number; height: number };

/** Edit mode never sets `jump` (spec 12.8). */
export type EditedRoute = {
    /** Empty clears the stored ones, so the edge avoids again (ADR 7). */
    vertices?: readonly Vertex[];
    routing?: "Direct" | "Orthogonal" | "Curved";
    /** The label's place, in whole percent from the source end (spec 12.7). */
    position?: number;
};

export type EditedLayout = {
    elements?: Readonly<Record<string, Vertex>>;
    relationships?: Readonly<Record<string, EditedRoute>>;
    dimensions?: Dimensions;
    /** `null` once a canvas command deletes it (spec 14). */
    paperSize?: string | null;
};

/**
 * A dynamic view may list one relationship at several orders, each with its
 * own route; `repeat` counts from 0.
 */
export const relationshipKey = (id: string, repeat: number) =>
    repeat === 0 ? id : `${id}#${repeat}`;

/**
 * A repeat of one relationship at one order ("1" and "01" alike) takes `null`
 * (spec 11). Must match `relationshipsByKey` in `scripts/workspace-writer.js`.
 */
export function relationshipKeys(
    listings: readonly { id: string; order?: unknown }[],
    dynamic: boolean,
): (string | null)[] {
    const listed = new Set<string>();
    const repeats = new Map<string, number>();
    return listings.map((listing) => {
        if (dynamic) {
            const at = `${listing.id}\n${orderOf(listing) ?? listing.order}`;
            if (listed.has(at)) return null;
            listed.add(at);
        }
        const repeat = repeats.get(listing.id) ?? 0;
        repeats.set(listing.id, repeat + 1);
        return relationshipKey(listing.id, repeat);
    });
}

/**
 * One undo step (spec 9.2); `before` includes values the engine computed.
 */
export type LayoutChange = {
    view: string;
    before: EditedLayout;
    after: EditedLayout;
};

export function mergeLayouts(
    base: EditedLayout | undefined,
    next: EditedLayout,
): EditedLayout {
    const merged: EditedLayout = {};
    if (base?.elements || next.elements)
        merged.elements = { ...base?.elements, ...next.elements };
    if (base?.relationships || next.relationships) {
        const relationships: Record<string, EditedRoute> = {
            ...base?.relationships,
        };
        for (const [key, route] of Object.entries(next.relationships ?? {}))
            relationships[key] = { ...relationships[key], ...route };
        merged.relationships = relationships;
    }
    const dimensions = next.dimensions ?? base?.dimensions;
    if (dimensions) merged.dimensions = dimensions;
    if (next.paperSize !== undefined) merged.paperSize = next.paperSize;
    else if (base?.paperSize !== undefined) merged.paperSize = base.paperSize;
    return merged;
}

export const isEmptyLayout = (layout: EditedLayout) =>
    Object.keys(layout.elements ?? {}).length === 0 &&
    Object.keys(layout.relationships ?? {}).length === 0 &&
    layout.dimensions === undefined &&
    layout.paperSize === undefined;
