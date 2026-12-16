/** The types of `documentation-scopes.js`, for the page's TypeScript. */

import type {
    DocumentationScope,
    DocumentationScopeType,
    DocumentedElement,
    DocumentedWorkspace,
    SlugCollision,
} from "./documentation";

export declare const sectionId: (section: {
    id?: string;
    filename?: string;
}) => string;

export declare const scopedId: (path: string, id: string) => string;

export declare const searchOf: (
    params: URLSearchParams | Record<string, string>,
) => string;

export type Placed = {
    type: Exclude<DocumentationScopeType, "Workspace">;
    element: DocumentedElement;
    names: string[];
    path: string;
    /** Nearest first. */
    ancestors: string[];
};

export declare function placeElements(workspace: DocumentedWorkspace): {
    placed: Placed[];
    collisions: SlugCollision[];
};

export declare function documentationScopes(
    workspace: DocumentedWorkspace,
): DocumentationScope[];
