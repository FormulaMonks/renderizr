/**
 * The page's one set (ADR 26) and the workspace the reader is in, which the
 * address names through the workspace trail.
 */

import history from "history/hash";
import landscapeWorkspace from "virtual:renderizr/workspace";
import {
    buildDate as loadedBuildDate,
    crossings,
    inlined,
    landscape,
    type WorkspacePayload,
    workspaces,
} from "virtual:renderizr/set";
import { showError, showNotice } from "./components/toast";
import type { SetLinks, WorkspaceTarget } from "./model";
import { createWorkspaceSet, type SetWorkspace } from "./workspace-set";
import {
    followTrail,
    parentOf,
    type TrailFollower,
    trailOf,
    trailPath,
} from "./workspace-trail";

/** Files `--artifact` always writes, as `scripts/plugins.js` lists them. */
const RESERVED_SLUGS = new Set(["workspace", "manifest"]);

const payloadFile = (slug: string) =>
    RESERVED_SLUGS.has(slug) ? `${slug}--payload.json` : `${slug}.json`;

/** `--single-file` holds each payload in the page; other builds fetch it. */
async function load(slug: string): Promise<WorkspacePayload> {
    const held = inlined?.[slug];
    if (held) return held;
    const file = payloadFile(slug);
    const response = await fetch(`./${encodeURIComponent(file)}`);
    if (!response.ok)
        throw new Error(
            `Couldn't load ${file}: ${response.status} ${response.statusText}`,
        );
    return response.json();
}

const set = createWorkspaceSet({
    // `--artifact` loads it from `workspace.json`.
    landscape: landscape ?? {
        workspace: landscapeWorkspace,
        branding: {
            logo: __RENDERIZR_LOGO__,
            // Its faces are in the page from first paint.
            font: __RENDERIZR_FONT__
                ? {
                      family: __RENDERIZR_FONT__,
                      css: null,
                      metrics: __RENDERIZR_FONT_METRICS__,
                  }
                : null,
            primaryColor: __RENDERIZR_PRIMARY_COLOR__,
        },
        crossings,
    },
    workspaces,
    load,
});

/** The export's title block falls back to it without a `lastModifiedDate`. */
export const buildDate = loadedBuildDate ?? __RENDERIZR_BUILD_DATE__;

export const setWorkspaces = set.workspaces;

export const currentWorkspace = set.currentWorkspace;

/** `null` enters the landscape scoped workspace. */
export const enterWorkspace = set.enterWorkspace;

export const onWorkspaceEntered = set.onWorkspaceEntered;

export const setLinksOf = (entered: SetWorkspace): SetLinks => ({
    workspaces: set.workspaces,
    crossings: entered.crossings,
});

let follower: TrailFollower | null = null;

/** Settles once the reader is in the workspace the address names. */
export function followWorkspaceTrail(): Promise<void> {
    follower ??= followTrail({
        set,
        history,
        notice: (text) => void showNotice(text),
        error: (text) => void showError(text),
    });
    return follower.ready;
}

export function crossWorkspace(target: WorkspaceTarget): void {
    follower?.cross(target);
}

/** The workspace the header leads back to; `null` on the landscape. */
export function parentWorkspace(
    pathname: string,
): { name: string; pathname: string } | null {
    const parent = parentOf(trailOf(pathname));
    if (!parent) return null;
    return {
        name: set.nameOf(parent.slug),
        pathname: trailPath(parent.trail),
    };
}
