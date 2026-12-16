/**
 * Writes `workspace.json` again from the `workspace.dsl` beside it with one run
 * of edit mode's DSL pipeline (ADR 16), so `git diff` shows whether they match.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { version } from "../../scripts/config.js";
import { DslPipeline } from "../../scripts/dsl-pipeline.js";
import { toolsCommand } from "../../scripts/structurizr-tools.js";
import { WorkspaceWriter } from "../../scripts/workspace-writer.js";

/**
 * Rejects with the tools' error when the DSL doesn't parse, and leaves
 * `workspace.json` as it was.
 */
export async function mergeWorkspace(
    folder,
    command,
    { output = process.stdout } = {},
) {
    const json = join(folder, "workspace.json");
    const pipeline = new DslPipeline({
        dsl: join(folder, "workspace.dsl"),
        json,
        command,
        // Edit mode names itself the same way, as Structurizr Local does
        // (spec 7.1).
        writer: new WorkspaceWriter(json, {
            agent: `renderizr/${version ?? "unknown"}`,
        }),
        output,
    });
    try {
        if (!(await pipeline.run())) throw new Error(pipeline.error);
    } finally {
        await pipeline.close();
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    // Structurizr reads an ADR's `Date:` in the JVM's time zone, so run the
    // tools in UTC, as CI does, to write the same file on every machine.
    process.env.TZ = "UTC";
    await mergeWorkspace(
        dirname(dirname(fileURLToPath(import.meta.url))),
        toolsCommand(),
    );
}
