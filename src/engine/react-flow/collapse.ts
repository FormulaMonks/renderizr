/**
 * Collapsed nodes (ADR 34): under a provider style, a service node with one
 * drawn child that is not a boundary draws as that child, so "this database
 * runs on Amazon RDS" draws as one icon in place of a boundary around a
 * box. Collapsing rewrites the resolved view before anything is laid out:
 * the node leaves the view's boundaries and elements, and its relationships
 * move to the element. The element holds the coordinates; a collapsed node
 * never gets any, and offers no activation target, as a boundary offers
 * none.
 */
import type {
    ColorScheme,
    ModelElement,
    ResolvedBoundary,
    ResolvedView,
    WorkspaceModel,
} from "../../model/index";
import { findElementStyle } from "../../model/index";
import {
    boundaryStyleOf,
    hasListedTag,
    isServiceNode,
    type ProviderStyle,
} from "./provider-style";

/** A view with its service nodes collapsed. */
export type CollapsedView = {
    view: ResolvedView;
    /** The collapsed nodes each element stands for, outermost first. */
    collapsed: Map<string, ModelElement[]>;
};

/**
 * `view` with every service node that wraps exactly one drawn child, not
 * itself a boundary, collapsed into that child, innermost first. An
 * untagged runtime node that is a service node's only child collapses with
 * it, so `Cloud SQL > PostgreSQL 16 > Orders Database` draws as `Orders
 * Database`. A relationship that ends at a collapsed node moves to its
 * element, and one that would become a self-loop drops.
 */
export function collapseNodes(
    view: ResolvedView,
    provider: ProviderStyle,
): CollapsedView {
    const boundaries = new Map(
        view.boundaries.map((b) => [b.id, { ...b, children: [...b.children] }]),
    );
    const collapsed = new Map<string, ModelElement[]>();
    /** Each collapsed node's id, to the element it collapsed into. */
    const into = new Map<string, string>();
    const service = (b: ResolvedBoundary | undefined) =>
        b?.kind === "Element" && isServiceNode(provider, b.element);
    for (const { id } of [...view.boundaries].reverse()) {
        const current = boundaries.get(id)!;
        if (current.kind !== "Element" || current.children.length !== 1)
            continue;
        const parent = current.parent
            ? boundaries.get(current.parent)
            : undefined;
        const runtime =
            !hasListedTag(provider, current.element) &&
            !boundaryStyleOf(provider, current.element) &&
            service(parent) &&
            parent!.children.length === 1;
        if (!service(current) && !runtime) continue;
        const [child] = current.children;
        // A child that is still a boundary keeps the node.
        if (boundaries.has(child)) continue;
        collapsed.set(child, [
            current.element,
            ...(collapsed.get(child) ?? []),
        ]);
        into.set(current.id, child);
        if (parent)
            parent.children = parent.children.map((c) =>
                c === current.id ? child : c,
            );
        boundaries.delete(current.id);
    }
    if (!into.size) return { view, collapsed };
    // A node collapsed into a node that collapsed later ends at the element.
    const target = (id: string): string =>
        into.has(id) ? target(into.get(id)!) : id;
    const depthOf = (b: ResolvedBoundary): number =>
        b.parent && boundaries.has(b.parent)
            ? depthOf(boundaries.get(b.parent)!) + 1
            : 0;
    const relationships = view.relationships.flatMap((placed) => {
        const { sourceId, destinationId } = placed.relationship;
        const [source, destination] = [target(sourceId), target(destinationId)];
        if (source === sourceId && destination === destinationId)
            return [placed];
        if (source === destination) return [];
        return [
            {
                ...placed,
                relationship: {
                    ...placed.relationship,
                    sourceId: source,
                    destinationId: destination,
                },
            },
        ];
    });
    return {
        view: {
            ...view,
            boundaries: view.boundaries
                .filter((b) => boundaries.has(b.id))
                .map((b) => {
                    const current = boundaries.get(b.id)!;
                    return { ...current, depth: depthOf(current) };
                }),
            elements: view.elements.filter((e) => !into.has(e.id)),
            unplaced: view.unplaced.filter((id) => !into.has(id)),
            relationships,
        },
        collapsed,
    };
}

/** What an element's metadata line says: the nodes it stands for, outermost first. */
export const collapsedMetadata = (nodes: ModelElement[]) =>
    nodes.map((node) => node.name).join(" / ");

/**
 * An element's name with `×N` after it when a node it stands for has more
 * than one instance, taken from the outermost node with a count.
 */
export function collapsedName(name: string, nodes: ModelElement[]): string {
    const count = nodes
        .map((node) =>
            node.instances === undefined ? "" : String(node.instances).trim(),
        )
        .find((written) => written !== "" && written !== "1");
    return count === undefined ? name : `${name} ×${count}`;
}

/**
 * The icon of the innermost node an element stands for that carries a tag
 * of a listed style and has an icon. The element's own icon beats it.
 */
export function collapsedIcon(
    model: WorkspaceModel,
    nodes: ModelElement[],
    scheme: ColorScheme,
    provider: ProviderStyle,
): string | undefined {
    return [...nodes]
        .reverse()
        .filter((node) => hasListedTag(provider, node))
        .map((node) => findElementStyle(model, node, scheme, []).icon)
        .find(Boolean);
}
