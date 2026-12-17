/**
 * The set `pnpm dev` previews, kept up to date while the author works (spec
 * 264, _Previewing a set with `pnpm dev`_).
 */

import { stat } from "node:fs/promises";
import {
    basename,
    dirname,
    isAbsolute,
    relative,
    resolve,
    sep,
} from "node:path";
import { fileURLToPath } from "node:url";
import {
    loadSetBranding,
    NO_BRANDING_FLAGS,
    writeBrandingNotices,
} from "./branding.js";
import { DEBOUNCE_MS } from "./dsl-pipeline.js";
import { scanDsl, staleExports, under } from "./dsl-scan.js";
import {
    pageSet,
    RESOLVED_SET_MODULE,
    RESOLVED_WORKSPACE_MODULE,
    brandingOf,
    NO_BRANDING,
    setModule,
    UNNAMED_WORKSPACE,
    workspaceModule,
} from "./plugins.js";
import {
    DslError,
    loadSet,
    WORKSPACE_FILE,
    writeSetMessages,
} from "./workspace-set.js";

/** `src/dev-set.ts` names it too. */
export const SET_ERROR_EVENT = "renderizr:set-error";

const BRANDING_FLAGS = {
    logo: "--logo",
    logoAlt: "--logo-alt",
    logoHref: "--logo-href",
    font: "--font",
    primaryColor: "--primary-color",
};

const EMPTY_WORKSPACE = Object.freeze({
    name: UNNAMED_WORKSPACE,
    model: {},
    views: {},
    documentation: {},
});

/**
 * Renderizr's arguments come after the first `--`, since Vite rejects any
 * option it doesn't know.
 *
 * @returns {{ positionals: string[], flags: object, singleFile: boolean }}
 */
export function devArgs(argv) {
    const after = argv.indexOf("--");
    const args = after === -1 ? [] : argv.slice(after + 1);
    const takesValue = Object.values(BRANDING_FLAGS);
    const flag = (name) => {
        const at = args.indexOf(name);
        return at === -1 ? null : (args[at + 1] ?? null);
    };
    return {
        positionals: args.filter(
            (arg, at) =>
                !arg.startsWith("-") && !takesValue.includes(args[at - 1]),
        ),
        flags: {
            ...NO_BRANDING_FLAGS,
            ...Object.fromEntries(
                Object.entries(BRANDING_FLAGS).map(([key, name]) => [
                    key,
                    flag(name),
                ]),
            ),
        },
        singleFile: args.includes("--single-file"),
    };
}

/* ---------------------------------------------------------------- errors */

function pageError(error, blank) {
    for (let cause = error; cause; cause = cause.cause) {
        if (cause instanceof DslError)
            return { message: cause.detail, source: cause.source, blank };
    }
    return { message: error.message, source: null, blank };
}

/* ------------------------------------------------------------- the set */

/** `.git`, the tools' own folders and editors' swap files hold no workspace. */
const hidden = (path, folder) =>
    relative(folder, path)
        .split(sep)
        .some((part) => part.startsWith(".") || part === "node_modules");

/**
 * Loads the set as `renderizr` does. With no positional, the caller passes
 * `RENDERIZR_WORKSPACE` or this repository's own workspace.
 */
export async function devSet({
    positionals,
    flags = NO_BRANDING_FLAGS,
    singleFile = false,
    cwd = process.cwd(),
    env = process.env,
    output = process.stderr,
    debounce = DEBOUNCE_MS,
}) {
    /** Kept across loads, so only a changed DSL goes back to the tools. */
    const exports = new Map();
    const scans = new Map();
    let files = new Set();
    let loaded = null;
    let error = null;

    const inputs = await Promise.all(
        positionals
            .filter((positional) => !/^https?:\/\//i.test(positional))
            .map(async (positional) => {
                const path = /^file:/i.test(positional)
                    ? fileURLToPath(positional)
                    : resolve(cwd, positional);
                const found = await stat(path).catch(() => null);
                return { path, folder: Boolean(found?.isDirectory()) };
            }),
    );

    const load = async () => {
        const read = new Set();
        try {
            const set = await loadSet(positionals, {
                cwd,
                env,
                output,
                exports,
                onRead: (path) => read.add(path),
            });
            writeSetMessages(set, output);
            const branding = await loadSetBranding({ flags, set, cwd });
            writeBrandingNotices(branding, output);
            loaded = {
                workspace: set.landscape.workspace,
                branding: brandingOf(branding.landscape),
                set: pageSet(set, branding),
            };
            files = read;
            error = null;
        } catch (failure) {
            for (const path of read) files.add(path);
            error = pageError(failure, loaded === null);
            output.write(`The set didn't load: ${failure.message}\n`);
        }
        // Rescan each local DSL after its export: a new `!include` joins
        // its dependencies.
        const dsl = new Set(
            [...files, ...exports.keys()].filter(
                (key) => isAbsolute(key) && key.endsWith(".dsl"),
            ),
        );
        scans.clear();
        for (const path of dsl) scans.set(path, await scanDsl(path));
    };

    await load();

    /** The page compiles these in, so a change restarts the server. */
    const compiled = () =>
        JSON.stringify(
            loaded && {
                name: loaded.workspace.name,
                branding: loaded.branding,
            },
        );
    const compiledIn = compiled();

    const watched = () => [
        ...inputs.map(({ path }) => path),
        ...files,
        ...[...scans.keys()].map((path) => dirname(path)),
        ...[...scans.values()].flatMap((scan) => scan.files),
    ];

    const touches = (path) => {
        const roots = watched().filter((root) => under(path, root));
        if (roots.length === 0 || roots.every((root) => hidden(path, root)))
            return false;
        if (files.has(path)) return true;
        if (
            inputs.some(
                (input) =>
                    input.folder &&
                    dirname(path) === input.path &&
                    WORKSPACE_FILE.test(basename(path)),
            )
        )
            return true;
        return staleExports([path], scans).length > 0;
    };

    const landscape = {
        workspace: loaded?.workspace ?? EMPTY_WORKSPACE,
        branding: loaded?.branding ?? NO_BRANDING,
    };

    const reloader = {
        name: "renderizr:dev-set",
        configureServer(server) {
            server.watcher.add(watched());

            const changed = new Set();
            let timer = null;
            let running = null;
            let closed = false;

            const drop = () => {
                for (const id of [
                    RESOLVED_WORKSPACE_MODULE,
                    RESOLVED_SET_MODULE,
                ]) {
                    const module = server.moduleGraph.getModuleById(id);
                    if (module) server.moduleGraph.invalidateModule(module);
                }
            };

            const reload = async () => {
                while (changed.size > 0 && !closed) {
                    const paths = [...changed];
                    changed.clear();
                    for (const dsl of staleExports(paths, scans))
                        exports.delete(dsl);
                    await load();
                    server.watcher.add(watched());
                    if (error) {
                        drop();
                        server.ws.send(SET_ERROR_EVENT, error);
                    } else if (compiled() !== compiledIn) {
                        closed = true;
                        await server.restart();
                    } else {
                        drop();
                        server.ws.send({ type: "full-reload" });
                    }
                }
            };

            server.watcher.on("all", (_event, path) => {
                const absolute = resolve(path);
                if (closed || !touches(absolute)) return;
                changed.add(absolute);
                clearTimeout(timer);
                timer = setTimeout(() => {
                    if (running) return;
                    running = reload()
                        .catch((failure) => output.write(`${failure.stack}\n`))
                        .finally(() => {
                            running = null;
                        });
                }, debounce);
            });
            server.httpServer?.once("close", () => {
                closed = true;
                clearTimeout(timer);
            });
        },
        handleHotUpdate({ file }) {
            // The set's files belong to this plugin, never to Vite's HMR.
            if (touches(resolve(file))) return [];
        },
    };

    return {
        landscape,
        plugins: [
            workspaceModule(
                () => loaded?.workspace ?? EMPTY_WORKSPACE,
                () => error,
            ),
            setModule(() => ({
                ...(loaded?.set ?? {}),
                inline: singleFile,
            })),
            reloader,
        ],
    };
}
