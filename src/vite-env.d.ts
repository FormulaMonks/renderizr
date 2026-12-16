/// <reference types="vite/client" />

/** The constants the build defines and the virtual modules it serves. */

declare const workspaceData: Record<string, unknown>;

/** `--logo`, then `renderizr.logo`, of the workspace the page lands on. */
declare const __RENDERIZR_LOGO__: import("virtual:renderizr/set").Logo | null;

/** `--font`, then `renderizr.font`, of the workspace the page lands on. */
declare const __RENDERIZR_FONT__: string | null;

/** The `hhea` metrics the build reads from the face it fetched. */
declare const __RENDERIZR_FONT_METRICS__:
    | import("./engine/contract").FontMetrics
    | null;

declare const __RENDERIZR_VERSION__: string | null;

/**
 * `null` under `--artifact`, whose `manifest.json` carries it, so the
 * runtime holds nothing that changes from one build to the next.
 */
declare const __RENDERIZR_BUILD_DATE__: string | null;

/** What a silent Mermaid source fills its nodes with. */
declare const __RENDERIZR_PRIMARY_COLOR__: string | null;

/** Only the acceptance harness sets it (spec 15.1). */
declare const __RENDERIZR_ENGINE_REPORT__: boolean;

/** False in every build, so no edit mode code reaches built output (ADR 15). */
declare const __RENDERIZR_EDIT_MODE__: boolean;

declare module "virtual:renderizr/workspace" {
    const workspace: Record<string, unknown>;
    export default workspace;
    export const version: string | null;
    /** The last failed DSL run or set load; `blank` while nothing has loaded. */
    export const error: {
        message: string;
        blank: boolean;
        source?: string | null;
    } | null;
}

/** The rest of the set (ADR 26), which `scripts/plugins.js` compiles in. */
declare module "virtual:renderizr/set" {
    /** Embedded as a data URI. */
    export type Logo = {
        src: string;
        alt: string;
        href: string | null;
        width: number | null;
        height: number | null;
    };
    export type Branding = {
        logo: Logo | null;
        /** `css` is `null` when the page already holds the faces. */
        font: {
            family: string;
            css: string | null;
            metrics: import("./engine/contract").FontMetrics | null;
        } | null;
        primaryColor: string | null;
    };
    export type Crossing = {
        element: string;
        slug: string;
        via: "workspace-link" | "followed-link" | "name";
        url?: string;
    };
    export type SetMember = import("./model").SetMember;
    export type WorkspacePayload = {
        workspace: Record<string, unknown>;
        branding: Branding;
        crossings: Crossing[];
    };
    /** What `workspace.json` holds under `--artifact`. */
    export type LandscapePayload = WorkspacePayload & {
        workspaces: SetMember[];
    };
    /** Loaded from `workspace.json` under `--artifact`; else `null`. */
    export const landscape: LandscapePayload | null;
    /** From `manifest.json` under `--artifact`; else `null`. */
    export const buildDate: string | null;
    export const crossings: Crossing[];
    export const workspaces: SetMember[];
    /** Under `--single-file` only. */
    export const inlined: Record<string, WorkspacePayload> | null;
}
