/**
 * Collapsed nodes (ADR 34): rewrites the resolved view before layout so a
 * deployment node draws as the one element it wraps.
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
    tagsNoBoundaryStyle,
    type ProviderStyle,
} from "./provider-style";

/** A view whose collapsed nodes draw as their elements. */
export type CollapsedView = {
    view: ResolvedView;
    /** The collapsed nodes each element stands for, outermost first. */
    collapsed: Map<string, ModelElement[]>;
};

/**
 * `view` with each collapsible deployment node collapsed into its one child,
 * innermost first; relationships move to the element, and self-loops drop.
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
        b?.kind === "Element" && tagsNoBoundaryStyle(provider, b.element);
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

/** What an element's description line says: its collapsed nodes, outermost first. */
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
