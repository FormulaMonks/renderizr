/**
 * The set the page holds (ADR 26), built from what it is given so a test can
 * drive it; `src/current-workspace.ts` holds the page's one set.
 */

import type { SetMember } from "./model";
import type {
    Branding,
    Crossing,
    WorkspacePayload,
} from "virtual:renderizr/set";

export type SetWorkspace = {
    /** `null` for the landscape scoped workspace and a lone workspace. */
    slug: string | null;
    name: string;
    workspace: Record<string, unknown>;
    branding: Branding;
    crossings: Crossing[];
};

export type WorkspaceSetSource = {
    landscape: WorkspacePayload;
    workspaces: readonly SetMember[];
    load: (slug: string) => Promise<WorkspacePayload>;
};

export type WorkspaceListener = (entered: SetWorkspace) => void;

export type WorkspaceSet = {
    readonly landscape: SetWorkspace;
    readonly workspaces: readonly SetMember[];
    /** Without loading it; a slug the set doesn't hold names itself. */
    nameOf(slug: string | null): string;
    currentWorkspace(): SetWorkspace;
    /**
     * Rejects, leaving the reader where they are, on a slug the set doesn't
     * hold or a workspace that won't load. The last entry wins.
     */
    enterWorkspace(slug: string | null): Promise<SetWorkspace>;
    onWorkspaceEntered(listener: WorkspaceListener): () => void;
};

/** As the build's title names a workspace that gives no name. */
const UNNAMED = "Workspace";

const setWorkspace = (
    slug: string | null,
    { workspace, branding, crossings }: WorkspacePayload,
): SetWorkspace => ({
    slug,
    name: typeof workspace.name === "string" ? workspace.name : UNNAMED,
    workspace,
    branding,
    crossings,
});

export function createWorkspaceSet({
    landscape,
    workspaces,
    load,
}: WorkspaceSetSource): WorkspaceSet {
    const landscapeWorkspace = setWorkspace(null, landscape);
    let current = landscapeWorkspace;
    const entered = new Map<string | null, Promise<SetWorkspace>>([
        [null, Promise.resolve(current)],
    ]);
    const listeners = new Set<WorkspaceListener>();
    /** So a slow load never overrides a later one. */
    let entries = 0;

    const loaded = (slug: string | null) => {
        const known = entered.get(slug);
        if (known) return known;
        if (!workspaces.some((member) => member.slug === slug))
            return Promise.reject(
                new Error(`This set has no workspace "${slug}".`),
            );
        const loading = load(slug as string).then(
            (payload) => setWorkspace(slug, payload),
            (error) => {
                // The next entry tries again.
                entered.delete(slug);
                throw error;
            },
        );
        entered.set(slug, loading);
        return loading;
    };

    return {
        landscape: landscapeWorkspace,
        workspaces,
        nameOf: (slug) =>
            slug === null
                ? landscapeWorkspace.name
                : (workspaces.find((member) => member.slug === slug)?.name ??
                  slug),
        currentWorkspace: () => current,
        async enterWorkspace(slug) {
            entries += 1;
            const entry = entries;
            const next = await loaded(slug);
            if (entry !== entries || next === current) return next;
            current = next;
            for (const listener of listeners) listener(next);
            return next;
        },
        onWorkspaceEntered(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}
