/**
 * How the workspace's documentation is addressed, in one place for the model,
 * the docs page and its links.
 */

import type {
    Decision,
    DocumentationImage,
    DocumentationSection,
} from "../types/structurizr-documentation";
import { carries } from "./carries.js";
import {
    documentationScopes,
    placeElements,
    scopedId,
    searchOf,
    sectionId,
} from "./documentation-scopes.js";
import { siblingSlugs, slugOf } from "./slug.js";

export {
    documentationScopes,
    scopedId,
    searchOf,
    sectionId,
    siblingSlugs,
    slugOf,
};

/* ---------------------------------------------------- documentation scopes */

/** Structurizr's name path for the workspace's own documentation scope. */
export const WORKSPACE_SCOPE = "*";

export type DocumentationScopeType =
    | "Workspace"
    | "Software System"
    | "Container"
    | "Component";

export type DocumentationScope = {
    type: DocumentationScopeType;
    name: string;
    /** `null` for the workspace. */
    elementId: string | null;
    /** Structurizr's name path, from the software system down. */
    names: string[];
    /** `""` for the workspace (ADR 30). */
    path: string;
    /** The nearest ancestor that is a scope; `null` at the top level. */
    parent: string | null;
    depth: number;
    sections: DocumentationSection[];
    decisions: Decision[];
    images: DocumentationImage[];
};

export const scopeLabel = (scope: Pick<DocumentationScope, "type" | "name">) =>
    scope.type === "Workspace" ? "Workspace" : scope.name;

/** Siblings whose names slug the same; the later ones take `-2`, `-3`. */
export type SlugCollision = {
    /** `""` at the top. */
    parent: string;
    slug: string;
    names: string[];
    paths: string[];
};

type Documentation = {
    sections?: DocumentationSection[];
    decisions?: Decision[];
    images?: DocumentationImage[];
};

export type DocumentedElement = {
    id?: string;
    name?: string;
    documentation?: Documentation;
    containers?: DocumentedElement[];
    components?: DocumentedElement[];
};

export type DocumentedWorkspace = {
    name?: string;
    documentation?: Documentation;
    model?: { softwareSystems?: DocumentedElement[] };
};

/**
 * Only collisions that reach a documentation scope count: one sibling, or an
 * element under one, carries sections or decisions.
 */
export function slugCollisions(
    workspace: DocumentedWorkspace,
): SlugCollision[] {
    const { placed, collisions } = placeElements(workspace);
    const documented = placed
        .filter(({ element }) => carries(element.documentation))
        .map(({ path }) => path);
    const reaches = (path: string) =>
        documented.some(
            (scope) => scope === path || scope.startsWith(`${path}/`),
        );
    return collisions.filter(({ paths }) => paths.some(reaches));
}

export function slugCollisionWarning(
    collisions: readonly SlugCollision[],
): string | null {
    if (!collisions.length) return null;
    const each = collisions.map(
        ({ names, paths }) =>
            `${names.map((name) => `"${name}"`).join(", ")} share an address, so their documents take ${paths.join(", ")}`,
    );
    return `${each.join("; ")}. Rename one to give each its own address.`;
}
