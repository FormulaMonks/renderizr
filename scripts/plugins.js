/** The Vite plugins that compile the workspace, the set and the branding into the page. */
import { makeArtifactSafe } from "./escapes.js";

export const UNNAMED_WORKSPACE = "Workspace";

export const WORKSPACE_MODULE = "virtual:renderizr/workspace";

export const RESOLVED_WORKSPACE_MODULE = `\0${WORKSPACE_MODULE}`;

/** Only edit mode passes `version` (spec 7.4) and a DSL session's `error` (spec 5.3). */
export const workspaceModuleSource = (
    workspace,
    version = null,
    error = null,
) =>
    `export default ${JSON.stringify(workspace)};\nexport const version = ${JSON.stringify(version)};\nexport const error = ${JSON.stringify(error)};`;

const current = (value) => (typeof value === "function" ? value() : value);

/**
 * Edit mode serves the module from disk instead (ADR 15). `pnpm dev` passes
 * functions, read on every load, since its set reloads (spec 264).
 */
export function workspaceModule(workspace, error = null) {
    return {
        name: "renderizr:workspace",
        resolveId: (id) =>
            id === WORKSPACE_MODULE ? RESOLVED_WORKSPACE_MODULE : null,
        load: (id) =>
            id === RESOLVED_WORKSPACE_MODULE
                ? workspaceModuleSource(
                      current(workspace),
                      null,
                      current(error),
                  )
                : null,
    };
}

/* ------------------------------------------------------------------- set */

/** The rest of the set (ADR 26). */
export const SET_MODULE = "virtual:renderizr/set";

export const RESOLVED_SET_MODULE = `\0${SET_MODULE}`;

/**
 * @typedef {object} Branding
 *   As the page's `Branding` type (`src/vite-env.d.ts`) has it.
 * @property {object | null} logo
 * @property {{ family: string, css: string | null, metrics: { ascent: number, descent: number } | null } | null} font
 * @property {string | null} primaryColor
 */

export const NO_BRANDING = Object.freeze({
    logo: null,
    font: null,
    primaryColor: null,
});

export const brandingOf = ({ logo, font, primaryColor }) => ({
    logo,
    font,
    primaryColor,
});

/**
 * @typedef {object} WorkspacePayload
 *   What `<slug>.json` holds in a multi-file build.
 * @property {object} workspace
 * @property {Branding} branding `font.css` is null when the page already holds the same faces.
 * @property {object[]} crossings
 *
 * @typedef {object} PageSet
 * @property {object[]} crossings The landscape scoped workspace's crossings.
 * @property {{ slug: string, documents?: object | null, payload: WorkspacePayload }[]} workspaces
 * @property {boolean} [inline] Whether the page holds every payload (`--single-file`).
 */

/**
 * The landscape scoped workspace's own branding stays compiled into the page.
 * @returns {PageSet}
 */
export function pageSet(set, branding) {
    const embedded = branding.landscape.font?.css ?? null;
    return {
        crossings: set.landscape.crossings ?? [],
        workspaces: set.workspaces.map((member, at) => {
            const { logo, font, primaryColor } = branding.workspaces[at];
            return {
                slug: member.slug,
                documents: member.documents ?? null,
                payload: {
                    workspace: member.workspace,
                    branding: {
                        logo,
                        font: font && {
                            family: font.family,
                            css: font.css === embedded ? null : font.css,
                            metrics: font.metrics ?? null,
                        },
                        primaryColor,
                    },
                    crossings: member.crossings ?? [],
                },
            };
        }),
    };
}

/** Files `--artifact` always writes; `src/current-workspace.ts` holds the same list. */
const RESERVED_SLUGS = new Set(["workspace", "manifest"]);

/** No slug spells `--payload`: `slugOf` collapses every run of hyphens. */
export const payloadFile = (slug) =>
    RESERVED_SLUGS.has(slug) ? `${slug}--payload.json` : `${slug}.json`;

/** Pretty-printed, so Claude can read the file a range of lines at a time (spec 296). */
export const payloadSource = (payload) =>
    `${JSON.stringify(payload, null, 2)}\n`;

export const setMemberOf = ({ slug, documents, payload }) => ({
    slug,
    name: payload.workspace.name ?? UNNAMED_WORKSPACE,
    ...(documents ? { documents } : {}),
});

/** `landscape` and `buildDate` are null: the page has them compiled in. */
const setModuleSource = ({ crossings = [], workspaces = [], inline = false }) =>
    [
        "export const landscape = null;",
        "export const buildDate = null;",
        `export const crossings = ${JSON.stringify(crossings)};`,
        `export const workspaces = ${JSON.stringify(
            workspaces.map(setMemberOf),
        )};`,
        `export const inlined = ${
            inline
                ? JSON.stringify(
                      Object.fromEntries(
                          workspaces.map(({ slug, payload }) => [
                              slug,
                              payload,
                          ]),
                      ),
                  )
                : "null"
        };`,
    ].join("\n");

/**
 * The page loads each `<slug>.json` the first time the reader enters it (ADR 26).
 * `pnpm dev` passes `set` as a function, since its set reloads (spec 264).
 */
export function setModule(set = {}) {
    const files = () => {
        const { workspaces = [], inline = false } = current(set);
        return new Map(
            inline
                ? []
                : workspaces.map(({ slug, payload }) => [
                      payloadFile(slug),
                      payload,
                  ]),
        );
    };
    return {
        name: "renderizr:set",
        resolveId: (id) => (id === SET_MODULE ? RESOLVED_SET_MODULE : null),
        load: (id) =>
            id === RESOLVED_SET_MODULE ? setModuleSource(current(set)) : null,
        configureServer(server) {
            server.middlewares.use((request, response, next) => {
                const path = new URL(request.url ?? "/", "http://dev").pathname;
                const base = server.config.base ?? "/";
                const name = path.startsWith(base)
                    ? path.slice(base.length)
                    : null;
                const payload = name === null ? undefined : files().get(name);
                if (payload === undefined) return next();
                response.setHeader("Content-Type", "application/json");
                response.end(JSON.stringify(payload));
            });
        },
        generateBundle() {
            for (const [fileName, payload] of files())
                this.emitFile({
                    type: "asset",
                    fileName,
                    source: payloadSource(payload),
                });
        },
    };
}

/** The color's selector outweighs both color schemes' blocks in `main.css`. */
export function branding({ font, primaryColor = null }) {
    const css = [
        font?.css,
        primaryColor &&
            `html:root, html:root[data-theme] { --color-primary: ${primaryColor}; }`,
    ].filter(Boolean);
    return {
        name: "renderizr:branding",
        transformIndexHtml: {
            order: "pre",
            handler: (html) => ({
                html,
                tags: css.map((children) => ({
                    tag: "style",
                    children,
                    injectTo: "head",
                })),
            }),
        },
    };
}

/* ------------------------------------------------------------ single file */

/** Vite's own `index.html` holds no bundled code, so patterns can read its tags. */
export const SCRIPT_ELEMENT = /<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi;
const SCRIPT_SRC = /^<script\b[^>]*\ssrc="([^"]+)"/i;
const STYLE_TAG =
    /<link[^>]*\shref="([^"]+)"[^>]*\srel="stylesheet"[^>]*>|<link[^>]*\srel="stylesheet"[^>]*\shref="([^"]+)"[^>]*>/g;
const PRELOAD_TAG = /<link[^>]*rel="modulepreload"[^>]*>/g;
const ICON_TAG = /<link[^>]*rel="icon"[^>]*>/g;

const basename = (href) => href.replace(/^.*[/\\]/, "").split("?")[0];

/**
 * Vite leaves the marker on a dynamic import it inlines, a ReferenceError at
 * runtime. Vite 8.4 appends an id, which would otherwise break the chunk.
 */
const PRELOAD_MARKER = /__VITE_PRELOAD__(?:[\da-f]{32})?/g;

export const dropPreloadMarkers = (code) =>
    code.replace(PRELOAD_MARKER, "void 0");

export function singleFile() {
    return {
        name: "renderizr:single-file",
        enforce: "post",
        generateBundle(_options, bundle) {
            const scripts = new Map();
            const styles = new Map();

            for (const [fileName, output] of Object.entries(bundle)) {
                if (fileName.endsWith(".html")) continue;

                if (output.type === "chunk") {
                    scripts.set(
                        basename(fileName),
                        makeArtifactSafe(dropPreloadMarkers(output.code)),
                    );
                } else if (fileName.endsWith(".css")) {
                    styles.set(basename(fileName), String(output.source));
                }

                delete bundle[fileName];
            }

            for (const [fileName, output] of Object.entries(bundle)) {
                if (!fileName.endsWith(".html")) continue;

                // Functions, so `$&` in vendor code is no substitution pattern.
                // Blank lines go before inlining: in inlined Markdown they matter.
                const html = String(output.source)
                    .replace(PRELOAD_TAG, () => "")
                    .replace(ICON_TAG, () => "")
                    .replace(/\n\s*\n/g, "\n")
                    .replace(STYLE_TAG, (tag, href, hrefAlt) => {
                        const css = styles.get(basename(href ?? hrefAlt ?? ""));
                        return css === undefined
                            ? tag
                            : `<style>${css}</style>`;
                    })
                    .replace(SCRIPT_ELEMENT, (tag) => {
                        const src = tag.match(SCRIPT_SRC)?.[1];
                        const code = src && scripts.get(basename(src));
                        return code === undefined
                            ? tag
                            : `<script type="module">${code}</script>`;
                    });

                output.source = html;
            }
        },
    };
}
