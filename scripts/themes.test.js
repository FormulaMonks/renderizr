/** Tests for the hosted themes and the package's copies of them. */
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

const packaged = (name) =>
    JSON.parse(readFileSync(join(THEMES_DIR, `${name}.json`), "utf8"));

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

/** The color themes, each a recoloring of the default theme's C4 tags. */
const COLOR_THEMES = [
    "red",
    "yellow",
    "green",
    "purple",
    "orange",
    "magenta",
    "gray",
];

const COLOR_TAGS = [
    "Boundary:Container",
    "Boundary:SoftwareSystem",
    "Component",
    "Container",
    "Person",
    "Software System",
];

function luminance(hex) {
    const [r, g, b] = [1, 3, 5].map((at) => {
        const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
        return value <= 0.03928
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio between two `#rrggbb` colors. */
function contrast(one, other) {
    const [light, dark] = [luminance(one), luminance(other)].sort(
        (a, b) => b - a,
    );
    return (light + 0.05) / (dark + 0.05);
}

test("renderizr ships the default, shapes, status, color and provider themes", () => {
    assert.deepEqual(THEMES, [
        "default",
        "shapes",
        "status",
        ...COLOR_THEMES,
        "openshift",
        "self-hosted",
        "aws-2026-07-31",
    ]);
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

/** The canvas each color scheme draws on (`SCHEME_DEFAULTS` in src/model/styles.ts). */
const CANVAS = { Light: "#ffffff", Dark: "#111111" };

test("every color theme recolors the default theme's C4 tags", () => {
    const defaults = packaged("default").elements;
    for (const name of COLOR_THEMES) {
        const styles = packaged(name).elements;
        const base = styles.filter((style) => style.colorScheme === undefined);
        assert.deepEqual(
            base.map((style) => style.tag),
            COLOR_TAGS,
            `${name} styles other tags than the default theme's C4 tags`,
        );
        for (const style of base) {
            const keys = Object.keys(defaults.find((d) => d.tag === style.tag));
            assert.deepEqual(
                Object.keys(style),
                keys,
                `${name} styles ${style.tag} with other properties than the default theme`,
            );
        }
        assert.deepEqual(
            styles
                .filter((style) => style.colorScheme !== undefined)
                .map((style) => `${style.colorScheme} ${style.tag}`),
            ["Dark Boundary:Container", "Dark Boundary:SoftwareSystem"],
            `${name} lacks its dark boundaries, or adds other dark styles`,
        );
    }
});

test("every color theme's text reads on its fill at WCAG AA", () => {
    for (const name of COLOR_THEMES) {
        for (const { tag, background, color } of packaged(name).elements) {
            if (!background) continue;
            const ratio = contrast(background, color);
            assert.ok(
                ratio >= 4.5,
                `${name} draws ${tag} at ${ratio.toFixed(2)}:1, under 4.5:1`,
            );
        }
    }
});

test("every color theme's boundaries read on the canvas of each scheme at WCAG AA", () => {
    for (const name of COLOR_THEMES) {
        for (const style of packaged(name).elements) {
            if (!style.tag.startsWith("Boundary:")) continue;
            const scheme = style.colorScheme ?? "Light";
            const ratio = contrast(style.color, CANVAS[scheme]);
            assert.ok(
                ratio >= 4.5,
                `${name} draws ${style.tag} at ${ratio.toFixed(2)}:1 on the ${scheme} canvas, under 4.5:1`,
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

const folded = (styles) =>
    styles.map((style) => ({ ...style, fromTheme: true }));

/** The build folds in only the theme styles whose tags the model carries. */
const themedWorkspace = (themes, tags = []) => ({
    name: "Themed",
    model: { softwareSystems: [{ id: "1", tags: tags.join(",") }] },
    views: { configuration: { themes } },
});

test("a hosted theme loads from the package with no request", async () => {
    await withTempDir(async (dir) => {
        const path = join(dir, "workspace.json");
        await writeFile(
            path,
            JSON.stringify(
                themedWorkspace(
                    [
                        hosted("v3.5.0", "shapes.json"),
                        hosted("v3.5.0", "status.json"),
                    ],
                    [
                        ...packaged("shapes").elements,
                        ...packaged("status").elements,
                    ].map((style) => style.tag),
                ),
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
                folded([
                    ...packaged("shapes").elements,
                    ...packaged("status").elements,
                ]),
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
                folded(packaged("default").elements),
                "the styles differ from the packaged default theme",
            );
        },
    );
});

test("a theme at a branch of the repository downloads as usual", async () => {
    const url = hosted("main", "status.json");
    await withTempDir(async (dir) => {
        const path = join(dir, "workspace.json");
        await writeFile(
            path,
            JSON.stringify(themedWorkspace([url], ["Downloaded"])),
        );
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
                    [{ tag: "Downloaded", fromTheme: true }],
                    "the styles differ from the downloaded theme",
                );
            },
        );
    });
});

test("the fixture and the architecture workspace name only hosted themes", async () => {
    for (const file of [
        "test/__fixtures__/renderizr-themes.json",
        ...COLOR_THEMES.map(
            (name) => `test/__fixtures__/color-themes/${name}.json`,
        ),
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
