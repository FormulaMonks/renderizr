/**
 * Which elements and relationships carry a perspective: one rule for the fade,
 * a view's perspective names and the `Perspective:<name>` style lookup.
 */

import type { ResolvedView } from "./resolve-view";
import type { ModelElement, ModelRelationship, Perspective } from "./types";
import type { WorkspaceModel } from "./workspace";

export type PerspectiveItem =
    | Partial<ModelElement>
    | Partial<ModelRelationship>;

const NEVER_CARRY = new Set(["Group", "Boundary"]);

function instantiated(
    model: WorkspaceModel,
    element: Partial<ModelElement>,
): ModelElement | undefined {
    if (element.type === "SoftwareSystemInstance")
        return model.findElementById(element.softwareSystemId);
    if (element.type === "ContainerInstance")
        return model.findElementById(element.containerId);
    return undefined;
}

/**
 * Instances inherit from what they instantiate, implied relationships from
 * their linked one; an item's own perspective wins over an inherited one.
 */
function carried(
    model: WorkspaceModel,
    item: PerspectiveItem,
): Map<string, Perspective> {
    const found = new Map<string, Perspective>();
    const element = item as Partial<ModelElement>;
    if (element.type !== undefined && NEVER_CARRY.has(element.type))
        return found;
    const add = (perspectives: Perspective[] | undefined) => {
        for (const p of perspectives ?? []) found.set(p.name, p);
    };
    add(instantiated(model, element)?.perspectives);
    const linked = model.findRelationshipById(
        (item as Partial<ModelRelationship>).linkedRelationshipId,
    );
    if (linked) add([...carried(model, linked).values()]);
    add(item.perspectives);
    return found;
}

export function carriedPerspective(
    model: WorkspaceModel,
    item: PerspectiveItem,
    name: string,
): Perspective | undefined {
    return carried(model, item).get(name);
}

export function carriesPerspective(
    model: WorkspaceModel,
    item: PerspectiveItem,
    name: string,
): boolean {
    return carriedPerspective(model, item, name) !== undefined;
}

/** Elements the view draws as boundaries carry none. */
export function perspectiveNames(
    model: WorkspaceModel,
    view: ResolvedView,
): string[] {
    const boundaries = new Set(
        view.boundaries.flatMap((b) => (b.kind === "Element" ? [b.id] : [])),
    );
    const names = new Set<string>();
    const items: PerspectiveItem[] = [
        ...view.elements
            .filter((placed) => !boundaries.has(placed.id))
            .map((placed) => placed.element),
        ...view.relationships.map((placed) => placed.relationship),
    ];
    for (const item of items)
        for (const name of carried(model, item).keys()) names.add(name);
    return [...names].sort((a, b) => a.localeCompare(b));
}

export function hasPerspective(model: WorkspaceModel, name: string): boolean {
    const items: PerspectiveItem[] = [
        ...model.getElements(),
        ...model.getRelationships(),
    ];
    return items.some((item) => carriesPerspective(model, item, name));
}
