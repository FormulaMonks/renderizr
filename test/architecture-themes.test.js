/**
 * `architecture/scripts/themes.js`: it points the hosted themes that
 * `workspace.json` names at the release `workspace.dsl`'s `VERSION` sets,
 * so the release pull request keeps the two in step without Structurizr's
 * tools.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
    dslVersion,
    syncThemeVersion,
} from "../architecture/scripts/themes.js";

const read = (path) =>
    readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** A hosted theme's URL at `version`. */
const hosted = (version, name) =>
    `https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v${version}/themes/${name}.json`;

const DSL = `workspace {
    views {
        # x-release-please-start-version
        !const VERSION "3.6.0"
        # x-release-please-end
        themes "${hosted("${VERSION}", "status")}"
    }
}`;

test("dslVersion reads the VERSION constant", () => {
    assert.equal(dslVersion(DSL), "3.6.0", "the constant was misread");
});

test("dslVersion fails on a DSL with no VERSION constant", () => {
    assert.throws(
        () => dslVersion("workspace {\n}"),
        /no `!const VERSION "x\.y\.z"`/,
        "a DSL with no constant went through",
    );
});

test("syncThemeVersion moves the themes line's hosted themes to the version and nothing else", () => {
    const json = `{
      "content" : "themes \\"${hosted("3.5.0", "status")}\\"",
      "themes" : [ "${hosted("3.5.0", "default")}", "${hosted("3.5.0", "status")}", "https://example.test/v3.5.0/themes/other.json" ],
      "agent" : "renderizr/3.5.0"
}`;
    assert.equal(
        syncThemeVersion(json, "3.6.0"),
        `{
      "content" : "themes \\"${hosted("3.5.0", "status")}\\"",
      "themes" : [ "${hosted("3.6.0", "default")}", "${hosted("3.6.0", "status")}", "https://example.test/v3.5.0/themes/other.json" ],
      "agent" : "renderizr/3.5.0"
}`,
        "the rewrite reached past the hosted themes, or missed one",
    );
});

test("the architecture workspace's JSON names the version its DSL sets", () => {
    const json = read("architecture/workspace.json");
    assert.equal(
        syncThemeVersion(json, dslVersion(read("architecture/workspace.dsl"))),
        json,
        "run pnpm architecture:themes",
    );
});
