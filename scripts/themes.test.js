import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import fc from "fast-check";
import { loadWorkspace } from "./assets.js";
import { REPO_ROOT, withFetch, withTempDir } from "./__fixtures__/helpers.js";
import { packagedTheme, THEMES } from "./themes.js";

const THEMES_DIR = join(REPO_ROOT, "themes");

/** The package's copy of the hosted theme `name`. */
const packaged = (name) =>
    JSON.parse(readFileSync(join(THEMES_DIR, `${name}.json`), "utf8"));

/** The URL of `themes/<file>` at `ref` on jsDelivr. */
const hosted = (ref, file) =>
    `https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@${ref}/themes/${file}`;

/** Theme URLs the build downloads, each with why it is no hosted theme. */
const DOWNLOADED = [
    [hosted("v3.5.0", "unknown.json"), "a theme Renderizr does not ship"],
    [hosted("v3.5.0", "../package.json"), "a path out of the themes"],
    [hosted("v3.5.0", "status.json?x=1"), "a query"],
    [hosted("main", "status.json"), "a branch, which moves"],
    [hosted("v3", "status.json"), "a version range, which moves"],
    [
        "https://cdn.jsdelivr.net/gh/someone/renderizr@v3.5.0/themes/status.json",
        "another owner",
    ],
    [
        "https://cdn.jsdelivr.net/npm/renderizr@3/themes/status.json",
        "the npm CDN",
    ],
    [
        "https://formulamonks.github.io/scaffoldizr/assets/scaffoldizr-status.json",
        "Scaffoldizr's copy",
    ],
    [
        "http://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/status.json",
        "plain HTTP",
    ],
    ["themes/status.json", "a path beside the workspace"],
];

test("renderizr ships the default, shapes and status themes", () => {
    assert.deepEqual(THEMES, ["default", "shapes", "status"]);
    for (const name of THEMES) {
        const theme = packaged(name);
        assert.equal(typeof theme.name, "string", `${name} has no name`);
        assert.ok(
            Array.isArray(theme.elements),
            `${name} has no element styles`,
        );
        for (const style of theme.elements) {
            assert.equal(
                typeof style.tag,
                "string",
                `${name} has a style with no tag`,
            );
        }
    }
});

test("the package carries the themes", () => {
    const { files } = JSON.parse(
        readFileSync(join(REPO_ROOT, "package.json"), "utf8"),
    );
    assert.ok(
        files.includes("themes"),
        "package.json's files leave themes/ out of the package",
    );
});

test("a hosted theme at any release tag finds the copy in the package", () => {
    for (const ref of ["v3.5.0", "v9.0.0", "v10.12.3"]) {
        assert.equal(
            packagedTheme(hosted(ref, "status.json")),
            pathToFileURL(join(THEMES_DIR, "status.json")).href,
            `${ref} reads the network`,
        );
    }
    assert.ok(
        packagedTheme(
            "https://cdn.jsdelivr.net/gh/formulamonks/RENDERIZR@v3.5.0/themes/shapes.json",
        ),
        "the case of the owner or repository matters, and GitHub ignores it",
    );
});

test("every theme that is no hosted theme is left to the network", () => {
    for (const [url, why] of DOWNLOADED) {
        assert.equal(packagedTheme(url), undefined, `${why} reads the package`);
    }
});

test("a URL off jsDelivr's renderizr path never reads the package", () => {
    fc.assert(
        fc.property(fc.webUrl(), (url) =>
            /^https:\/\/cdn\.jsdelivr\.net\/gh\/formulamonks\/renderizr@/i.test(
                url,
            )
                ? true
                : packagedTheme(url) === undefined,
        ),
    );
});

/** A workspace that names `themes` and nothing else. */
const themedWorkspace = (themes) => ({
    name: "Themed",
    model: {},
    views: { configuration: { themes } },
});

test("a hosted theme loads from the package with no request", async () => {
    await withTempDir(async (dir) => {
        const path = join(dir, "workspace.json");
        await writeFile(
            path,
            JSON.stringify(
                themedWorkspace([
                    hosted("v3.5.0", "shapes.json"),
                    hosted("v3.5.0", "status.json"),
                ]),
            ),
        );
        await withFetch({}, async (calls) => {
            const workspace = await loadWorkspace(path);
            assert.deepEqual(calls, [], "the build reached the network");
            const { configuration } = workspace.views;
            assert.deepEqual(
                configuration.themes,
                [],
                "the page would still wait on the themes at startup",
            );
            assert.deepEqual(
                configuration.styles.elements,
                [
                    ...packaged("status").elements,
                    ...packaged("shapes").elements,
                ],
                "the styles differ from the packaged themes, merged in order",
            );
        });
    });
});

test("a remote workspace reads a hosted theme from the package too", async () => {
    await withFetch(
        {
            "https://example.test/workspace.json": {
                body: themedWorkspace([hosted("v3.5.0", "default.json")]),
            },
        },
        async (calls) => {
            const workspace = await loadWorkspace(
                "https://example.test/workspace.json",
            );
            assert.deepEqual(
                calls.map((call) => call.url),
                ["https://example.test/workspace.json"],
                "the build downloaded the hosted theme",
            );
            assert.deepEqual(
                workspace.views.configuration.styles.elements,
                packaged("default").elements,
                "the styles differ from the packaged default theme",
            );
        },
    );
});

test("a theme at a branch of the repository downloads as usual", async () => {
    const url = hosted("main", "status.json");
    await withTempDir(async (dir) => {
        const path = join(dir, "workspace.json");
        await writeFile(path, JSON.stringify(themedWorkspace([url])));
        await withFetch(
            { [url]: { body: { elements: [{ tag: "Downloaded" }] } } },
            async (calls) => {
                const workspace = await loadWorkspace(path);
                assert.deepEqual(
                    calls.map((call) => call.url),
                    [url],
                    "the build skipped the download",
                );
                assert.deepEqual(
                    workspace.views.configuration.styles.elements,
                    [{ tag: "Downloaded" }],
                    "the styles differ from the downloaded theme",
                );
            },
        );
    });
});

test("the fixture and the architecture workspace name only hosted themes", async () => {
    for (const file of [
        "test/__fixtures__/renderizr-themes.json",
        "architecture/workspace.json",
    ]) {
        const workspace = JSON.parse(
            await readFile(join(REPO_ROOT, file), "utf8"),
        );
        const { themes } = workspace.views.configuration;
        assert.ok(themes.length > 0, `${file} names no theme`);
        for (const url of themes) {
            assert.ok(packagedTheme(url), `${file} names ${url}`);
        }
    }
});
