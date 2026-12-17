/**
 * Points the hosted themes `workspace.json` names at the release that
 * `workspace.dsl`'s `VERSION` sets, so release.yml needs no Structurizr tools.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const VERSION_CONST = /^\s*!const\s+VERSION\s+"(\d+\.\d+\.\d+)"\s*$/m;

/** The release tag in a hosted theme's URL (ADR 33). */
const HOSTED_THEME_TAG =
    /(https:\/\/cdn\.jsdelivr\.net\/gh\/FormulaMonks\/renderizr@v)\d+\.\d+\.\d+(\/themes\/)/g;

export function dslVersion(dsl) {
    const version = VERSION_CONST.exec(dsl)?.[1];
    if (!version) {
        throw new Error('the DSL has no `!const VERSION "x.y.z"` line');
    }
    return version;
}

/** The `themes` line of the views' configuration, as Structurizr writes it. */
const THEMES_LINE = /^\s*"themes" : \[.*$/gm;

/**
 * Only the `themes` line changes, so a documentation example of a theme URL
 * keeps its own release.
 */
export const syncThemeVersion = (json, version) =>
    json.replace(THEMES_LINE, (line) =>
        line.replace(HOSTED_THEME_TAG, `$1${version}$2`),
    );

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const folder = dirname(dirname(fileURLToPath(import.meta.url)));
    const path = join(folder, "workspace.json");
    const json = readFileSync(path, "utf8");
    const version = dslVersion(
        readFileSync(join(folder, "workspace.dsl"), "utf8"),
    );
    const synced = syncThemeVersion(json, version);
    if (synced !== json) writeFileSync(path, synced);
    process.stdout.write(`The hosted themes name v${version}.\n`);
}
