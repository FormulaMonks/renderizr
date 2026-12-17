/**
 * The files a `workspace.dsl` reads, so the dev server re-exports only the
 * DSL a change touches (spec 264). Structurizr does the parsing (ADR 16).
 */

import { readdir, readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

/**
 * @typedef {object} DslScan
 * @property {string[]} files Itself first; a folder covers everything under it.
 * @property {boolean} unresolvable Any change may touch it.
 *
 * @typedef {object} DslReference
 * @property {"extends" | "include" | "docs" | "adrs" | "script"} directive
 * @property {string} path
 */

const SCRIPT_LANGUAGES = /^(groovy|kotlin|ruby|javascript)$/i;

/** A script that reads files of its own hides them from the scan. */
const READS_FILES =
    /\b(?:File|Files|Paths?|FileReader)\s*[.(]|\bjava\.(?:io|nio)\b|\brequire\s*\(\s*["']fs["']/;

const TOKEN = String.raw`("[^"]*"|\S+)`;

const DIRECTIVES = [
    [
        "extends",
        new RegExp(String.raw`^\s*workspace\s+extends\s+${TOKEN}`, "i"),
    ],
    ["include", new RegExp(String.raw`^\s*!include\s+${TOKEN}`, "i")],
    ["docs", new RegExp(String.raw`^\s*!docs\s+${TOKEN}`, "i")],
    ["adrs", new RegExp(String.raw`^\s*!adrs\s+${TOKEN}`, "i")],
    ["script", new RegExp(String.raw`^\s*!script\s+${TOKEN}`, "i")],
];

const withoutComments = (text) =>
    text
        .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
        .split(/\r?\n/)
        .map((line) => (/^\s*(\/\/|#)/.test(line) ? "" : line));

/** The rest of the text when the block never closes. */
function blockAt(lines, at) {
    const rest = lines.slice(at).join("\n");
    const open = rest.indexOf("{");
    if (open === -1) return "";
    let depth = 0;
    for (let index = open; index < rest.length; index++) {
        if (rest[index] === "{") depth++;
        else if (rest[index] === "}" && --depth === 0)
            return rest.slice(open + 1, index);
    }
    return rest.slice(open + 1);
}

const isUrl = (path) => /^[a-z][a-z0-9+.-]*:\/\//i.test(path);

/**
 * Pure: it reads nothing.
 *
 * @returns {{ references: DslReference[], unresolvable: boolean }}
 */
export function dslReferences(text) {
    const lines = withoutComments(String(text));
    const references = [];
    let unresolvable = false;
    for (const [at, line] of lines.entries()) {
        for (const [directive, pattern] of DIRECTIVES) {
            const match = pattern.exec(line);
            if (!match) continue;
            const path = match[1].replace(/^"|"$/g, "");
            if (directive === "script" && SCRIPT_LANGUAGES.test(path)) {
                if (READS_FILES.test(blockAt(lines, at))) unresolvable = true;
            } else if (path.includes("${")) {
                unresolvable = true;
            } else if (!isUrl(path)) {
                references.push({ directive, path });
            }
            break;
        }
    }
    return { references, unresolvable };
}

/* ------------------------------------------------------------------- scan */

const readText = (path) => readFile(path, "utf8").catch(() => null);

/** Skips dotfiles; `null` when `path` isn't a folder. */
async function filesUnder(path) {
    const entries = await readdir(path, { withFileTypes: true }).catch(
        () => null,
    );
    if (!entries) return null;
    const files = [];
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        if (entry.name.startsWith(".")) continue;
        const inside = join(path, entry.name);
        if (entry.isDirectory())
            files.push(...((await filesUnder(inside)) ?? []));
        else files.push(inside);
    }
    return files;
}

/**
 * @returns {Promise<DslScan>}
 */
export async function scanDsl(file) {
    const files = new Set();
    let unresolvable = false;
    const scanned = new Set();

    const scan = async (path) => {
        if (scanned.has(path)) return;
        scanned.add(path);
        files.add(path);
        const text = await readText(path);
        if (text === null) return;
        const found = dslReferences(text);
        unresolvable ||= found.unresolvable;
        for (const { directive, path: named } of found.references) {
            const target = resolve(dirname(path), named);
            files.add(target);
            if (directive === "docs" || directive === "adrs") continue;
            if (directive === "script") {
                if (READS_FILES.test((await readText(target)) ?? ""))
                    unresolvable = true;
                continue;
            }
            const inside = await filesUnder(target);
            for (const member of inside ?? [target]) await scan(member);
        }
    };

    await scan(resolve(file));
    return { files: [...files], unresolvable };
}

export const under = (path, folder) => {
    const inside = relative(folder, path);
    return (
        inside !== ".." && !inside.startsWith(`..${sep}`) && !isAbsolute(inside)
    );
};

export const holds = (scan, path) =>
    scan.files.some((dependency) => under(path, dependency));

/**
 * A DSL not scanned yet (`null`) or unresolvable always re-exports.
 *
 * @param {string[]} changed
 * @param {Map<string, DslScan | null>} scans
 * @returns {string[]}
 */
export const staleExports = (changed, scans) =>
    [...scans]
        .filter(
            ([, scan]) =>
                !scan ||
                scan.unresolvable ||
                changed.some((path) => holds(scan, path)),
        )
        .map(([dsl]) => dsl);
