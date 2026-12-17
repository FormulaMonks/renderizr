/**
 * `renderizr edit` (spec 4, ADR 15): which workspace a path opens, what the
 * terminal says about it, and the local Vite server for edit mode.
 */

import { randomBytes } from "node:crypto";
import { statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { createServer } from "vite";
import { loadWorkspace } from "./assets.js";
import {
    brandingProperties,
    loadBranding,
    NO_BRANDING_FLAGS,
} from "./branding.js";
import { createConfig, version } from "./config.js";
import { DslPipeline } from "./dsl-pipeline.js";
import { editMode } from "./edit-plugin.js";
import { brandingOf, UNNAMED_WORKSPACE } from "./plugins.js";
import {
    checkTools as runVersion,
    TOOLS_DOCS,
    toolsCommand,
    toolsMessage,
} from "./structurizr-tools.js";
import { WorkspaceWriter } from "./workspace-writer.js";

/**
 * No popular dev server or database takes it by default, Vite's 5173 included,
 * so edit mode sits beside them (spec 4.5).
 */
export const DEFAULT_PORT = 7341;

/** The only names edit mode looks for in a folder (spec 4.2). */
const DSL_NAME = "workspace.dsl";
const JSON_NAME = "workspace.json";

const isFile = (path) => statSync(path, { throwIfNoEntry: false })?.isFile();

/**
 * A DSL whose tools don't answer and no `workspace.json` to fall back to (spec
 * 5.1); its message stands on its own, with no usage after it.
 */
export class ToolsError extends Error {
    constructor(dsl, command) {
        super(toolsMessage(dsl, command));
        this.name = "ToolsError";
    }
}

function dslSession(dsl, { env, checkTools }) {
    const folder = dirname(dsl);
    const json = join(folder, JSON_NAME);
    const command = toolsCommand(env);
    if (checkTools(command, { cwd: folder }).ok)
        return { kind: "dsl", dsl, json, command };
    if (!isFile(json)) throw new ToolsError(dsl, command);
    return { kind: "json", json, dsl, fallback: true, command };
}

/**
 * In a folder, edit mode looks for the exact names `workspace.dsl` and
 * `workspace.json`, never in subfolders (spec 4.2).
 */
export function resolveSession(
    path = ".",
    { cwd = process.cwd(), env = process.env, checkTools = runVersion } = {},
) {
    const target = resolve(cwd, path);
    const stat = statSync(target, { throwIfNoEntry: false });
    if (!stat) throw new Error(`${path} doesn't exist.`);

    if (stat.isDirectory()) {
        const json = join(target, JSON_NAME);
        const dsl = join(target, DSL_NAME);
        if (isFile(dsl)) return dslSession(dsl, { env, checkTools });
        if (isFile(json)) return { kind: "json", json, dsl: null };
        throw new Error(
            `${target} holds neither ${DSL_NAME} nor ${JSON_NAME}.`,
        );
    }

    if (target.endsWith(".dsl")) return dslSession(target, { env, checkTools });

    const dsl = join(dirname(target), DSL_NAME);
    return { kind: "json", json: target, dsl: isFile(dsl) ? dsl : null };
}

const modified = (path) => statSync(path, { throwIfNoEntry: false })?.mtimeMs;

/** What the terminal says before the server starts (spec 4.2). */
export function sessionNotices(session) {
    const { kind, json, dsl } = session;
    if (kind !== "json" || !dsl) return [];
    if (session.fallback) {
        const notices = [
            `Structurizr's tools didn't answer "${session.command} version", so edit mode opened ${json}. Changes to ${basename(dsl)} won't show until the tools are set up: set STRUCTURIZR_CLI to the command that runs them, such as "java -jar ~/bin/structurizr.war", or put structurizr-cli on your PATH, with Java 21 to 25. See ${TOOLS_DOCS}`,
        ];
        if (modified(dsl) > modified(json))
            notices.push(
                `${basename(dsl)} changed after ${basename(json)}; the model shown may be out of date.`,
            );
        return notices;
    }
    return [
        `${basename(dsl)} sits beside ${basename(json)}, and edit mode opened ${json}. To open the DSL instead, run "renderizr edit ${dsl}". The layout you save now carries over to the DSL through Structurizr's merge.`,
    ];
}

/**
 * In a DSL session the pipeline runs before the server starts, so the browser
 * opens on what the tools made of the DSL (spec 5.2), even after an error (spec 5.3).
 */
export async function startEditServer({
    session,
    branding = NO_BRANDING_FLAGS,
    port = DEFAULT_PORT,
    open = false,
    logLevel = "info",
    output = process.stdout,
    debounce,
}) {
    // Structurizr Local names itself the same way (spec 7.1).
    const agent = `renderizr/${version ?? "unknown"}`;
    const writer = new WorkspaceWriter(session.json, { agent });

    let pipeline = null;
    let workspace = null;
    if (session.kind === "dsl") {
        pipeline = new DslPipeline({
            dsl: session.dsl,
            json: session.json,
            command: session.command,
            writer,
            output,
            debounce,
        });
        await pipeline.run();
        // The page shows the error until a run succeeds.
        workspace = await loadWorkspace(session.json).catch(() => null);
    } else {
        // Read once up front, so a workspace that won't load stops edit
        // mode before a server starts.
        workspace = await loadWorkspace(session.json);
    }
    // The branding plugin and the `define` constants bake branding into the
    // page when Vite starts, so edit mode applies it at start only.
    const loadedBranding = await loadBranding({
        flags: branding,
        workspace,
        source: session.json,
    }).catch(async (error) => {
        await pipeline?.close();
        throw error;
    });
    process.env.VITE_WORKSPACE_NAME = workspace?.name ?? UNNAMED_WORKSPACE;

    const token = randomBytes(24).toString("base64url");
    const entry = `/?token=${token}`;

    const plugin = editMode({
        workspace: session.json,
        branding: {
            flags: branding,
            properties: brandingProperties(workspace),
        },
        token,
        agent,
        writer,
        pipeline,
    });
    const server = await createServer({
        ...createConfig({
            branding: brandingOf(loadedBranding),
            mode: "edit",
            editMode: plugin,
        }),
        logLevel,
        // The terminal keeps the hints printed before the server started.
        clearScreen: false,
        server: {
            // Nothing but this machine reaches edit mode, and no flag
            // changes that (spec 4.5).
            host: "127.0.0.1",
            port,
            strictPort: false,
            open: open ? entry : false,
        },
    });
    await server.listen();
    // A change made before the watcher is ready never reaches the page, and on
    // macOS the watcher can start a moment later still (see `editMode`).
    await plugin.watching();

    const { port: listening } = server.httpServer.address();
    return {
        server,
        token,
        pipeline,
        notices: loadedBranding.notices,
        url: `http://127.0.0.1:${listening}${entry}`,
        close: async () => {
            await pipeline?.close();
            await server.close();
        },
    };
}
