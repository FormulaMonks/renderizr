/**
 * Edit mode's Vite plugin (spec 4.4, ADR 15): it serves the workspace module from
 * disk, takes the page's saves and tells the open pages of every change.
 */

import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { loadWorkspace } from "./assets.js";
import {
    brandingChanges,
    brandingProperties,
    checkBranding,
} from "./branding.js";
import { triggersRun } from "./dsl-pipeline.js";
import {
    RESOLVED_WORKSPACE_MODULE,
    WORKSPACE_MODULE,
    workspaceModuleSource,
} from "./plugins.js";
import {
    StaleVersionError,
    versionOf,
    WorkspaceWriter,
} from "./workspace-writer.js";

/** Where the page posts its saves. `src/components/edit-session.ts` names it too. */
export const SAVE_PATH = "/__renderizr/save";

/** The header that carries the session token, as Node spells it. */
const TOKEN_HEADER = "x-renderizr-token";

/**
 * The custom events between the server and its pages (spec 6.1).
 * `src/pages/diagrams-edit.ts` names them too.
 */
export const WORKSPACE_EVENT = "renderizr:workspace";
export const ERROR_EVENT = "renderizr:error";
export const FLUSH_EVENT = "renderizr:flush";
export const FLUSHED_EVENT = "renderizr:flushed";

/** How long a flush waits for the pages' saves (spec 5.2). */
export const FLUSH_TIMEOUT_MS = 1000;

const SETTLE_MS = 200;
const SETTLE_LOOKS = 5;

/**
 * Vite's watcher says it is ready once; should that come before the plugin
 * listens, the server starts anyway after this.
 */
const WATCH_READY_MS = 2000;

let flushes = 0;

/** Resolves `true` once every page answers, `false` after `timeout` ms (spec 5.2). */
export function flushPages(ws, { timeout = FLUSH_TIMEOUT_MS } = {}) {
    const waiting = new Set(ws.clients);
    if (waiting.size === 0) return Promise.resolve(true);
    const id = ++flushes;
    return new Promise((done) => {
        const finish = (answered) => {
            clearTimeout(timer);
            ws.off(FLUSHED_EVENT, onFlushed);
            done(answered);
        };
        const onFlushed = (data, client) => {
            if (data?.id !== id) return;
            waiting.delete(client);
            if (waiting.size === 0) finish(true);
        };
        const timer = setTimeout(() => finish(false), timeout);
        ws.on(FLUSHED_EVENT, onFlushed);
        ws.send(FLUSH_EVENT, { id });
    });
}

const RECENT_SAVES = 16;

const MAX_BODY_BYTES = 16 * 1024 * 1024;

/** Only a page this server served, holding the session `token`, may save (spec 4.5). */
export function refusal(request, { token, port }) {
    if (request.method !== "POST")
        return { status: 405, error: "Saves are POST requests." };
    const host = request.headers.host;
    // DNS rebinding reaches the server under a name of the attacker's.
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`)
        return { status: 403, error: `Host ${host} isn't edit mode's own.` };
    // A page from another site may post here; it can't send our Origin.
    if (request.headers.origin !== `http://${host}`)
        return {
            status: 403,
            error: "The save didn't come from edit mode's own page.",
        };
    if (!token || request.headers[TOKEN_HEADER] !== token)
        return {
            status: 403,
            error: "The save carries no session token. Open the URL the terminal printed.",
        };
    const type = request.headers["content-type"] ?? "";
    if (!/^application\/json\s*(;|$)/i.test(type))
        return { status: 415, error: "A save is application/json." };
    return null;
}

const readBody = (request) =>
    new Promise((done, fail) => {
        const chunks = [];
        let size = 0;
        request.on("data", (chunk) => {
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
                fail(new Error("The save is too large."));
                request.destroy();
                return;
            }
            chunks.push(chunk);
        });
        request.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
        request.on("error", fail);
    });

function parseSave(body) {
    let save;
    try {
        save = JSON.parse(body);
    } catch {
        return null;
    }
    if (
        typeof save !== "object" ||
        save === null ||
        typeof save.version !== "string" ||
        typeof save.views !== "object" ||
        save.views === null ||
        (save.source !== undefined && typeof save.source !== "string") ||
        (save.view !== null &&
            save.view !== undefined &&
            typeof save.view !== "string")
    )
        return null;
    return save;
}

const answer = (response, status, body) => {
    response.statusCode = status;
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(body));
};

/** What the page draws before any run of the DSL pipeline succeeds, with no `workspace.json`. */
const emptyWorkspace = (folder) => ({
    name: basename(folder),
    model: {},
    views: {},
    documentation: {},
});

/**
 * `watching()` resolves once Vite's watcher says it is ready; on macOS a change
 * made just after can still miss it, as the FSEvents streams start later.
 */
export function editMode({
    workspace,
    branding = null,
    token = null,
    agent,
    writer = new WorkspaceWriter(resolve(workspace), { agent }),
    pipeline = null,
}) {
    const file = resolve(workspace);

    let watched = null;

    /**
     * `blank` says no run has succeeded yet, so the page has no workspace to draw
     * (spec 5.3).
     */
    const pipelineError = () =>
        pipeline?.error
            ? { message: pipeline.error, blank: !pipeline.succeeded }
            : null;

    const loadOrEmpty = async () => {
        try {
            return await loadWorkspace(file);
        } catch (error) {
            if (pipeline && !pipeline.succeeded)
                return emptyWorkspace(pipeline.folder);
            throw error;
        }
    };

    let brandingSeen = branding?.properties ?? null;

    /** Branding applies at start only, so a reload that changes it asks for a restart. */
    const reportBranding = async (server, reloaded) => {
        if (!branding) return;
        if (!brandingChanges(brandingSeen, reloaded, branding.flags).length)
            return;
        brandingSeen = brandingProperties(reloaded);
        const { logger } = server.config;
        try {
            await checkBranding({
                flags: branding.flags,
                workspace: reloaded,
                source: file,
            });
        } catch (error) {
            logger.error(
                `${error.message} Edit mode keeps the branding it started with.`,
            );
            return;
        }
        const changed = brandingChanges(
            branding.properties,
            reloaded,
            branding.flags,
        );
        if (changed.length)
            logger.warn(
                `${changed.join(", ")} changed in ${file}; restart renderizr edit to apply ${changed.length === 1 ? "it" : "them"}.`,
            );
    };

    const dropModule = (server) => {
        const module = server.moduleGraph.getModuleById(
            RESOLVED_WORKSPACE_MODULE,
        );
        if (module) server.moduleGraph.invalidateModule(module);
    };

    /** The page that saved each recent version, so the event names it as `source` (spec 6.2). */
    const savers = new Map();

    /**
     * One at a time, in order: loading takes longer for some files, so two close
     * changes could otherwise reach the pages newest first (spec 6.1).
     */
    let publishing = Promise.resolve();
    const publish = (server) => {
        const run = publishing.then(() => publishNow(server));
        publishing = run.catch(() => {});
        return run;
    };

    const publishNow = async (server) => {
        const read = () => readFile(file, "utf8").catch(() => null);
        let text = await read();
        // Gone for a moment, as some editors save; its return publishes.
        if (text === null) return;
        let loaded;
        for (let look = 1; ; look++) {
            loaded = await loadWorkspace(file).then(
                (workspace) => ({ workspace }),
                (error) => ({ error }),
            );
            // A tool that writes the file in place can be caught halfway, and the
            // watcher may never report the rest.
            await new Promise((done) => setTimeout(done, SETTLE_MS));
            const again = await read();
            if (again === null || again === text || look === SETTLE_LOOKS)
                break;
            text = again;
        }
        const version = versionOf(text);
        if (loaded.workspace) {
            await reportBranding(server, loaded.workspace);
            server.ws.send(WORKSPACE_EVENT, {
                version,
                workspace: loaded.workspace,
                ...(savers.has(version) && { source: savers.get(version) }),
            });
        } else {
            const { message } = loaded.error;
            server.config.logger.error(`${file} won't load: ${message}`);
            server.ws.send(ERROR_EVENT, { version, error: message });
        }
    };

    const save = async (request, response, server) => {
        const { port } = server.httpServer.address();
        const refused = refusal(request, { token, port });
        if (refused) {
            request.resume();
            return answer(response, refused.status, { error: refused.error });
        }
        const edit = parseSave(await readBody(request));
        if (!edit)
            return answer(response, 400, {
                error: "The save isn't a JSON object with a version and views.",
            });
        try {
            const saved = await writer.save(edit);
            if (saved.written) {
                // The next load of the page must carry the version just
                // written, and the other open pages hear of it (spec 6.2).
                dropModule(server);
                if (edit.source) {
                    savers.set(saved.version, edit.source);
                    if (savers.size > RECENT_SAVES)
                        savers.delete(savers.keys().next().value);
                }
                await publish(server);
            }
            return answer(response, 200, { version: saved.version });
        } catch (error) {
            if (error instanceof StaleVersionError)
                return answer(response, 409, {
                    error: error.message,
                    version: error.version,
                });
            return answer(response, 500, {
                error: `The save couldn't be written: ${error.message}`,
            });
        }
    };

    return {
        name: "renderizr:edit-mode",
        watching: () => watched ?? Promise.resolve(),
        resolveId: (id) =>
            id === WORKSPACE_MODULE ? RESOLVED_WORKSPACE_MODULE : null,
        async load(id) {
            if (id !== RESOLVED_WORKSPACE_MODULE) return null;
            const text = await readFile(file, "utf8").catch((error) => {
                // A DSL whose first run failed has no workspace.json yet.
                if (pipeline && !pipeline.succeeded) return null;
                throw error;
            });
            return workspaceModuleSource(
                text === null
                    ? emptyWorkspace(pipeline.folder)
                    : await loadOrEmpty(),
                text === null ? null : versionOf(text),
                pipelineError(),
            );
        },
        configureServer(server) {
            // The file usually sits outside Vite's root, the package, so
            // Vite's watcher would never look at it on its own.
            server.watcher.add(file);
            watched = new Promise((done) => {
                const timer = setTimeout(done, WATCH_READY_MS);
                server.watcher.once("ready", () => {
                    clearTimeout(timer);
                    done();
                });
            });
            if (pipeline) {
                const { folder } = pipeline;
                server.watcher.add(folder);
                server.watcher.on("all", (_event, path) => {
                    if (triggersRun(resolve(path), { folder, json: file }))
                        pipeline.changed();
                });
                pipeline.connect({
                    flush: () => flushPages(server.ws),
                    // The writer's writes never reach `handleHotUpdate` as
                    // news, so each run tells the pages itself.
                    published: () => {
                        dropModule(server);
                        return publish(server);
                    },
                    failed: async (error) => {
                        dropModule(server);
                        const text = await readFile(file, "utf8").catch(
                            () => null,
                        );
                        server.ws.send(ERROR_EVENT, {
                            version: text === null ? null : versionOf(text),
                            error,
                        });
                    },
                });
            }
            server.middlewares.use(SAVE_PATH, (request, response) => {
                save(request, response, server).catch((error) =>
                    answer(response, 500, { error: error.message }),
                );
            });
        },
        async handleHotUpdate({ file: changed, server }) {
            // The DSL's folder belongs to the pipeline, never to Vite's own
            // reloads.
            if (
                pipeline &&
                triggersRun(resolve(changed), {
                    folder: pipeline.folder,
                    json: file,
                })
            )
                return [];
            if (resolve(changed) !== file) return;
            dropModule(server);
            // A save comes back here as a change on disk, and the save
            // endpoint has told the pages already (spec 4.4).
            const text = await readFile(file, "utf8").catch(() => null);
            if (text !== null && !writer.wrote(text)) await publish(server);
            return [];
        },
    };
}
