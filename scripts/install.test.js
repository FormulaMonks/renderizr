/**
 * Keeps `npx github:FormulaMonks/renderizr` fast on a cold cache: npm clones a
 * git dependency's submodules and prepares it with its dev dependencies.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { REPO_ROOT } from "./__fixtures__/helpers.js";

/** The scripts that make npm (pacote) prepare a git dependency. */
const PREPARE_TRIGGERS = [
    "build",
    "install",
    "postinstall",
    "preinstall",
    "prepack",
    "prepare",
];

const manifest = JSON.parse(
    readFileSync(resolve(REPO_ROOT, "package.json"), "utf8"),
);

test("package.json has no script that makes npm prepare the git dependency", () => {
    const triggers = PREPARE_TRIGGERS.filter(
        (name) => name in (manifest.scripts ?? {}),
    );

    assert.deepEqual(triggers, [], "npx would install the dev dependencies");
});

test("package.json declares no workspaces, which also make npm prepare it", () => {
    assert.equal(
        manifest.workspaces,
        undefined,
        "npx would install the dev dependencies",
    );
});

test("the repository has no submodule for a recursive clone to download", () => {
    const gitlinks = execFileSync("git", ["ls-files", "--stage"], {
        cwd: REPO_ROOT,
        encoding: "utf8",
    })
        .split("\n")
        .filter((line) => line.startsWith("160000 "));

    assert.deepEqual(gitlinks, [], "npx would clone every submodule");
    assert.ok(
        !existsSync(resolve(REPO_ROOT, ".gitmodules")),
        ".gitmodules is back",
    );
});
