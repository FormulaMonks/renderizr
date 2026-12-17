/**
 * The DSL pipeline (spec 5, ADR 16): `merge` keeps the saved layout across
 * DSL changes, as Structurizr Local does; `export` runs while there is none.
 */

import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { runTools } from "./structurizr-tools.js";

/** Spec 5.2. */
export const DEBOUNCE_MS = 300;

/**
 * Skips `json`, which the pipeline itself writes, and dot names, which hold
 * the pipeline's and the writer's temporary files (spec 5.2).
 */
export function triggersRun(path, { folder, json }) {
    if (path === json) return false;
    const inside = relative(folder, path);
    if (!inside || inside.startsWith("..")) return false;
    return !inside
        .split(sep)
        .some((part) => part.startsWith(".") || part === "node_modules");
}

/** Log lines and stack frames say nothing to the author. */
const NOISE =
    /^\s+at |^\s*\.\.\. \d+ more|^\S+ \[[^\]]+\] (INFO|DEBUG) |^INFO |^Exporting workspace from /;

/** Spec 5.3. */
export function errorMessage(output, code) {
    const lines = output
        .split(/\r?\n/)
        .filter((line) => line.trim() && !NOISE.test(line))
        .map((line) =>
            line.replace(/^(?:[\w$]+\.)+[\w$]*(?:Exception|Error): /, ""),
        );
    return lines.length > 0
        ? lines.join("\n")
        : `Structurizr's tools exited with code ${code} and said nothing more.`;
}

const nothing = () => {};

export class DslPipeline {
    #dsl;
    #json;
    #command;
    #writer;
    #output;
    #debounce;
    #hooks = { flush: nothing, published: nothing, failed: nothing };
    #timer = null;
    #running = null;
    #again = false;
    #closed = false;

    succeeded = false;
    error = null;

    /** `command` is a prefix the shell reads as typed. */
    constructor({
        dsl,
        json,
        command,
        writer,
        output = process.stdout,
        debounce = DEBOUNCE_MS,
    }) {
        this.#dsl = dsl;
        this.#json = json;
        this.#command = command;
        this.#writer = writer;
        this.#output = output;
        this.#debounce = debounce;
    }

    get folder() {
        return dirname(this.#dsl);
    }

    /** Each run flushes the pages first, so `merge` takes their layout too. */
    connect({ flush, published, failed }) {
        this.#hooks = { flush, published, failed };
    }

    /** Runs go one at a time; a call during a run queues one more. */
    run() {
        if (this.#running) {
            this.#again = true;
            return this.#running;
        }
        this.#running = this.#loop().finally(() => {
            this.#running = null;
        });
        return this.#running;
    }

    changed() {
        if (this.#closed) return;
        clearTimeout(this.#timer);
        this.#timer = setTimeout(() => {
            this.#timer = null;
            this.run().catch((error) => this.#output.write(`${error.stack}\n`));
        }, this.#debounce);
    }

    async close() {
        this.#closed = true;
        clearTimeout(this.#timer);
        await this.#running?.catch(nothing);
    }

    async #loop() {
        let succeeded;
        do {
            this.#again = false;
            await this.#hooks.flush();
            succeeded = await this.#once();
        } while (this.#again && !this.#closed);
        return succeeded;
    }

    /** A dot folder beside the DSL, which a Docker container can reach. */
    async #once() {
        const folder = this.folder;
        const temporary = await mkdtemp(join(folder, ".renderizr-"));
        const output = relative(folder, temporary);
        const merging = existsSync(this.#json);
        const args = merging
            ? [
                  "merge",
                  "-workspace",
                  basename(this.#dsl),
                  "-layout",
                  relative(folder, this.#json),
                  "-output",
                  join(output, "workspace.json"),
              ]
            : [
                  "export",
                  "-workspace",
                  basename(this.#dsl),
                  "-format",
                  "json",
                  "-output",
                  output,
              ];
        try {
            const result = await runTools(this.#command, args, {
                cwd: folder,
                output: this.#output,
            });
            const [produced] = (await readdir(temporary)).filter((name) =>
                name.endsWith(".json"),
            );
            const text =
                result.code === 0 && produced
                    ? await readFile(join(temporary, produced), "utf8")
                    : null;
            if (text === null) {
                return this.#fail(errorMessage(result.output, result.code));
            }
            try {
                await this.#writer.replace(text);
            } catch (error) {
                return this.#fail(
                    `${basename(this.#json)} couldn't be written: ${error.message}`,
                );
            }
            this.succeeded = true;
            this.error = null;
            await this.#hooks.published();
            return true;
        } finally {
            await rm(temporary, { recursive: true, force: true });
        }
    }

    async #fail(error) {
        this.error = error;
        await this.#hooks.failed(error);
        return false;
    }
}
