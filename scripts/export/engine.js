/**
 * The page's export code for `renderizr export` (ADR 32), bundled by esbuild
 * because Node runs neither TypeScript nor extensionless imports.
 */

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { scratchDir } from "../scratch-dir.js";

const ENTRY = fileURLToPath(
    new URL("../../src/engine/react-flow/export-view.ts", import.meta.url),
);

const DEFINES = {
    __RENDERIZR_EDIT_MODE__: "false",
    __RENDERIZR_ENGINE_REPORT__: "false",
};

let loading = null;

export function loadExportEngine() {
    loading ??= bundle();
    return loading;
}

async function bundle() {
    const { build } = await import("esbuild");
    const result = await build({
        entryPoints: [ENTRY],
        bundle: true,
        platform: "node",
        format: "esm",
        target: "node22",
        write: false,
        logLevel: "silent",
        define: DEFINES,
    });
    const file = join(scratchDir("renderizr-export-"), "export-view.mjs");
    await writeFile(file, result.outputFiles[0].contents);
    return import(pathToFileURL(file).href);
}
