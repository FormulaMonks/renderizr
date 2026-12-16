/**
 * Structurizr's tools (spec 5.1, ADR 16): the `STRUCTURIZR_CLI` prefix runs through
 * the shell, so it may be any command the author types, such as a `docker run`.
 */

import { spawn, spawnSync } from "node:child_process";
import { styles, takesColor } from "./terminal.js";

export const TOOLS_DOCS =
    "https://formulamonks.github.io/renderizr/#/?page=docs&section=04-reference&subsection=structurizrs-tools-for-a-dsl-session";

export const toolsCommand = (env = process.env) =>
    env.STRUCTURIZR_CLI?.trim() || "structurizr-cli";

const quote = (arg) =>
    process.platform === "win32"
        ? `"${arg.replace(/"/g, '""')}"`
        : `'${arg.replace(/'/g, "'\\''")}'`;

export const shellCommand = (command, args) =>
    [command, ...args.map(quote)].join(" ");

/** Every distribution of the tools has the `version` subcommand. */
export function checkTools(command, { cwd = process.cwd() } = {}) {
    const result = spawnSync(shellCommand(command, ["version"]), {
        cwd,
        shell: true,
        encoding: "utf8",
        timeout: 120_000,
    });
    return {
        ok: result.status === 0,
        output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
    };
}

/** Edit mode's message when the tools don't answer (spec 5.1). */
export const toolsMessage = (dsl, command) =>
    `Edit mode opens ${dsl} with Structurizr's tools, and "${command} version" didn't run. Set STRUCTURIZR_CLI to the command that runs them, such as "java -jar ~/bin/structurizr.war", or put structurizr-cli on your PATH. They need Java 21 to 25: Groovy !script blocks fail on Java 26. See ${TOOLS_DOCS}`;

/** The build's message when the tools don't answer (ADR 26). */
export const exportToolsMessage = (dsl, command) =>
    `Renderizr reads ${dsl} with Structurizr's tools, and "${command} version" didn't run. Set STRUCTURIZR_CLI to the command that runs them, such as "java -jar ~/bin/structurizr.war", or put structurizr-cli on your PATH. They need Java 21 to 25. A workspace.json needs no tools. See ${TOOLS_DOCS}`;

export function runTools(command, args, { cwd, output = process.stdout }) {
    return new Promise((done) => {
        const child = spawn(shellCommand(command, args), {
            cwd,
            shell: true,
            stdio: ["ignore", "pipe", "pipe"],
        });
        const chunks = [];
        // On a terminal the tools' own words stay in the background of
        // edit mode's; anywhere else they go out byte for byte.
        const { dim } = styles(output);
        const color = takesColor(output);
        const take = (chunk) => {
            chunks.push(chunk);
            output.write(color ? dim(chunk.toString()) : chunk);
        };
        child.stdout.on("data", take);
        child.stderr.on("data", take);
        child.on("error", (error) => {
            take(Buffer.from(`${error.message}\n`));
        });
        child.on("close", (code) =>
            done({ code: code ?? 1, output: Buffer.concat(chunks).toString() }),
        );
    });
}
