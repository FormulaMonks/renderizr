/**
 * Which elements a view draws as boundaries, and how they nest (spec 8, ADR 9).
 * `src/engine/geometry/boundary.ts` derives the boxes.
 */

import type { ElementType, ModelElement, ModelView, ViewType } from "./types";
import type { WorkspaceModel } from "./workspace";

export type ResolvedBoundary = {
    /** What `data-boundary-id` carries (spec 15.1). */
    id: string;
    name: string;
    parent?: string;
    children: string[];
    /** 0 for an outermost boundary. */
    depth: number;
} & (
    | {
          kind: "Element";
          /** The view need not list it. */
          element: ModelElement;
      }
    | {
          kind: "Group";
          /** The full path, which its style is looked up by. */
          group: string;
      }
    | { kind: "Enterprise" }
);

export type BoundaryKind = ResolvedBoundary["kind"];

export const ENTERPRISE_BOUNDARY_ID = "enterprise";

const ENTERPRISE_VIEWS: ViewType[] = ["SystemLandscape", "SystemContext"];

/**
 * As upstream's `includeGroup`: grouping a container view's software systems
 * nested Big Bank one level deeper and stretched every rank (spec 7.1).
 */
const GROUPED: Partial<Record<ViewType, ElementType[]>> = {
    SystemLandscape: ["Person", "SoftwareSystem", "Custom"],
    SystemContext: ["Person", "SoftwareSystem", "Custom"],
    Container: ["Container"],
    Component: ["Component"],
    Deployment: [
        "DeploymentNode",
        "InfrastructureNode",
        "SoftwareSystemInstance",
        "ContainerInstance",
    ],
};

/**
 * A dynamic view groups what sits one level inside its scope, or what a
 * landscape view groups when it has none.
 */
function groupedTypes(
    model: WorkspaceModel,
    view: ModelView,
    filter: ModelView | undefined,
): ElementType[] {
    const off = (v: ModelView | undefined) =>
        v?.properties?.["structurizr.groups"] === "false";
    if (off(view) || off(filter)) return [];
    if (view.type !== "Dynamic") return GROUPED[view.type] ?? [];
    const scope = model.findElementById(view.elementId);
    if (!scope) return GROUPED.SystemLandscape!;
    if (scope.type === "SoftwareSystem") return ["Container"];
    if (scope.type === "Container") return ["Component"];
    return [];
}

/** Scoped so two software systems can each have a group of the same name. */
export function groupBoundaryId(scope: string, path: string): string {
    return `group:${scope}:${path}`;
}

/**
 * Under the enterprise boundary, location scopes a top-level group as upstream
 * does, splitting one that mixes Internal and External members.
 */
function scopeOf(element: ModelElement, enterprise: boolean): string {
    if (element.parentId !== undefined) return element.parentId;
    if (element.type === "DeploymentNode") {
        return `deployment:${element.environment ?? ""}`;
    }
    if (enterprise) {
        return `location:${element.location === "Internal" ? "Internal" : "External"}`;
    }
    return "";
}

/** Innermost first: `A/B/C`, `A/B`, `A`. */
function groupPaths(group: string, separator: string | undefined): string[] {
    if (!separator) return [group];
    const segments = group.split(separator);
    return segments
        .map((_, at) => segments.slice(0, at + 1).join(separator))
        .reverse();
}

const lastSegment = (path: string, separator: string | undefined) =>
    separator
        ? path.slice(path.lastIndexOf(separator) + separator.length)
        : path;

/** The enterprise boundary still needs an Internal element (spec 8). */
function enterpriseSwitchedOn(view: ModelView): boolean {
    return (
        ENTERPRISE_VIEWS.includes(view.type) &&
        (view.enterpriseBoundaryVisible === true ||
            view.properties?.["structurizr.enterpriseBoundary"] === "true")
    );
}

/**
 * Outer before inner. A listed element's parent is a boundary even when the
 * view does not list it; further up, the spec 8 table holds literally.
 */
export function resolveBoundaries(
    model: WorkspaceModel,
    view: ModelView,
    elements: ModelElement[],
    filter?: ModelView,
): ResolvedBoundary[] {
    const boundaries = new Map<string, ResolvedBoundary>();
    const separator: string | undefined =
        model.model.properties["structurizr.groupSeparator"] || undefined;
    const internal = elements.filter((e) => e.location === "Internal");
    const enterprise = internal.length > 0 && enterpriseSwitchedOn(view);
    const grouped = new Set(groupedTypes(model, view, filter));

    for (const element of elements) {
        const parent = model.findElementById(element.parentId);
        if (parent && !boundaries.has(parent.id)) {
            boundaries.set(parent.id, {
                id: parent.id,
                kind: "Element",
                name: parent.name,
                element: parent,
                children: [],
                depth: 0,
            });
        }
    }

    const parentOf = new Map<string, string>();
    const place = (id: string, container: string | undefined) => {
        const boundary = boundaries.get(container ?? "");
        if (!boundary || boundary.id === id || parentOf.has(id)) return;
        boundary.children.push(id);
        parentOf.set(id, boundary.id);
    };

    const groupBoundary = (
        scope: string,
        paths: string[],
        at: number,
        outside: string | undefined,
    ): string => {
        const id = groupBoundaryId(scope, paths[at]);
        if (!boundaries.has(id)) {
            boundaries.set(id, {
                id,
                kind: "Group",
                name: lastSegment(paths[at], separator),
                group: paths[at],
                children: [],
                depth: 0,
            });
            place(
                id,
                at + 1 < paths.length
                    ? groupBoundary(scope, paths, at + 1, outside)
                    : outside,
            );
        }
        return id;
    };

    /** Places the parent first, so children keep the order they are reached. */
    const attach = (element: ModelElement) => {
        const parent = boundaries.get(element.parentId ?? "");
        if (parent?.kind === "Element" && !parentOf.has(parent.id)) {
            attach(parent.element);
        }
        const paths =
            element.group && grouped.has(element.type)
                ? groupPaths(element.group, separator)
                : [];
        place(
            element.id,
            paths.length
                ? groupBoundary(
                      scopeOf(element, enterprise),
                      paths,
                      0,
                      parent?.id,
                  )
                : parent?.id,
        );
    };

    for (const element of elements) attach(element);

    if (enterprise) {
        boundaries.set(ENTERPRISE_BOUNDARY_ID, {
            id: ENTERPRISE_BOUNDARY_ID,
            kind: "Enterprise",
            name: (model.model.enterprise?.name as string) || "Enterprise",
            children: [],
            depth: 0,
        });
        // Top-level groups split by location, so each outermost boundary
        // holds only Internal elements.
        for (const element of internal) {
            let outermost = element.id;
            while (parentOf.has(outermost)) {
                outermost = parentOf.get(outermost)!;
            }
            place(outermost, ENTERPRISE_BOUNDARY_ID);
        }
    }

    const depth = (id: string): number => {
        const parent = parentOf.get(id);
        return parent === undefined ? 0 : depth(parent) + 1;
    };
    for (const boundary of boundaries.values()) {
        boundary.parent = parentOf.get(boundary.id);
        boundary.depth = depth(boundary.id);
    }
    return [...boundaries.values()].sort((a, b) => a.depth - b.depth);
}
