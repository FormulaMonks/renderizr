#!/usr/bin/env node
/**
 * Fails any comment longer than two lines of prose, so long comments stop
 * creeping in.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { extname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "vite";

export const MAX_LINES = 2;

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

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

function main(args) {
    const named = args.map((arg) =>
        isAbsolute(arg) ? relative(ROOT, arg) : arg,
    );
    const files = named.length ? named.filter(isChecked) : trackedFiles();
    const errors = [];

    for (const path of files) {
        const found = violations(readFileSync(join(ROOT, path), "utf8"), path);
        for (const { line, lines } of found) {
            errors.push(
                `${path}:${line}: comment runs ${lines} lines; the limit is ${MAX_LINES}`,
            );
        }
    }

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
