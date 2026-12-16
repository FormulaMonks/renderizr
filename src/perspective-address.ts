/**
 * The perspective a reader picks, held by the address alone; a pick replaces
 * the history entry, so Back never walks through picks.
 */

import type { History } from "history";
import { hasPerspective } from "./model/perspectives";
import type { WorkspaceModel } from "./model/workspace";
import { inOtherWorkspace, workspaceOf } from "./workspace-trail";

/* ----------------------------------------------------------- the address */

export const PERSPECTIVE_PARAM = "perspective";

export function perspectiveOf(search: string): string | null {
    return new URLSearchParams(search).get(PERSPECTIVE_PARAM) || null;
}

export function withPerspective(search: string, name: string | null): string {
    const params = new URLSearchParams(search);
    if (name) params.set(PERSPECTIVE_PARAM, name);
    else params.delete(PERSPECTIVE_PARAM);
    return params.toString();
}

/** What a crossing writes, so the perspective crosses too. */
export function carryPerspective(search: string, from: string): string {
    return `?${withPerspective(search, perspectiveOf(from))}`;
}

/* ---------------------------------------------------------- the notices */

export function unknownPerspective(workspace: string, name: string): string {
    return `${workspace} has no perspective ${name}, so the page shows none.`;
}

export function nothingCarries(view: string, name: string): string {
    return `Nothing in ${view} carries the ${name} perspective.`;
}

/* ------------------------------------------------------------ following */

export type PerspectiveSource = {
    history: History;
    model: WorkspaceModel;
    workspace: string;
    /** A crossing drops a name the workspace lacks without a word. */
    crossed: boolean;
    /** So a reader back from the documentation hears no notice twice. */
    opened: boolean;
    notice: (text: string) => void;
    apply: (name: string | null) => void;
};

export type PerspectiveFollower = {
    selected(): string | null;
    pick(name: string | null): void;
    /** The view a shared link opens says when it carries none of the name. */
    viewShown(view: string, names: readonly string[]): void;
    /** Edit mode's new workspace; a name it lacks leaves the address. */
    swap(model: WorkspaceModel): void;
    stop(): void;
};

/** Addresses of another workspace or page are not the follower's. */
export function followPerspective({
    history,
    model: first,
    workspace,
    crossed,
    opened,
    notice,
    apply,
}: PerspectiveSource): PerspectiveFollower {
    const shown = workspaceOf(history.location.pathname);
    let model = first;
    let current: string | null = null;
    /** The next view shown tells when it carries none of the name. */
    let announce = false;
    let names: readonly string[] | null = null;

    const write = (name: string | null) => {
        const { location } = history;
        history.replace({
            pathname: location.pathname,
            search: `?${withPerspective(location.search, name)}`,
            hash: location.hash,
        });
    };

    /** Drops a name the workspace lacks, with a notice when `loud`. */
    const read = (loud: boolean): string | null => {
        const name = perspectiveOf(history.location.search);
        if (name === null || hasPerspective(model, name)) return name;
        write(null);
        if (loud) notice(unknownPerspective(workspace, name));
        return null;
    };

    const ours = (pathname: string, search: string) => {
        if (inOtherWorkspace(pathname, shown)) return false;
        const page = new URLSearchParams(search).get("page");
        return page === null || page === "diagrams";
    };

    current = read(!crossed);
    announce = opened && !crossed && current !== null;

    const unlisten = history.listen(({ location }) => {
        if (!ours(location.pathname, location.search)) return;
        const next = read(true);
        if (next === current) return;
        const typed = perspectiveOf(location.search) === next && next !== null;
        current = next;
        apply(next);
        // A name typed into the address is a link of its own.
        if (typed && names && !names.includes(next)) announce = true;
    });

    return {
        selected: () => current,
        pick: write,
        viewShown(view, drawn) {
            names = drawn;
            if (!announce) return;
            announce = false;
            if (current !== null && !drawn.includes(current))
                notice(nothingCarries(view, current));
        },
        swap(arrived) {
            model = arrived;
            const next = read(true);
            if (next === current) return;
            current = next;
            apply(next);
        },
        stop: unlisten,
    };
}
