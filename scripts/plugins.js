import { makeArtifactSafe } from "./escapes.js";

/**
 * The name a workspace goes by when it gives none: the page title's and the
 * set's. `src/workspace-set.ts` holds the page's own.
 */
export const UNNAMED_WORKSPACE = "Workspace";

/** The module the page imports its workspace from. */
export const WORKSPACE_MODULE = "virtual:renderizr/workspace";

/** The id Vite gives `WORKSPACE_MODULE` once a plugin resolves it. */
export const RESOLVED_WORKSPACE_MODULE = `\0${WORKSPACE_MODULE}`;

/**
 * The source of `WORKSPACE_MODULE`: the workspace as its default export, and
 * as `version` the version of `workspace.json` edit mode loaded it from
 * (spec 7.4), `null` anywhere else. In a DSL session, `error` is the DSL
 * pipeline's error, `{ message, blank }`, while the last run failed (spec
 * 5.3); `null` anywhere else.
 */
export const workspaceModuleSource = (
    workspace,
    version = null,
    error = null,
) =>
    `export default ${JSON.stringify(workspace)};\nexport const version = ${JSON.stringify(version)};\nexport const error = ${JSON.stringify(error)};`;

/** `value`, or what it gives when it is a function: a value read late. */
const current = (value) => (typeof value === "function" ? value() : value);

/**
 * Compiles `workspace` into the page as `WORKSPACE_MODULE`. Builds and
 * `pnpm dev` use this; edit mode serves the module from disk instead
 * (ADR 15). `pnpm dev` passes `workspace`, and `error`, as functions,
 * read on every load, since its set reloads (spec 264).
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

/** The module the page imports the rest of its set from (ADR 26). */
export const SET_MODULE = "virtual:renderizr/set";

/** The id Vite gives `SET_MODULE` once a plugin resolves it. */
export const RESOLVED_SET_MODULE = `\0${SET_MODULE}`;

/**
 * @typedef {object} Branding
 *   A workspace's branding, loaded, as the page's `Branding` type
 *   (`src/vite-env.d.ts`) has it: the logo as `loadLogo` gives it, the
 *   font's family with its embedded faces, and the primary color, each
 *   `null` when the workspace has none.
 * @property {object | null} logo
 * @property {{ family: string, css: string | null, metrics: { ascent: number, descent: number } | null } | null} font
 * @property {string | null} primaryColor
 */

/** The branding of a workspace that has none. */
export const NO_BRANDING = Object.freeze({
    logo: null,
    font: null,
    primaryColor: null,
});

/** `loaded`, as `loadBranding` gives it, without its notices. */
export const brandingOf = ({ logo, font, primaryColor }) => ({
    logo,
    font,
    primaryColor,
});

/**
 * @typedef {object} WorkspacePayload
 *   One software system scoped workspace of a set, as the page enters it:
 *   the file `<slug>.json` holds it in a multi-file build.
 * @property {object} workspace The workspace JSON.
 * @property {Branding} branding Its branding, with `font.css: null` when
 *   the landscape scoped workspace's faces, already in the page, are the
 *   same.
 * @property {object[]} crossings Its elements that lead into another
 *   workspace of the set, as `loadSet` gives them.
 *
 * @typedef {object} PageSet
 *   The set as the page takes it.
 * @property {object[]} crossings The landscape scoped workspace's crossings.
 * @property {{ slug: string, documents?: object | null, payload: WorkspacePayload }[]} workspaces
 *   Each other workspace, with what its software system carries as a
 *   documentation scope, as `loadSet` records it in `documents`.
 * @property {boolean} [inline] Whether the page holds every payload, as
 *   `--single-file` needs, rather than loading each from its file.
 */

/**
 * The set `loadSet` gives, with the branding `loadSetBranding` loads for
 * it, as the page takes it. The landscape scoped workspace's own branding
 * stays compiled into the page, as a lone workspace's is.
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

/**
 * The slugs whose `<slug>.json` would be a file `--artifact` always writes:
 * `workspace.json` and `manifest.json`. `src/current-workspace.ts` holds the
 * same list.
 */
const RESERVED_SLUGS = new Set(["workspace", "manifest"]);

/**
 * What a workspace's file is called in `--out`: its slug, or for a reserved
 * slug its slug and `--payload`, which no slug spells, since `slugOf`
 * collapses every run of hyphens into one.
 */
export const payloadFile = (slug) =>
    RESERVED_SLUGS.has(slug) ? `${slug}--payload.json` : `${slug}.json`;

/**
 * A payload as its file holds it: pretty-printed, so each line stays short
 * and Claude can read the file a range of lines at a time (spec 296).
 */
export const payloadSource = (payload) =>
    `${JSON.stringify(payload, null, 2)}\n`;

/**
 * A workspace of `PageSet.workspaces` as the page names it before loading
 * it: its slug, its name, and what its software system carries as a
 * documentation scope when it carries anything.
 */
export const setMemberOf = ({ slug, documents, payload }) => ({
    slug,
    name: payload.workspace.name ?? UNNAMED_WORKSPACE,
    ...(documents ? { documents } : {}),
});

/**
 * The source of `SET_MODULE`: the landscape scoped workspace's
 * `crossings`, each other workspace as `setMemberOf` names it as
 * `workspaces`, and
 * as `inlined` every payload by slug when the page holds them, `null` when
 * it loads each from its file. `landscape` and `buildDate` are `null`: the
 * page holds the landscape scoped workspace and the build date compiled in.
 */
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
 * Compiles the rest of `set`, a `PageSet`, into the page as `SET_MODULE`,
 * and writes each other workspace into `--out` as `<slug>.json`, which the
 * page loads the first time the reader enters it (ADR 26). The dev server
 * serves the same files. With `inline`, the page holds every workspace and
 * the build writes no file of its own. A lone workspace's set names no
 * other workspace. `pnpm dev` passes `set` as a function, read on every
 * load and request, since its set reloads (spec 264).
 */
export function setModule(set = {}) {
    /** The payload of each file the page loads, by file name. */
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

/**
 * Injects the embedded font faces, and the primary color when one is set,
 * before first paint. The color's selector outweighs both color schemes'
 * blocks in `main.css`, so it holds in light and dark alike, and the colors
 * `main.css` derives from it follow.
 */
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

/**
 * A script element, open tag to close tag. Vite's own `index.html` holds no
 * bundled code, so its tags can be read with patterns.
 */
export const SCRIPT_ELEMENT = /<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi;
const SCRIPT_SRC = /^<script\b[^>]*\ssrc="([^"]+)"/i;
const STYLE_TAG =
    /<link[^>]*\shref="([^"]+)"[^>]*\srel="stylesheet"[^>]*>|<link[^>]*\srel="stylesheet"[^>]*\shref="([^"]+)"[^>]*>/g;
const PRELOAD_TAG = /<link[^>]*rel="modulepreload"[^>]*>/g;
const ICON_TAG = /<link[^>]*rel="icon"[^>]*>/g;

const basename = (href) => href.replace(/^.*[/\\]/, "").split("?")[0];

/**
 * Vite's preload marker, with the id Vite 8.4 appends to it. Vite leaves it
 * behind on a dynamic import it inlines, and nothing resolves it afterwards,
 * so the page dies on a ReferenceError. Without the id in the pattern, the
 * id stays glued to the `void 0` that replaces the marker and the chunk no
 * longer parses.
 */
const PRELOAD_MARKER = /__VITE_PRELOAD__(?:[\da-f]{32})?/g;

/** `code` with every Vite preload marker replaced by `void 0`. */
export const dropPreloadMarkers = (code) =>
    code.replace(PRELOAD_MARKER, "void 0");

/**
 * Folds every emitted chunk and stylesheet into the HTML, leaving one file with
 * no network dependencies at all.
 */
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

                // Every replacement uses a function so that `$&` and friends
                // inside minified vendor code are not treated as substitution
                // patterns — that failure produces a plausible-looking file
                // with vendor bundles spliced into each other.
                //
                // The blank lines the dropped links leave behind go before
                // anything is inlined. The inlined code carries the
                // workspace's documentation and decisions as template
                // literals, where a blank line is Markdown: it separates
                // paragraphs and closes a `<details>` summary.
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
