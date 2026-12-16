#!/usr/bin/env node
/**
 * Fails any comment longer than two lines of prose, so long comments stop
 * creeping in. Pre-existing ones sit in a baseline that may only shrink.
 */

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { extname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "vite";

export const MAX_LINES = 2;

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const BASELINE = fileURLToPath(
    new URL("comments-baseline.txt", import.meta.url),
);

const LANG = {
    ".js": "js",
    ".cjs": "js",
    ".mjs": "js",
    ".jsx": "jsx",
    ".ts": "ts",
    ".mts": "ts",
    ".tsx": "tsx",
};
const SCRIPT = new Set(Object.keys(LANG));
const HASH = new Set([".yml", ".yaml", ".sh"]);
const CHECKED = new Set([...SCRIPT, ".css", ...HASH]);
const SKIPPED = [
    /(^|\/)__fixtures__\//,
    /^scripts\/mermaid\/parser\.js$/,
    /^pnpm-lock\.yaml$/,
];

const DIRECTIVE =
    /^(biome-ignore|@ts-expect-error|@ts-ignore|@vite-ignore|#__PURE__|@__PURE__)/;
const LICENSE =
    /Licensed under|SPDX-License-Identifier|@license|Permission is hereby granted/;
const TYPE_TAG = /^@\w+\s*\{/;

/** The lines of a comment's text that count against the limit. */
export function proseLines(text) {
    const lines = text
        .split("\n")
        .map((line) =>
            line
                .trim()
                .replace(/\*+\/$/, "")
                .replace(/^(\/\/+|\/\*+|\*+|#+)/, "")
                .trim(),
        )
        .filter(Boolean);
    if (lines.length && DIRECTIVE.test(lines[0])) return 0;
    if (LICENSE.test(text)) return 0;
    return lines.filter((line) => !TYPE_TAG.test(line)).length;
}

const lineOf = (source, offset) => source.slice(0, offset).split("\n").length;

/** Each comment as `{ line, text }`, with runs of line comments merged. */
export function commentsOf(source, path) {
    const ext = extname(path);
    if (HASH.has(ext)) return hashComments(source);
    const raw =
        ext === ".css" ? cssComments(source) : scriptComments(source, path);
    const merged = [];
    for (const comment of raw) {
        const last = merged.at(-1);
        const between = last ? source.slice(last.end, comment.start) : "";
        if (
            last?.kind === "Line" &&
            comment.kind === "Line" &&
            /^[ \t]*\r?\n[ \t]*$/.test(between)
        ) {
            last.end = comment.end;
            last.text += `\n${source.slice(comment.start, comment.end)}`;
        } else {
            merged.push({
                ...comment,
                text: source.slice(comment.start, comment.end),
            });
        }
    }
    return merged.map(({ start, text }) => ({
        line: lineOf(source, start),
        text,
    }));
}

function scriptComments(source, path) {
    const lang = LANG[extname(path)];
    const { comments } = parseSync(path, source, { lang });
    return comments.map(({ type, start, end }) => ({ kind: type, start, end }));
}

function cssComments(source) {
    const found = [];
    const pattern = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\//g;
    for (const match of source.matchAll(pattern)) {
        if (match[0].startsWith("/*")) {
            found.push({
                kind: "Block",
                start: match.index,
                end: match.index + match[0].length,
            });
        }
    }
    return found;
}

function hashComments(source) {
    const found = [];
    let run = null;
    for (const [index, line] of source.split("\n").entries()) {
        const isComment =
            /^\s*#/.test(line) && !(index === 0 && line.startsWith("#!"));
        if (!isComment) {
            run = null;
        } else if (run) {
            run.text += `\n${line}`;
        } else {
            run = { line: index + 1, text: line };
            found.push(run);
        }
    }
    return found;
}

/** Every comment in `source` past the limit, as `{ line, lines }`. */
export function violations(source, path) {
    return commentsOf(source, path)
        .map(({ line, text }) => ({ line, lines: proseLines(text) }))
        .filter(({ lines }) => lines > MAX_LINES);
}

export const isChecked = (path) =>
    CHECKED.has(extname(path)) && !SKIPPED.some((skip) => skip.test(path));

const trackedFiles = () =>
    execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
        .split("\n")
        .filter(isChecked);

export function readBaseline(text) {
    const baseline = new Map();
    for (const line of text.split("\n")) {
        const [path, count] = line.trim().split(/\s+/);
        if (path) baseline.set(path, Number(count));
    }
    return baseline;
}

const writeBaseline = (baseline) =>
    writeFileSync(
        BASELINE,
        [...baseline]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([path, count]) => `${path} ${count}\n`)
            .join(""),
    );

function main(args) {
    const update = args.includes("--update");
    const named = args
        .filter((arg) => !arg.startsWith("--"))
        .map((arg) => (isAbsolute(arg) ? relative(ROOT, arg) : arg));
    const files = named.length ? named.filter(isChecked) : trackedFiles();
    const baseline = readBaseline(readFileSync(BASELINE, "utf8"));
    const errors = [];

    for (const path of files) {
        const found = violations(readFileSync(join(ROOT, path), "utf8"), path);
        const allowed = baseline.get(path) ?? 0;
        if (found.length > allowed) {
            for (const { line, lines } of found) {
                errors.push(
                    `${path}:${line}: comment runs ${lines} lines; the limit is ${MAX_LINES}`,
                );
            }
            if (allowed)
                errors.push(
                    `${path}: the baseline allows ${allowed} long comments, found ${found.length}`,
                );
        } else if (found.length < allowed) {
            if (update) {
                if (found.length) baseline.set(path, found.length);
                else baseline.delete(path);
            } else {
                errors.push(
                    `${path}: ${found.length} long comments left, run \`pnpm lint:comments --update\``,
                );
            }
        }
    }

    if (update && !named.length) {
        for (const path of baseline.keys())
            if (!files.includes(path)) baseline.delete(path);
    }
    if (update) writeBaseline(baseline);

    if (errors.length) {
        console.error(errors.join("\n"));
        console.error(
            "\nSay why in two lines at most; see CODING_STANDARDS.md, Comments.",
        );
        process.exitCode = 1;
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url))
    main(process.argv.slice(2));
