/**
 * The workspace trail (ADR 26), one address segment per workspace crossed
 * into: `#/orders/payments/?view=Containers`. Only the follower enters one.
 */

import type { History, Location } from "history";
import {
    landingSearch,
    missingLanding,
    WorkspaceModel,
    type Landing,
    type WorkspaceTarget,
} from "./model";
import { carryPerspective } from "./perspective-address";
import type { SetWorkspace, WorkspaceSet } from "./workspace-set";

export type Trail = readonly string[];

/** A workspace already on the trail cuts it back there, so none repeats. */
export function crossInto(trail: Trail, slug: string | null): string[] {
    if (slug === null) return [];
    const at = trail.indexOf(slug);
    return at >= 0 ? trail.slice(0, at + 1) : [...trail, slug];
}

const decode = (segment: string) => {
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
};

export const trailOf = (pathname: string): string[] =>
    pathname
        .split("/")
        .filter(Boolean)
        .map(decode)
        .reduce<string[]>(crossInto, []);

export const trailPath = (trail: Trail): string =>
    trail.length === 0
        ? "/"
        : `/${trail.map((slug) => encodeURIComponent(slug)).join("/")}/`;

export const workspaceOf = (pathname: string): string | null =>
    trailOf(pathname).at(-1) ?? null;

/** Such an address is the follower's to enter; the page draws again after. */
export const inOtherWorkspace = (pathname: string, shown: string | null) =>
    workspaceOf(pathname) !== shown;

/** Slug `null` leads to the landscape; `undefined` on the landscape itself. */
export function parentOf(
    trail: Trail,
): { slug: string | null; trail: string[] } | undefined {
    if (trail.length === 0) return undefined;
    const rest = trail.slice(0, -1);
    return { slug: rest.at(-1) ?? null, trail: rest };
}

export function existingTrail(
    trail: Trail,
    has: (slug: string) => boolean,
): { trail: string[]; missing: string | null } {
    const at = trail.findIndex((slug) => !has(slug));
    return at < 0
        ? { trail: [...trail], missing: null }
        : { trail: trail.slice(0, at), missing: trail[at] };
}

/* -------------------------------------------------------------- follower */

export type TrailSource = {
    set: WorkspaceSet;
    history: History;
    notice: (text: string) => void;
    error: (text: string) => void;
};

export type TrailFollower = {
    readonly ready: Promise<void>;
    /** A view or page the target lacks lands on its default view, with a notice. */
    cross(target: WorkspaceTarget): void;
    stop(): void;
};

export const DEFAULT_VIEW = `?${landingSearch(null)}`;

/**
 * A workspace the set no longer has falls back to the nearest earlier one;
 * one that won't load puts the address back where the reader was.
 */
export function followTrail({
    set,
    history,
    notice,
    error,
}: TrailSource): TrailFollower {
    const has = (slug: string) =>
        set.workspaces.some((member) => member.slug === slug);

    let crossing: { slug: string; landing: Landing } | null = null;
    /** Where the reader was last in a workspace that loaded. */
    let settled: { pathname: string; search: string } = {
        pathname: "/",
        search: DEFAULT_VIEW,
    };
    /** So moving within a workspace enters nothing. */
    let entered: string | null = null;
    let ready: Promise<void> = Promise.resolve();

    const landed = (workspace: SetWorkspace, landing: Landing) => {
        const model = new WorkspaceModel(workspace.workspace);
        const missing = missingLanding(model, landing);
        const shown = model.getViews()[0];
        if (missing && shown) {
            const name = model.getDrawerNameForView(shown) || shown.key;
            notice(
                `${workspace.name} has no ${missing}, so the page shows ${name}.`,
            );
        }
    };

    /** Returns false when it rewrites an address the set can't follow. */
    const follow = (location: Location): boolean => {
        const written = location.pathname.split("/").filter(Boolean);
        const { trail, missing } = existingTrail(
            trailOf(location.pathname),
            has,
        );
        if (missing !== null || trail.length !== written.length) {
            history.replace({
                pathname: trailPath(trail),
                search: missing === null ? location.search : DEFAULT_VIEW,
            });
            if (missing !== null) {
                notice(
                    `This site no longer has the ${missing} workspace, so the page shows ${set.nameOf(trail.at(-1) ?? null)}.`,
                );
            }
            return false;
        }

        if (location.pathname === entered) {
            settled = location;
            return true;
        }
        entered = location.pathname;
        const slug = trail.at(-1) ?? null;
        const waiting = crossing?.slug === slug ? crossing : null;
        crossing = null;
        ready = set.enterWorkspace(slug).then(
            (workspace) => {
                if (entered !== location.pathname) return;
                settled = history.location;
                if (waiting) landed(workspace, waiting.landing);
            },
            (failure: unknown) => {
                if (entered !== location.pathname) return;
                error(
                    failure instanceof Error
                        ? failure.message
                        : String(failure),
                );
                entered = settled.pathname;
                history.replace(settled);
            },
        );
        return true;
    };

    const first = history.location;
    // The first address rewrites itself before anything follows it.
    if (!follow(first)) follow(history.location);
    const unlisten = history.listen(({ location }) => {
        follow(location);
    });

    return {
        get ready() {
            return ready;
        },
        cross(target) {
            const trail =
                target.trail ??
                crossInto(trailOf(history.location.pathname), target.slug);
            crossing = { slug: target.slug, landing: target.landing };
            history.push({
                pathname: trailPath(trail),
                search: carryPerspective(
                    landingSearch(target.landing),
                    history.location.search,
                ),
            });
        },
        stop: unlisten,
    };
}
