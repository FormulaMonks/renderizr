/** Checks how the build folds themes, icons, images, the logo and fonts in. */

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import {
    DOWNLOAD_TIMEOUT_MS,
    isUrl,
    loadFont,
    loadLogo,
    loadWorkspace,
    prepareWorkspace,
    RETRY_FAILED_MS,
    toDataUri,
} from "./assets.js";
import {
    cacheFileName,
    cacheRoot,
    fontKey,
    writeCached,
} from "./font-cache.js";
import { decompressWoff2, isVariable } from "./fonts.js";
import {
    GIF_1X1,
    JPEG_32X64,
    WEBP_HEADER,
    evalInChild,
    fixture,
    withFetch,
    withTempDir,
    writeBrokenWorkspace,
} from "./__fixtures__/helpers.js";
import { mermaidView, mermaidWorkspace } from "./__fixtures__/mermaid.js";

const PNG = await readFile(fixture("logo.png"));

// No test here reads or writes the project's font cache; the cache tests
// name their own.
process.env.RENDERIZR_CACHE_DIR = "";

async function captured(stream, body) {
    const original = stream.write;
    let text = "";
    stream.write = (chunk) => {
        text += chunk;
        return true;
    };
    try {
        const value = await body();
        return { value, text };
    } finally {
        stream.write = original;
    }
}

/* -------------------------------------------------------------------- isUrl */

test("isUrl recognizes http and https and nothing else", () => {
    for (const value of [
        "http://example.test/a.json",
        "https://example.test/a.json",
        "HTTPS://EXAMPLE.TEST/a.json",
    ]) {
        assert.equal(isUrl(value), true, `${value} should be a URL`);
    }

    for (const value of [
        "./workspace.json",
        "/abs/workspace.json",
        "workspace.json",
        "data:image/png;base64,AAAA",
        "//example.test/a.json",
        "ftp://example.test/a.json",
        "file:///a.json",
    ]) {
        assert.equal(isUrl(value), false, `${value} should not be a URL`);
    }
});

/* --------------------------------------------------------------- toDataUri */

test("binary images become base64 data URIs that decode back", () => {
    const uri = toDataUri(PNG, "image/png");

    assert.ok(uri.startsWith("data:image/png;base64,"));
    assert.deepEqual(
        Buffer.from(uri.slice("data:image/png;base64,".length), "base64"),
        PNG,
    );
});

test("SVG is minified before it is encoded", () => {
    const svg = [
        '<?xml version="1.0"?>',
        "<!DOCTYPE svg PUBLIC 'x' 'y'>",
        "<!-- a comment -->",
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="ns" viewBox="0 0 10 10">',
        "  <title>Title</title>",
        "  <desc>Desc</desc>",
        "  <metadata><rdf:RDF /></metadata>",
        '  <rect inkscape:label="x" width="10" height="10" />',
        "</svg>",
    ].join("\n");

    const uri = toDataUri(Buffer.from(svg), "image/svg+xml");
    const decoded = decodeURIComponent(
        uri.replace(/^data:image\/svg\+xml,/, ""),
    );

    for (const gone of [
        "<?xml",
        "<!DOCTYPE",
        "a comment",
        "<title>",
        "<desc>",
        "<metadata>",
        "inkscape:label",
        "xmlns:inkscape",
    ]) {
        assert.ok(!decoded.includes(gone), `${gone} survived minification`);
    }

    assert.ok(decoded.startsWith("<svg"));
    assert.ok(decoded.includes("<rect"));
    assert.ok(!decoded.includes(">\n"), "whitespace between tags survived");
});

test("SVG minification leaves no editor element whose namespace it drops", () => {
    // Shaped like Inkscape's output, as in the Kubernetes logo (#409).
    const svg = [
        '<svg xmlns="http://www.w3.org/2000/svg"',
        '   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"',
        '   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"',
        '   xmlns:xlink="http://www.w3.org/1999/xlink"',
        '   inkscape:version="1.2.1" viewBox="0 0 10 10">',
        '  <sodipodi:namedview id="base" pagecolor="#ffffff">',
        '    <inkscape:page x="0" y="0" width="10" height="10" />',
        "  </sodipodi:namedview>",
        '  <sodipodi:guide position="5,5" orientation="1,0"/>',
        '  <g inkscape:groupmode="layer" id="layer1">',
        '    <inkscape:path-effect effect="spiro" id="effect1" />',
        '    <use xlink:href="#r" />',
        '    <rect id="r" width="10" height="10" />',
        "  </g>",
        "</svg>",
    ].join("\n");

    const uri = toDataUri(Buffer.from(svg), "image/svg+xml");
    const decoded = decodeURIComponent(
        uri.replace(/^data:image\/svg\+xml,/, ""),
    );

    assert.ok(
        !/sodipodi|inkscape/.test(decoded),
        `an editor element survived: ${decoded}`,
    );
    // Every prefix the markup still uses is declared, so it parses as XML.
    const declared = new Set(
        [...decoded.matchAll(/xmlns:([\w-]+)=/g)].map(([, prefix]) => prefix),
    );
    const used = [
        ...decoded.matchAll(/<\/?([\w-]+):/g),
        ...decoded.matchAll(/\s([\w-]+):[\w-]+=/g),
    ]
        .map(([, prefix]) => prefix)
        .filter((prefix) => prefix !== "xmlns");
    for (const prefix of used) {
        assert.ok(declared.has(prefix), `${prefix}: is used but not declared`);
    }
    assert.ok(decoded.includes("<rect"));
    assert.ok(decoded.includes("<use"));
    assert.ok(decoded.includes("</g>"));
});

test("SVG encoding never emits a bare double quote, which would end an attribute", () => {
    const uri = toDataUri(
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect /></svg>'),
        "image/svg+xml",
    );
    assert.ok(!uri.includes('"'), `a raw quote leaked into ${uri}`);
});

test("SVG encoding takes whichever of percent and base64 is smaller", () => {
    // Path data is letters, digits and spaces, all of which percent-encoding
    // either leaves alone or hands straight back.
    const path = "M 10 20 L 30 40 L 50 60 z ".repeat(30);
    const plain = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="${path}"/></svg>`;
    assert.ok(
        toDataUri(Buffer.from(plain), "image/svg+xml").startsWith(
            "data:image/svg+xml,",
        ),
    );

    // Markup made of characters that each cost three bytes percent-encoded.
    const dense = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text>${"é".repeat(
        400,
    )}</text></svg>`;
    assert.ok(
        toDataUri(Buffer.from(dense), "image/svg+xml").startsWith(
            "data:image/svg+xml;base64,",
        ),
    );
});

/* ---------------------------------------------------------------- loadLogo */

test("no logo is not an error", async () => {
    assert.equal(await loadLogo(null), null);
});

test("a PNG logo carries its sniffed dimensions", async () => {
    const logo = await loadLogo({ source: fixture("logo.png") });

    assert.equal(logo.width, 120);
    assert.equal(logo.height, 40);
    assert.equal(logo.alt, "");
    assert.equal(logo.href, null);
    assert.ok(logo.src.startsWith("data:image/png;base64,"));
});

test("alt text and href are carried through", async () => {
    const logo = await loadLogo({
        source: fixture("logo.png"),
        alt: "Acme",
        href: "https://acme.test",
    });

    assert.equal(logo.alt, "Acme");
    assert.equal(logo.href, "https://acme.test");
});

test("an SVG logo takes its dimensions from the viewBox", async () => {
    const logo = await loadLogo({ source: fixture("logo.svg") });

    assert.equal(logo.width, 120);
    assert.equal(logo.height, 40);
    assert.ok(logo.src.startsWith("data:image/svg+xml"));
    assert.ok(
        !logo.src.includes("metadata"),
        "the SVG was embedded unminified",
    );
});

test("an SVG that would run script is refused", async () => {
    for (const name of ["logo-scripted.svg", "logo-onload.svg"]) {
        await assert.rejects(
            loadLogo({ source: fixture(name) }),
            /contains script, which would run in the page/,
            `${name} was accepted`,
        );
    }
});

test("an oversized logo warns but still builds", async () => {
    const { value, text } = await captured(process.stderr, () =>
        loadLogo({ source: fixture("logo-oversized.png") }),
    );

    assert.equal(value.width, 600);
    assert.equal(value.height, 400);
    assert.match(text, /warning: logo is 600x400px but renders at 40px tall/);
});

test("a logo that fits does not warn", async () => {
    const { text } = await captured(process.stderr, () =>
        loadLogo({ source: fixture("logo.png") }),
    );
    assert.equal(text, "");
});

test("GIF, JPEG and WEBP are all sniffed from their bytes", async () => {
    await withTempDir(async (dir) => {
        const cases = [
            ["logo.gif", GIF_1X1, "image/gif", 1, 1],
            ["logo.jpg", JPEG_32X64, "image/jpeg", 32, 64],
            ["logo.webp", WEBP_HEADER, "image/webp", null, null],
        ];

        for (const [name, bytes, mime, width, height] of cases) {
            const path = join(dir, name);
            await writeFile(path, bytes);

            const logo = await loadLogo({ source: path });
            assert.ok(
                logo.src.startsWith(`data:${mime};base64,`),
                `${name} was sniffed as something other than ${mime}`,
            );
            assert.equal(logo.width, width, `${name} width`);
            assert.equal(logo.height, height, `${name} height`);
        }
    });
});

test("a file that is not an image at all is refused", async () => {
    await withTempDir(async (dir) => {
        const path = join(dir, "notes.txt");
        await writeFile(path, "this is plain text, not an image at all");

        await assert.rejects(
            loadLogo({ source: path }),
            /Unrecognized image format/,
        );
    });
});

test("a remote logo is fetched and inlined", async () => {
    await withFetch(
        { "https://example.test/logo.png": { body: PNG } },
        async (calls) => {
            const logo = await loadLogo({
                source: "https://example.test/logo.png",
            });
            assert.equal(logo.width, 120);
            assert.ok(logo.src.startsWith("data:image/png;base64,"));
            assert.equal(calls.length, 1);
        },
    );
});

test("a remote logo that 404s names the status", async () => {
    await withFetch(
        {
            "https://example.test/missing.png": {
                ok: false,
                status: 404,
                statusText: "Not Found",
            },
        },
        async () => {
            await assert.rejects(
                loadLogo({ source: "https://example.test/missing.png" }),
                /https:\/\/example\.test\/missing\.png responded 404 Not Found/,
            );
        },
    );
});

test("a data: URI logo is sniffed, checked and re-encoded like a file", async () => {
    const svg = await readFile(fixture("logo.svg"), "utf8");
    const cases = [
        `data:image/png;base64,${PNG.toString("base64")}`,
        `data:image/svg+xml,${encodeURIComponent(svg)}`,
        // A mislabeled type is sniffed from the bytes all the same.
        `data:image/gif;base64,${PNG.toString("base64")}`,
    ];
    for (const source of cases) {
        const logo = await loadLogo({ source });
        assert.equal(logo.width, 120, source.slice(0, 30));
        assert.equal(logo.height, 40, source.slice(0, 30));
    }

    const scripted = await readFile(fixture("logo-scripted.svg"));
    await assert.rejects(
        loadLogo({
            source: `data:image/svg+xml;base64,${scripted.toString("base64")}`,
        }),
        /^Error: The data: URI logo contains script/,
    );

    const oversized = await readFile(fixture("logo-oversized.png"));
    const { text } = await captured(process.stderr, () =>
        loadLogo({
            source: `data:image/png;base64,${oversized.toString("base64")}`,
        }),
    );
    assert.match(text, /warning: logo is 600x400px/);
});

/* ---------------------------------------------------------------- loadFont */

const FONT_CSS = (family, faces) =>
    faces
        .map(
            ({
                subset,
                weight,
                style = "normal",
                url,
                format = "woff2",
                range = "U+0000-00FF",
            }) => `
/* ${subset} */
@font-face {
  font-family: '${family}';
  font-style: ${style};
  font-weight: ${weight};
  font-display: block;
  src: url(${url}) format('${format}');
  unicode-range: ${range};
}`,
        )
        .join("\n");

const GOOGLE = (candidate) =>
    `https://fonts.googleapis.com/css2?family=${candidate}&display=block`;

// Arimo (Apache 2.0) cut down to a few glyphs, as Google Fonts serves it
// (variable) and pinned at 400 (static).
const WOFF2 = await readFile(fixture("fonts/arimo-variable.woff2"));
const STATIC_WOFF2 = await readFile(fixture("fonts/arimo-static-400.woff2"));

test("no font is not an error", async () => {
    assert.equal(await loadFont(null), null);
});

test("a font is fetched, its faces embedded, and a CSS variable declared", async () => {
    const css = FONT_CSS("Inter", [
        {
            subset: "latin",
            weight: 400,
            url: "https://fonts.gstatic.com/a.woff2",
        },
    ]);

    await withFetch(
        {
            [GOOGLE("Inter:wght@400..700")]: { body: css },
            "https://fonts.gstatic.com/a.woff2": { body: WOFF2 },
        },
        async (calls) => {
            const { value: font, text } = await captured(process.stdout, () =>
                loadFont({
                    family: "Inter",
                    weights: ["400", "700"],
                    subsets: ["latin"],
                    italic: false,
                }),
            );

            assert.equal(font.family, "Inter");
            assert.ok(
                font.css.includes(
                    `url(data:font/woff2;base64,${WOFF2.toString("base64")})`,
                ),
                "the woff2 was not inlined",
            );
            for (const [, source] of font.css.matchAll(
                /url\(\s*['"]?([^'")]*)/g,
            ))
                assert.ok(
                    source.startsWith("data:"),
                    `the CSS still fetches ${source}`,
                );
            assert.ok(
                font.css.endsWith(
                    "--renderizr-font:'Inter',Helvetica,Arial,sans-serif}",
                ),
                font.css.slice(-120),
            );
            assert.match(text, /Embedded Inter \(1 face, \d+KB\)/);

            // Google only serves woff2 to a browser it recognizes.
            for (const call of calls) {
                assert.match(
                    call.init.headers["User-Agent"],
                    /^Mozilla\/5\.0 /,
                    `${call.url} was requested without a browser User-Agent`,
                );
            }
        },
    );
});

test("a family with spaces is asked for by its plus-joined name", async () => {
    await withFetch(
        {
            [GOOGLE("Source+Sans+3:wght@300..600")]: {
                body: FONT_CSS("Source Sans 3", [
                    {
                        subset: "latin",
                        weight: 300,
                        url: "https://fonts.gstatic.com/s.woff2",
                    },
                ]),
            },
            "https://fonts.gstatic.com/s.woff2": { body: WOFF2 },
        },
        async () => {
            const { value } = await captured(process.stdout, () =>
                loadFont({
                    family: "  Source   Sans 3 ",
                    weights: ["600", "300"],
                    subsets: ["latin"],
                    italic: false,
                }),
            );
            assert.equal(value.family, "  Source   Sans 3 ");
        },
    );
});

test("the candidate ladder falls back when a family has no variable range", async () => {
    const seen = [];

    await withFetch(
        {
            default: (url) => {
                seen.push(url);
                if (new URL(url).host === "fonts.gstatic.com") {
                    return { body: WOFF2 };
                }
                if (url === GOOGLE("Lora:wght@400;700")) {
                    return {
                        body: FONT_CSS("Lora", [
                            {
                                subset: "latin",
                                weight: 400,
                                url: "https://fonts.gstatic.com/l.woff2",
                            },
                        ]),
                    };
                }
                return { ok: false, status: 400, statusText: "Bad Request" };
            },
        },
        async () => {
            await captured(process.stdout, () =>
                loadFont({
                    family: "Lora",
                    weights: ["400", "700"],
                    subsets: ["latin"],
                    italic: false,
                }),
            );

            assert.deepEqual(seen.slice(0, 2), [
                GOOGLE("Lora:wght@400..700"),
                GOOGLE("Lora:wght@400;700"),
            ]);
            assert.ok(
                !seen.includes(GOOGLE("Lora")),
                "the ladder kept going after a candidate succeeded",
            );
        },
    );
});

test("italics ask for both axes on every rung of the ladder", async () => {
    const seen = [];

    await withFetch(
        {
            default: (url) => {
                seen.push(url);
                return { ok: false, status: 400, statusText: "Bad Request" };
            },
        },
        async () => {
            await assert.rejects(
                loadFont({
                    family: "Inter",
                    weights: ["400", "700"],
                    subsets: ["latin"],
                    italic: true,
                }),
                /Google Fonts has no family called "Inter"/,
            );
        },
    );

    assert.deepEqual(seen, [
        GOOGLE("Inter:ital,wght@0,400..700;1,400..700"),
        GOOGLE("Inter:ital,wght@0,400;1,400;0,700;1,700"),
        GOOGLE("Inter"),
    ]);
});

test("a format other than woff2 is refused rather than embedded", async () => {
    await withFetch(
        {
            default: {
                body: FONT_CSS("Inter", [
                    {
                        subset: "latin",
                        weight: 400,
                        url: "https://fonts.gstatic.com/a.ttf",
                        format: "truetype",
                    },
                ]),
            },
        },
        async () => {
            await assert.rejects(
                loadFont({
                    family: "Inter",
                    weights: ["400"],
                    subsets: ["latin"],
                    italic: false,
                }),
                /format other than woff2/,
            );
        },
    );
});

test("only the requested subsets are embedded", async () => {
    const css = FONT_CSS("Inter", [
        {
            subset: "cyrillic",
            weight: 400,
            url: "https://fonts.gstatic.com/cyr.woff2",
        },
        {
            subset: "latin-ext",
            weight: 400,
            url: "https://fonts.gstatic.com/ext.woff2",
        },
        {
            subset: "latin",
            weight: 400,
            url: "https://fonts.gstatic.com/lat.woff2",
        },
    ]);

    await withFetch(
        {
            [GOOGLE("Inter:wght@400..400")]: { body: css },
            "https://fonts.gstatic.com/lat.woff2": { body: WOFF2 },
            "https://fonts.gstatic.com/ext.woff2": { body: WOFF2 },
            // cyrillic is deliberately unstubbed: fetching it must not happen.
        },
        async () => {
            const { value: font, text } = await captured(process.stdout, () =>
                loadFont({
                    family: "Inter",
                    weights: ["400"],
                    subsets: ["latin", "latin-ext"],
                    italic: false,
                }),
            );

            assert.match(text, /Embedded Inter \(2 faces, \d+KB\)/);
            assert.equal(
                (font.css.match(/@font-face/g) ?? []).length,
                2,
                "an unrequested subset was embedded",
            );
        },
    );
});

test("a font carries the unicode-range of every subset Google serves, fetched or not", async () => {
    const css = FONT_CSS("Inter", [
        {
            subset: "cyrillic",
            weight: 400,
            url: "https://fonts.gstatic.com/cyr.woff2",
            range: "U+0301, U+0400-045F",
        },
        {
            subset: "latin",
            weight: 400,
            url: "https://fonts.gstatic.com/lat.woff2",
        },
    ]);
    await withFetch(
        {
            [GOOGLE("Inter:wght@400..400")]: { body: css },
            "https://fonts.gstatic.com/lat.woff2": { body: WOFF2 },
        },
        async () => {
            const { value: font } = await captured(process.stdout, () =>
                loadFont({
                    family: "Inter",
                    weights: ["400"],
                    subsets: ["latin"],
                    italic: false,
                }),
            );
            assert.deepEqual(font.ranges, {
                cyrillic: "U+0301, U+0400-045F",
                latin: "U+0000-00FF",
            });
        },
    );
});

test("a family without the requested subset is refused", async () => {
    await withFetch(
        {
            default: {
                body: FONT_CSS("Inter", [
                    {
                        subset: "latin",
                        weight: 400,
                        url: "https://fonts.gstatic.com/a.woff2",
                    },
                ]),
            },
        },
        async () => {
            await assert.rejects(
                loadFont({
                    family: "Inter",
                    weights: ["400"],
                    subsets: ["cyrillic", "greek"],
                    italic: false,
                }),
                /"Inter" has no cyrillic\/greek subset\./,
            );
        },
    );
});

test("a face reused across subsets is downloaded once", async () => {
    const css = FONT_CSS("Inter", [
        {
            subset: "latin",
            weight: 400,
            url: "https://fonts.gstatic.com/shared.woff2",
        },
        {
            subset: "latin-ext",
            weight: 400,
            url: "https://fonts.gstatic.com/shared.woff2",
        },
    ]);

    await withFetch(
        {
            [GOOGLE("Inter:wght@400..400")]: { body: css },
            "https://fonts.gstatic.com/shared.woff2": { body: WOFF2 },
        },
        async (calls) => {
            await captured(process.stdout, () =>
                loadFont({
                    family: "Inter",
                    weights: ["400"],
                    subsets: ["latin", "latin-ext"],
                    italic: false,
                }),
            );

            const downloads = calls.filter((call) =>
                call.url.endsWith("shared.woff2"),
            );
            assert.equal(downloads.length, 1);
        },
    );
});

/* ------------------------------------------------------------ font cache */

const INTER = {
    family: "Inter",
    weights: ["400", "700"],
    subsets: ["latin"],
    italic: false,
};

const INTER_CSS = FONT_CSS("Inter", [
    {
        subset: "latin",
        weight: "400 700",
        url: "https://fonts.gstatic.com/s/inter/v1/var.woff2",
    },
]);

const INTER_ROUTES = {
    [GOOGLE("Inter:wght@400..700")]: { body: INTER_CSS },
    "https://fonts.gstatic.com/s/inter/v1/var.woff2": { body: WOFF2 },
};

/** A project in a temporary folder: a `package.json` beside `node_modules`. */
async function withProject(body) {
    const kept = process.env.RENDERIZR_CACHE_DIR;
    delete process.env.RENDERIZR_CACHE_DIR;
    try {
        return await withTempDir(async (dir) => {
            const project = join(dir, "project");
            await mkdir(join(project, "node_modules"), { recursive: true });
            await writeFile(join(project, "package.json"), "{}");
            return await body({ dir, project });
        });
    } finally {
        process.env.RENDERIZR_CACHE_DIR = kept;
    }
}

/** Keeps its "Embedded" line off the output. */
const loadQuietly = async (font, cwd) =>
    (await captured(process.stdout, () => loadFont(font, { cwd }))).value;

test("the cache lives in node_modules/.cache/renderizr of the nearest project with a node_modules", async () => {
    await withProject(async ({ dir, project }) => {
        const nested = join(project, "packages", "docs");
        // A package.json with no node_modules beside it is not the project.
        await mkdir(join(nested, "deep"), { recursive: true });
        await writeFile(join(nested, "package.json"), "{}");

        assert.equal(
            cacheRoot(join(nested, "deep")),
            join(project, "node_modules", ".cache", "renderizr"),
        );
        assert.equal(cacheRoot(dir), null);
    });
});

test("RENDERIZR_CACHE_DIR names the cache, and empty turns it off", () => {
    assert.equal(
        cacheRoot("/anywhere", { RENDERIZR_CACHE_DIR: "/tmp/fonts" }),
        "/tmp/fonts",
    );
    assert.equal(cacheRoot(process.cwd(), { RENDERIZR_CACHE_DIR: "" }), null);
});

test("cache entries key on family, weights, subsets and italic, in any order", () => {
    const key = fontKey(INTER);
    assert.equal(key, "inter_400-700_latin");
    assert.equal(
        fontKey({ ...INTER, weights: ["700", "400"] }),
        key,
        "the weights' order changed the key",
    );
    for (const other of [
        { ...INTER, family: "Inter Tight" },
        { ...INTER, weights: ["400"] },
        { ...INTER, subsets: ["latin", "latin-ext"] },
        { ...INTER, italic: true },
    ]) {
        assert.notEqual(fontKey(other), key, JSON.stringify(other));
    }
    assert.equal(
        fontKey({ ...INTER, subsets: ["latin-ext", "latin"], italic: true }),
        "inter_400-700_latin+latin-ext_italic",
    );
});

test("a font fills its cache entry with Google's CSS, the woff2 and a TTF per weight", async () => {
    await withProject(async ({ project }) => {
        await withFetch(INTER_ROUTES, async () => {
            const font = await loadQuietly(INTER, join(project));
            const entry = join(
                project,
                "node_modules/.cache/renderizr/fonts/inter_400-700_latin",
            );

            assert.deepEqual((await readdir(entry)).sort(), [
                "fonts.css",
                "var-400.ttf",
                "var-700.ttf",
                "var.woff2",
            ]);
            assert.equal(
                await readFile(join(entry, "fonts.css"), "utf8"),
                INTER_CSS,
            );
            assert.deepEqual(await readFile(join(entry, "var.woff2")), WOFF2);
            assert.deepEqual(font.faces, [
                {
                    file: join(entry, "var-400.ttf"),
                    subset: "latin",
                    style: "normal",
                    weight: 400,
                },
                {
                    file: join(entry, "var-700.ttf"),
                    subset: "latin",
                    style: "normal",
                    weight: 700,
                },
            ]);
            for (const { file } of font.faces) {
                assert.equal(isVariable(await readFile(file)), false, file);
            }
        });
    });
});

test("a cache hit fetches nothing and loads the same font", async () => {
    await withProject(async ({ project }) => {
        const first = await withFetch(INTER_ROUTES, () =>
            loadQuietly(INTER, project),
        );
        await withFetch({}, async (calls) => {
            const again = await loadQuietly(INTER, join(project));
            assert.deepEqual(calls, [], "a cached font was fetched");
            assert.deepEqual(again, first);
        });
    });
});

test("with no project node_modules nothing caches and every run fetches", async () => {
    await withProject(async ({ dir }) => {
        for (let run = 0; run < 2; run += 1) {
            await withFetch(INTER_ROUTES, async (calls) => {
                const font = await loadQuietly(INTER, dir);
                assert.equal(calls.length, 2, `run ${run} fetched from cache`);
                // The TTFs still go to disk, for resvg to read.
                for (const { file } of font.faces) {
                    assert.equal(isVariable(await readFile(file)), false);
                    assert.ok(!file.startsWith(dir), file);
                }
            });
        }
        assert.deepEqual(await readdir(dir), ["project"]);
    });
});

test("a static family skips the pinning but still decompresses", async () => {
    const css = FONT_CSS("Lato", [
        {
            subset: "latin",
            weight: 400,
            url: "https://fonts.gstatic.com/s/lato/v1/regular.woff2",
        },
        {
            subset: "latin",
            weight: 700,
            url: "https://fonts.gstatic.com/s/lato/v1/bold.woff2",
        },
    ]);
    await withProject(async ({ project }) => {
        await withFetch(
            {
                [GOOGLE("Lato:wght@400..700")]: {
                    ok: false,
                    status: 400,
                    statusText: "Bad Request",
                },
                [GOOGLE("Lato:wght@400;700")]: { body: css },
                "https://fonts.gstatic.com/s/lato/v1/regular.woff2": {
                    body: STATIC_WOFF2,
                },
                "https://fonts.gstatic.com/s/lato/v1/bold.woff2": {
                    body: STATIC_WOFF2,
                },
            },
            async () => {
                const font = await loadQuietly(
                    { ...INTER, family: "Lato" },
                    project,
                );
                const ttf = await decompressWoff2(STATIC_WOFF2);
                assert.deepEqual(
                    font.faces.map(({ file, weight }) => [
                        basename(file),
                        weight,
                    ]),
                    [
                        ["regular-400.ttf", 400],
                        ["bold-700.ttf", 700],
                    ],
                );
                // Pinning would have rewritten the face.
                for (const { file } of font.faces) {
                    assert.deepEqual(await readFile(file), ttf, file);
                }
            },
        );
    });
});

test("a font carries its hhea ascent and descent, unrounded", async () => {
    await withFetch(INTER_ROUTES, async () => {
        const font = await loadQuietly(INTER, process.cwd());
        assert.deepEqual(font.metrics, {
            ascent: 1854 / 2048,
            descent: 434 / 2048,
        });
    });
});

test("a woff2 Google answers with an error fails the font rather than caching the error", async () => {
    await withProject(async ({ project }) => {
        await withFetch(
            {
                ...INTER_ROUTES,
                "https://fonts.gstatic.com/s/inter/v1/var.woff2": {
                    ok: false,
                    status: 503,
                    statusText: "Service Unavailable",
                },
            },
            async () => {
                await assert.rejects(
                    loadQuietly(INTER, project),
                    /var\.woff2 responded 503/,
                );
            },
        );
        assert.equal(
            existsSync(join(project, "node_modules/.cache/renderizr/fonts")),
            false,
        );
    });
});

test("loading the asset helpers loads neither wawoff2 nor harfbuzzjs", async () => {
    const { stdout } = await evalInChild(`
        await import("./scripts/assets.js");
        const { createRequire } = await import("node:module");
        const loaded = Object.keys(createRequire(import.meta.url).cache);
        console.log(JSON.stringify(loaded.filter((path) => /wawoff2|harfbuzz/.test(path))));
    `);
    assert.deepEqual(JSON.parse(stdout), []);
});

/* ----------------------------------------------------------- loadWorkspace */

test("a local workspace is parsed", async () => {
    const workspace = await loadWorkspace(fixture("workspace.json"));

    assert.equal(workspace.name, "Fixture Workspace");
    assert.equal(workspace.documentation.sections.length, 2);
    assert.equal(workspace.documentation.decisions.length, 2);
    assert.equal(workspace.views.systemContextViews.length, 2);
});

test("invalid JSON names the file and the parse error", async () => {
    await withTempDir(async (dir) => {
        await assert.rejects(
            loadWorkspace(await writeBrokenWorkspace(dir)),
            /broken\.json is not valid JSON — /,
        );
    });
});

test("a remote workspace is fetched", async () => {
    const raw = await readFile(fixture("workspace.json"), "utf-8");

    await withFetch(
        { "https://example.test/workspace.json": { body: raw } },
        async () => {
            const workspace = await loadWorkspace(
                "https://example.test/workspace.json",
            );
            assert.equal(workspace.name, "Fixture Workspace");
        },
    );
});

test("a remote workspace that 404s names the status", async () => {
    await withFetch(
        {
            default: { ok: false, status: 500, statusText: "Server Error" },
        },
        async () => {
            await assert.rejects(
                loadWorkspace("https://example.test/workspace.json"),
                /responded 500 Server Error/,
            );
        },
    );
});

test("a workspace with no themes and no remote assets makes no requests", async () => {
    await withFetch({}, async (calls) => {
        await loadWorkspace(fixture("workspace.json"));
        assert.deepEqual(calls, []);
    });
});

test("Mermaid diagrams are read without a request to the Mermaid server, and a failing one warns and loads", async () => {
    const pie = mermaidView("pie", 'pie\n  "a": 1\n');
    await withTempDir(async (dir) => {
        const path = join(dir, "mermaid.json");
        await writeFile(
            path,
            JSON.stringify(
                mermaidWorkspace([
                    mermaidView("flow", "flowchart LR\n  A --> B\n"),
                    mermaidView("broken", "flowchart LR\n  A -->\n"),
                    pie,
                ]),
            ),
        );
        const { value: workspace, text } = await captured(process.stderr, () =>
            withFetch({ default: { body: PNG } }, async (calls) => {
                const loaded = await loadWorkspace(path);
                assert.deepEqual(
                    calls.map((call) => call.url),
                    [pie.content],
                    "only the picture of a type Renderizr doesn't draw is fetched",
                );
                return loaded;
            }),
        );
        const [flow, broken, picture] = workspace.views.imageViews;
        assert.equal(flow.mermaid.kind, "flowchart");
        assert.ok(flow.content.startsWith("https://mermaid.ink/svg/pako:"));
        assert.match(broken.mermaid.error, /^a parse error at line 2/);
        assert.ok(picture.content.startsWith("data:image/png;base64,"));
        assert.equal(
            text,
            `warning: Mermaid diagram "broken": ${broken.mermaid.error}.\n`,
        );
    });
});

test("a provider style named wrong, or on a view that is not a deployment view, warns and loads", async () => {
    await withTempDir(async (dir) => {
        const path = join(dir, "styled.json");
        await writeFile(
            path,
            JSON.stringify({
                name: "Styled",
                model: {},
                views: {
                    containerViews: [
                        {
                            key: "Containers",
                            softwareSystemId: "1",
                            properties: { "renderizr.style": "aws" },
                        },
                    ],
                    deploymentViews: [
                        {
                            key: "Live",
                            environment: "Live",
                            properties: { "renderizr.style": "aws, gcp" },
                        },
                    ],
                },
            }),
        );
        const { text } = await captured(process.stderr, () =>
            loadWorkspace(path),
        );
        assert.equal(
            text,
            [
                'warning: View "Containers": renderizr.style applies to deployment views only, so this view ignores it.',
                'warning: View "Live": renderizr.style names unknown provider style "gcp" (valid names: aws, google-cloud, azure, oracle-cloud, kubernetes, openshift and self-hosted), so the view draws in aws.',
                "",
            ].join("\n"),
        );
    });
});

test("a provider view names the elements that draw a fallback icon, once, after the icons are in", async () => {
    await withTempDir(async (dir) => {
        const path = join(dir, "icons.json");
        await writeFile(join(dir, "server.svg"), "<svg/>");
        await writeFile(
            path,
            JSON.stringify({
                name: "Icons",
                model: {
                    deploymentNodes: [
                        {
                            id: "1",
                            name: "Region",
                            environment: "Live",
                            tags: "Element,Deployment Node",
                            infrastructureNodes: [
                                {
                                    id: "2",
                                    name: "Load balancer",
                                    environment: "Live",
                                    tags: "Element,Infrastructure Node",
                                },
                                {
                                    id: "3",
                                    name: "Firewall",
                                    environment: "Live",
                                    tags: "Element,Infrastructure Node,Iconic",
                                },
                            ],
                        },
                    ],
                },
                views: {
                    deploymentViews: [
                        {
                            key: "Live",
                            environment: "Live",
                            properties: { "renderizr.style": "aws" },
                            elements: [{ id: "1" }, { id: "2" }, { id: "3" }],
                        },
                        {
                            key: "Plain",
                            environment: "Live",
                            elements: [{ id: "1" }, { id: "2" }, { id: "3" }],
                        },
                    ],
                    configuration: {
                        styles: {
                            elements: [{ tag: "Iconic", icon: "server.svg" }],
                        },
                    },
                },
            }),
        );
        const { text } = await captured(process.stderr, () =>
            loadWorkspace(path),
        );
        assert.equal(
            text,
            'warning: View "Live": "Load balancer" has no icon, so it draws a fallback icon.\n',
        );
    });
});

test("themes are merged into the styles and then cleared", async () => {
    await withFetch(
        {
            "https://example.test/themes/one/theme.json": {
                body: {
                    elements: [
                        { tag: "From Theme One", background: "#111111" },
                    ],
                    relationships: [{ tag: "Theme Relationship" }],
                },
            },
            "https://example.test/themes/two/theme.json": {
                body: {
                    elements: [
                        { tag: "From Theme Two", background: "#222222" },
                    ],
                },
            },
            default: { body: PNG },
        },
        async () => {
            const workspace = await loadWorkspace(
                fixture("workspace-remote-assets.json"),
            );
            const { configuration } = workspace.views;

            assert.deepEqual(
                configuration.themes,
                [],
                "the renderer would still wait on the network at startup",
            );

            const tags = configuration.styles.elements.map(
                (style) => style.tag,
            );
            // Theme styles are the base, in the order the workspace names
            // the themes; the workspace's own styles win.
            assert.deepEqual(
                tags,
                ["From Theme One", "From Theme Two", "Themed", "Local"],
                "the themes' styles are out of the order Structurizr reads them in",
            );
            assert.deepEqual(
                configuration.styles.relationships.map((style) => style.tag),
                ["Theme Relationship", "Existing Relationship"],
            );
            // A provider style's catalog ranks between the two (ADR 34).
            assert.deepEqual(
                [
                    ...configuration.styles.elements,
                    ...configuration.styles.relationships,
                ].map((style) => [style.tag, style.fromTheme === true]),
                [
                    ["From Theme One", true],
                    ["From Theme Two", true],
                    ["Themed", false],
                    ["Local", false],
                    ["Theme Relationship", true],
                    ["Existing Relationship", false],
                ],
                "a theme's styles are not told apart from the workspace's own",
            );
        },
    );
});

test("a later theme restyles a tag an earlier theme styles, as in Structurizr", async () => {
    await withTempDir(async (dir) => {
        const path = join(dir, "workspace.json");
        await writeFile(
            path,
            JSON.stringify({
                name: "Layered themes",
                model: {
                    people: [
                        { id: "1", name: "Customer", tags: "Element,Person" },
                    ],
                },
                views: {
                    configuration: {
                        themes: [
                            "https://example.test/themes/base/theme.json",
                            "https://example.test/themes/purple/theme.json",
                        ],
                    },
                },
            }),
        );
        await withFetch(
            {
                "https://example.test/themes/base/theme.json": {
                    body: {
                        elements: [{ tag: "Person", background: "#08427b" }],
                    },
                },
                "https://example.test/themes/purple/theme.json": {
                    body: {
                        elements: [{ tag: "Person", background: "#4a148c" }],
                    },
                },
            },
            async () => {
                const workspace = await loadWorkspace(path);
                const person = workspace.views.configuration.styles.elements
                    .filter((style) => style.tag === "Person")
                    .at(-1);
                assert.equal(
                    person.background,
                    "#4a148c",
                    "the earlier theme won, where Structurizr draws the later one",
                );
            },
        );
    });
});

/** A theme of the tags in `used` and `unused`, each with its own icon. */
const PRUNED_THEME = "https://example.test/themes/pruned/theme.json";
const prunedTheme = (tags) => ({
    [PRUNED_THEME]: {
        body: {
            elements: tags.map((tag) => ({
                tag,
                icon: `${encodeURIComponent(tag)}.png`,
            })),
            relationships: [{ tag: "Calls" }, { tag: "Never Drawn" }],
        },
    },
    default: { body: PNG },
});

const prunedWorkspace = (model, styles = {}) => ({
    name: "Pruned themes",
    model,
    views: { configuration: { themes: [PRUNED_THEME], styles } },
});

const themeTags = (workspace, kind = "elements") =>
    workspace.views.configuration.styles[kind]
        .filter((style) => style.fromTheme)
        .map((style) => style.tag);

test("a theme style no element or relationship carries is left out, and its icon never downloads", async () => {
    await withFetch(
        prunedTheme(["Used", "Nested", "Unused"]),
        async (calls) => {
            const workspace = prunedWorkspace({
                softwareSystems: [
                    {
                        id: "1",
                        tags: "Element,Software System, Used ",
                        containers: [{ id: "2", tags: "Nested" }],
                        relationships: [
                            {
                                id: "3",
                                sourceId: "1",
                                destinationId: "2",
                                tags: "Calls",
                            },
                        ],
                    },
                ],
            });
            await prepareWorkspace(workspace);

            assert.deepEqual(themeTags(workspace), ["Used", "Nested"]);
            assert.deepEqual(themeTags(workspace, "relationships"), ["Calls"]);
            assert.ok(
                !calls.some(({ url }) => url.includes("Unused")),
                "the build downloaded an icon nothing draws",
            );
        },
    );
});

test("a theme style on a tag the engine implies stays, though the model never names it", async () => {
    const implied = [
        "Element",
        "Person",
        "Software System",
        "Container Instance",
        "Deployment Node",
        "Infrastructure Node",
        "Boundary",
        "Boundary:SoftwareSystem",
        "Boundary:Enterprise",
        "Group",
        "Group:Team/Squad",
        "Perspective:Security",
        "Mermaid",
        "Relationship",
    ];
    await withFetch(prunedTheme(implied), async () => {
        const workspace = prunedWorkspace({});
        await prepareWorkspace(workspace);
        assert.deepEqual(themeTags(workspace), implied);
    });
});

test("an instance keeps the theme style of a tag only the container it instantiates carries", async () => {
    await withFetch(prunedTheme(["Database"]), async () => {
        const workspace = prunedWorkspace({
            softwareSystems: [
                {
                    id: "1",
                    containers: [
                        { id: "2", tags: "Element,Container,Database" },
                    ],
                },
            ],
            deploymentNodes: [
                {
                    id: "3",
                    environment: "Live",
                    containerInstances: [
                        {
                            id: "4",
                            containerId: "2",
                            tags: "Container Instance",
                        },
                    ],
                },
            ],
        });
        await prepareWorkspace(workspace);
        assert.deepEqual(themeTags(workspace), ["Database"]);
    });
});

test("the workspace's own styles stay, though no element carries their tags", async () => {
    await withFetch(prunedTheme(["Unused"]), async () => {
        const workspace = prunedWorkspace(
            {},
            {
                elements: [{ tag: "Own", background: "#123456" }],
                relationships: [{ tag: "Own Line" }],
            },
        );
        await prepareWorkspace(workspace);
        const { styles } = workspace.views.configuration;
        assert.deepEqual(
            styles.elements.map((style) => style.tag),
            ["Own"],
        );
        assert.deepEqual(
            styles.relationships.map((style) => style.tag),
            ["Own Line"],
        );
    });
});

test("a tag added to the workspace between loads brings its theme style back, as edit mode reloads", async () => {
    await withTempDir(async (dir) => {
        const path = join(dir, "workspace.json");
        const write = (tags) =>
            writeFile(
                path,
                JSON.stringify(
                    prunedWorkspace({ softwareSystems: [{ id: "1", tags }] }),
                ),
            );
        await withFetch(prunedTheme(["Queue"]), async () => {
            await write("Element,Software System");
            assert.deepEqual(themeTags(await loadWorkspace(path)), []);
            await write("Element,Software System,Queue");
            const again = await loadWorkspace(path);
            assert.deepEqual(themeTags(again), ["Queue"]);
            assert.match(
                again.views.configuration.styles.elements[0].icon,
                /^data:image\/png/,
            );
        });
    });
});

test("a theme that cannot be loaded warns and the build carries on", async () => {
    const { value: workspace, text } = await captured(process.stderr, () =>
        withFetch(
            {
                "https://example.test/themes/one/theme.json": new Error(
                    "getaddrinfo ENOTFOUND example.test",
                ),
                "https://example.test/themes/two/theme.json": {
                    body: { elements: [{ tag: "Survivor" }] },
                },
                default: { body: PNG },
            },
            () => loadWorkspace(fixture("workspace-remote-assets.json")),
        ),
    );

    assert.match(
        text,
        /warning: could not load theme https:\/\/example\.test\/themes\/one\/theme\.json/,
    );
    assert.ok(
        workspace.views.configuration.styles.elements.some(
            (style) => style.tag === "Survivor",
        ),
        "the second theme was dropped because the first one failed",
    );
});

test("remote icons are inlined, and the branding block's logo is left alone", async () => {
    await withFetch(
        {
            "https://example.test/icons/themed.png": { body: PNG },
            default: { body: { elements: [] } },
        },
        async (calls) => {
            const workspace = await loadWorkspace(
                fixture("workspace-remote-assets.json"),
            );
            const { configuration } = workspace.views;
            const byTag = Object.fromEntries(
                configuration.styles.elements.map((style) => [
                    style.tag,
                    style,
                ]),
            );

            assert.ok(byTag.Themed.icon.startsWith("data:image/png;base64,"));
            // Renderizr reads its logo from `renderizr.logo` alone.
            assert.equal(
                configuration.branding.logo,
                "https://example.test/branding/logo.png",
            );
            assert.ok(
                !calls.some(({ url }) => url.includes("/branding/")),
                "the branding block's logo was fetched",
            );
            assert.equal(byTag.Local.icon, "data:image/png;base64,AAAA");
        },
    );
});

test("a theme's icon names resolve against the theme's URL and are inlined", async () => {
    await withFetch(
        {
            "https://example.test/themes/one/theme.json": {
                body: {
                    elements: [
                        { tag: "Named", icon: "named.png" },
                        { tag: "Nested", icon: "../shared/nested.png" },
                        {
                            tag: "Absolute",
                            icon: "https://example.test/icons/themed.png",
                        },
                        { tag: "Inline", icon: "data:image/png;base64,BBBB" },
                    ],
                },
            },
            "https://example.test/themes/two/theme.json": {
                body: { elements: [] },
            },
            "https://example.test/themes/one/named.png": { body: PNG },
            "https://example.test/themes/shared/nested.png": { body: PNG },
            "https://example.test/icons/themed.png": { body: PNG },
            "https://example.test/branding/logo.png": { body: PNG },
        },
        async (calls) => {
            const workspace = await loadWorkspace(
                fixture("workspace-remote-assets.json"),
            );
            const byTag = Object.fromEntries(
                workspace.views.configuration.styles.elements.map((style) => [
                    style.tag,
                    style,
                ]),
            );

            for (const tag of ["Named", "Nested", "Absolute"]) {
                assert.ok(
                    byTag[tag].icon.startsWith("data:image/png;base64,"),
                    `${tag} kept ${byTag[tag].icon}`,
                );
            }
            assert.equal(byTag.Inline.icon, "data:image/png;base64,BBBB");
            assert.ok(
                !calls.some((call) => call.url.includes("BBBB")),
                "an inline icon was fetched",
            );
        },
    );
});

/** Names `themes`, with a theme at `themes/local/theme.json` and its icon. */
async function writeLocalThemeWorkspace(dir, themes) {
    await mkdir(join(dir, "themes", "local"), { recursive: true });
    await writeFile(
        join(dir, "themes", "local", "theme.json"),
        JSON.stringify({
            elements: [
                { tag: "Local Theme", icon: "local.png" },
                {
                    tag: "Remote Icon",
                    icon: "https://example.test/icons/themed.png",
                },
            ],
            relationships: [{ tag: "Local Line", color: "#123456" }],
        }),
    );
    await writeFile(join(dir, "themes", "local", "local.png"), PNG);
    const source = join(dir, "workspace.json");
    await writeFile(
        source,
        JSON.stringify({
            name: "Local theme",
            model: {
                softwareSystems: [
                    {
                        id: "1",
                        name: "Themed",
                        tags: "Local Theme,Remote Icon,Local Line,Gone A,Gone B,Edited",
                    },
                ],
            },
            views: { configuration: { themes } },
        }),
    );
    return source;
}

const styleByTag = (workspace, tag) =>
    (workspace.views.configuration.styles.elements ?? []).find(
        (style) => style.tag === tag,
    );

test("a theme named by its path is read beside the workspace, and its icons beside the theme", async () => {
    await withTempDir(async (dir) => {
        const source = await writeLocalThemeWorkspace(dir, [
            "themes/local/theme.json",
        ]);
        await withFetch(
            { "https://example.test/icons/themed.png": { body: PNG } },
            async (calls) => {
                // From another folder, so the path can't resolve against it.
                const workspace = await loadWorkspace(source, { cwd: "/" });
                const { configuration } = workspace.views;

                assert.deepEqual(configuration.themes, []);
                assert.equal(
                    styleByTag(workspace, "Local Theme").icon,
                    `data:image/png;base64,${PNG.toString("base64")}`,
                );
                assert.ok(
                    styleByTag(workspace, "Remote Icon").icon.startsWith(
                        "data:image/png;base64,",
                    ),
                );
                assert.equal(
                    configuration.styles.relationships[0].tag,
                    "Local Line",
                );
                assert.deepEqual(
                    calls.map(({ url }) => url),
                    ["https://example.test/icons/themed.png"],
                );
            },
        );
    });
});

test("a theme named by a file: URL is read too", async () => {
    await withTempDir(async (dir) => {
        const source = await writeLocalThemeWorkspace(dir, [
            pathToFileURL(join(dir, "themes", "local", "theme.json")).href,
        ]);
        await withFetch({ default: { body: PNG } }, async () => {
            const workspace = await loadWorkspace(source);
            assert.ok(
                styleByTag(workspace, "Local Theme").icon.startsWith(
                    "data:image/png;base64,",
                ),
            );
        });
    });
});

test("a theme file that is missing warns, and the build goes on without it", async () => {
    await withTempDir(async (dir) => {
        const source = await writeLocalThemeWorkspace(dir, [
            "themes/missing.json",
        ]);
        const { value: workspace, text } = await captured(process.stderr, () =>
            withFetch({}, () => loadWorkspace(source)),
        );

        assert.match(
            text,
            /warning: could not load theme themes\/missing\.json — .*ENOENT/,
        );
        assert.deepEqual(workspace.views.configuration.themes, []);
        assert.equal(styleByTag(workspace, "Local Theme"), undefined);
    });
});

test("theme icons missing beside a theme file warn once, and their styles draw none", async () => {
    await withTempDir(async (dir) => {
        const source = await writeLocalThemeWorkspace(dir, [
            "themes/local/theme.json",
        ]);
        const theme = join(dir, "themes", "local", "theme.json");
        await writeFile(
            theme,
            JSON.stringify({
                elements: [
                    { tag: "Gone A", icon: "a.png" },
                    { tag: "Gone B", icon: "b.png" },
                    { tag: "Local Theme", icon: "local.png" },
                ],
            }),
        );
        const { value: workspace, text } = await captured(process.stderr, () =>
            withFetch({}, () => loadWorkspace(source)),
        );

        assert.equal(
            text.match(/warning: /g)?.length,
            1,
            `expected one warning, got:\n${text}`,
        );
        assert.match(
            text,
            /could not read 2 icons on disk, .*a\.png \(ENOENT\)/,
        );
        assert.equal(styleByTag(workspace, "Gone A").icon, undefined);
        assert.equal(styleByTag(workspace, "Gone B").icon, undefined);
        assert.match(
            styleByTag(workspace, "Local Theme").icon,
            /^data:image\/png/,
        );
        assert.ok(!text.includes("file://"), "the warning names a file: URL");
    });
});

test("an edited theme file shows on the next load", async () => {
    await withTempDir(async (dir) => {
        const source = await writeLocalThemeWorkspace(dir, [
            "themes/local/theme.json",
        ]);
        await withFetch({ default: { body: PNG } }, async () => {
            await loadWorkspace(source);
            await writeFile(
                join(dir, "themes", "local", "theme.json"),
                JSON.stringify({ elements: [{ tag: "Edited" }] }),
            );
            const again = await loadWorkspace(source);

            assert.ok(styleByTag(again, "Edited"), "the edit never showed");
            assert.equal(styleByTag(again, "Local Theme"), undefined);
        });
    });
});

test("a remote workspace resolves a relative theme against its URL and never reads a file", async () => {
    const workspace = {
        name: "Remote",
        model: { softwareSystems: [{ id: "1", tags: "Relative" }] },
        views: {
            configuration: {
                themes: ["themes/one.json", "file:///etc/theme.json"],
                styles: {
                    elements: [{ tag: "Sneaky", icon: "file:///etc/icon.png" }],
                },
            },
        },
    };
    const { value: loaded, text } = await captured(process.stderr, () =>
        withFetch(
            {
                "https://example.test/workspace.json": {
                    body: JSON.stringify(workspace),
                },
                "https://example.test/themes/one.json": {
                    body: { elements: [{ tag: "Relative" }] },
                },
            },
            () => loadWorkspace("https://example.test/workspace.json"),
        ),
    );

    assert.ok(styleByTag(loaded, "Relative"));
    assert.match(
        text,
        /could not load theme file:\/\/\/etc\/theme\.json — a remote workspace can't read a local theme/,
    );
    assert.equal(styleByTag(loaded, "Sneaky").icon, undefined);
});

test("a theme icon name that cannot be inlined is left as its resolved URL", async () => {
    const { value: workspace, text } = await captured(process.stderr, () =>
        withFetch(
            {
                "https://example.test/themes/one/theme.json": {
                    body: { elements: [{ tag: "Named", icon: "named.png" }] },
                },
                "https://example.test/themes/two/theme.json": {
                    body: { elements: [] },
                },
                "https://example.test/themes/one/named.png": {
                    ok: false,
                    status: 404,
                    statusText: "Not Found",
                },
                default: { body: PNG },
            },
            () => loadWorkspace(fixture("workspace-remote-assets.json")),
        ),
    );

    assert.match(
        text,
        /warning: could not inline https:\/\/example\.test\/themes\/one\/named\.png/,
    );
    assert.equal(
        workspace.views.configuration.styles.elements.find(
            (style) => style.tag === "Named",
        ).icon,
        "https://example.test/themes/one/named.png",
    );
});

test("an icon that cannot be inlined warns and is left as a URL", async () => {
    const { value: workspace, text } = await captured(process.stderr, () =>
        withFetch(
            {
                "https://example.test/icons/themed.png": {
                    ok: false,
                    status: 404,
                    statusText: "Not Found",
                },
                "https://example.test/branding/logo.png": { body: PNG },
                default: { body: { elements: [] } },
            },
            () => loadWorkspace(fixture("workspace-remote-assets.json")),
        ),
    );

    assert.match(
        text,
        /warning: could not inline https:\/\/example\.test\/icons\/themed\.png/,
    );
    assert.equal(
        workspace.views.configuration.styles.elements.find(
            (style) => style.tag === "Themed",
        ).icon,
        "https://example.test/icons/themed.png",
    );
});

async function writeImageWorkspace(dir, content) {
    const path = join(dir, "image.json");
    await writeFile(
        path,
        JSON.stringify({
            name: "Pictures",
            views: { imageViews: [{ key: "Picture", ...content }] },
        }),
    );
    return path;
}

test("an image view's content, contentLight and contentDark URLs are inlined", async () => {
    await withTempDir(async (dir) => {
        const source = await writeImageWorkspace(dir, {
            content: "https://example.test/images/plain.png",
            contentLight: "https://example.test/images/light.gif",
            contentDark: "data:image/png;base64,AAAA",
        });
        await withFetch(
            {
                "https://example.test/images/plain.png": { body: PNG },
                "https://example.test/images/light.gif": { body: GIF_1X1 },
            },
            async (calls) => {
                const workspace = await loadWorkspace(source);
                const [view] = workspace.views.imageViews;

                assert.ok(view.content.startsWith("data:image/png;base64,"));
                assert.ok(
                    view.contentLight.startsWith("data:image/gif;base64,"),
                );
                // Already inline: left exactly as it was, never fetched.
                assert.equal(view.contentDark, "data:image/png;base64,AAAA");
                assert.equal(calls.length, 2);
            },
        );
    });
});

test("an image view that cannot be inlined warns and keeps its URL for the engine's placeholder", async () => {
    await withTempDir(async (dir) => {
        const source = await writeImageWorkspace(dir, {
            content: "https://example.test/images/gone.png",
        });
        const { value: workspace, text } = await captured(process.stderr, () =>
            withFetch(
                {
                    "https://example.test/images/gone.png": {
                        ok: false,
                        status: 404,
                        statusText: "Not Found",
                    },
                },
                () => loadWorkspace(source),
            ),
        );

        assert.match(
            text,
            /warning: could not inline https:\/\/example\.test\/images\/gone\.png — .*404/,
        );
        assert.equal(
            workspace.views.imageViews[0].content,
            "https://example.test/images/gone.png",
        );
    });
});

/* --------------------------------------------------------------- downloads */

const ICON_THEME = {
    "https://example.test/themes/one/theme.json": {
        body: {
            elements: [
                { tag: "Named", icon: "named.png" },
                { tag: "Absolute", icon: "https://example.test/icons/a.png" },
            ],
        },
    },
    "https://example.test/themes/two/theme.json": { body: { elements: [] } },
    "https://example.test/themes/one/named.png": { body: PNG },
    "https://example.test/icons/a.png": { body: PNG },
    "https://example.test/icons/themed.png": { body: PNG },
};

const iconsByTag = (workspace) =>
    Object.fromEntries(
        workspace.views.configuration.styles.elements.map((style) => [
            style.tag,
            style.icon,
        ]),
    );

test("loading a workspace again downloads none of its themes or icons again", async () => {
    await withFetch(ICON_THEME, async (calls) => {
        const first = await loadWorkspace(
            fixture("workspace-remote-assets.json"),
        );
        const requests = calls.length;
        const second = await loadWorkspace(
            fixture("workspace-remote-assets.json"),
        );

        assert.equal(calls.length, requests, "the second load downloaded");
        // The first load's inlining left the shared theme as it was.
        assert.deepEqual(iconsByTag(second), iconsByTag(first));
        assert.ok(iconsByTag(second).Named.startsWith("data:image/png"));
    });
});

test("a failed download fails again at once on the next load, and warns once", async () => {
    const routes = {
        ...ICON_THEME,
        "https://example.test/themes/one/named.png": new Error(
            "getaddrinfo ENOTFOUND example.test",
        ),
    };
    const { text } = await captured(process.stderr, () =>
        withFetch(routes, async (calls) => {
            await loadWorkspace(fixture("workspace-remote-assets.json"));
            const requests = calls.length;
            const again = await loadWorkspace(
                fixture("workspace-remote-assets.json"),
            );

            assert.equal(calls.length, requests, "the failure was retried");
            assert.equal(
                iconsByTag(again).Named,
                "https://example.test/themes/one/named.png",
            );
        }),
    );

    assert.equal(
        text.match(
            /could not inline https:\/\/example\.test\/themes\/one\/named\.png/g,
        )?.length,
        1,
    );
});

test("a failed download runs again once the retry window passes", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: 0 });
    let fail = true;
    const routes = {
        ...ICON_THEME,
        "https://example.test/themes/one/named.png": () =>
            fail ? new Error("socket hang up") : { body: PNG },
    };
    await captured(process.stderr, () =>
        withFetch(routes, async () => {
            await loadWorkspace(fixture("workspace-remote-assets.json"));
            fail = false;
            t.mock.timers.tick(RETRY_FAILED_MS - 1);
            const early = await loadWorkspace(
                fixture("workspace-remote-assets.json"),
            );
            assert.ok(!iconsByTag(early).Named.startsWith("data:"));

            t.mock.timers.tick(1);
            const late = await loadWorkspace(
                fixture("workspace-remote-assets.json"),
            );
            assert.ok(iconsByTag(late).Named.startsWith("data:image/png"));
        }),
    );
});

test("a download that answers too slowly gives up, names the wait and keeps the URL", async () => {
    const routes = {
        ...ICON_THEME,
        "https://example.test/themes/one/named.png": (_href, init) => {
            assert.ok(init.signal instanceof AbortSignal, "no time limit");
            // What fetch rejects with once `AbortSignal.timeout` fires.
            return Object.assign(new Error("aborted"), {
                name: "TimeoutError",
            });
        },
    };
    const { value: workspace, text } = await captured(process.stderr, () =>
        withFetch(routes, () =>
            loadWorkspace(fixture("workspace-remote-assets.json")),
        ),
    );

    assert.match(
        text,
        new RegExp(
            `named\\.png took longer than ${DOWNLOAD_TIMEOUT_MS / 1000}s to answer`,
        ),
    );
    assert.equal(
        iconsByTag(workspace).Named,
        "https://example.test/themes/one/named.png",
    );
});

test("a theme's icons download a few at a time, not all at once", async () => {
    const icons = Array.from({ length: 40 }, (_, at) => `icon-${at}.png`);
    let running = 0;
    let most = 0;
    const slowPng = async () => {
        running += 1;
        most = Math.max(most, running);
        await new Promise((done) => setTimeout(done, 5));
        running -= 1;
        return { body: PNG };
    };
    await withFetch(
        {
            "https://example.test/themes/one/theme.json": {
                body: {
                    elements: icons.map((icon) => ({ tag: icon, icon })),
                },
            },
            "https://example.test/themes/two/theme.json": {
                body: { elements: [] },
            },
            default: slowPng,
        },
        async () => {
            const workspace = JSON.parse(
                await readFile(fixture("workspace-remote-assets.json"), "utf8"),
            );
            workspace.model.softwareSystems[0].tags += `,${icons.join(",")}`;
            await prepareWorkspace(workspace);
            const inlined = Object.values(iconsByTag(workspace)).filter(
                (icon) => icon.startsWith("data:image/png"),
            );

            assert.equal(inlined.length, icons.length + 2);
            assert.ok(most > 1, "the downloads ran one by one");
            assert.ok(most <= 16, `${most} downloads ran at once`);
        },
    );
});

test("a filtered view whose base is filtered is refused, naming both views", async () => {
    await withTempDir(async (dir) => {
        const path = join(dir, "filtered.json");
        await writeFile(
            path,
            JSON.stringify({
                views: {
                    containerViews: [{ key: "Containers" }],
                    filteredViews: [
                        { key: "First", baseViewKey: "Containers" },
                        { key: "Second", baseViewKey: "First" },
                    ],
                },
            }),
        );

        await assert.rejects(loadWorkspace(path), {
            message:
                'Filtered view "Second" has filtered view "First" as its base; the base of a filtered view must not be filtered.',
        });
    });
});

test("a filtered view of a plain view, or of a missing one, is accepted", async () => {
    await withTempDir(async (dir) => {
        const path = join(dir, "filtered.json");
        await writeFile(
            path,
            JSON.stringify({
                views: {
                    containerViews: [{ key: "Containers" }],
                    filteredViews: [
                        { key: "First", baseViewKey: "Containers" },
                        { key: "BaseMissing", baseViewKey: "Nowhere" },
                    ],
                },
            }),
        );

        const workspace = await loadWorkspace(path);
        assert.equal(workspace.views.filteredViews.length, 2);
    });
});

test("a workspace's branding block comes back as written", async () => {
    const path = fixture("workspace.json");
    const written = JSON.parse(await readFile(path, "utf8"));
    const workspace = await loadWorkspace(path);
    assert.deepEqual(
        workspace.views.configuration.branding,
        written.views.configuration.branding,
    );
});

/* ------------------------------------------------------------ known defects */

test("a workspace with no views comes back un-normalized", async () => {
    // Pins a defect: `workspace.views ?? {}` binds a fresh object, so the
    // workspace never gets normalized. The page normalizes it again on load.
    await withTempDir(async (dir) => {
        const path = join(dir, "no-views.json");
        await writeFile(path, JSON.stringify({ name: "No Views" }));

        const workspace = await loadWorkspace(path);

        assert.equal(
            workspace.views,
            undefined,
            "if this now exists, scripts/assets.js:279 has been fixed — invert the assertion",
        );
    });
});

test("a cached font file keeps the name its URL gives, when that name is safe", () => {
    assert.equal(
        cacheFileName("https://fonts.gstatic.com/s/inter/v20/UcCo3Fwr.woff2"),
        "UcCo3Fwr.woff2",
    );
    assert.equal(
        cacheFileName(
            "https://fonts.gstatic.com/s/inter/v20/UcCo3Fwr.woff2",
            ".woff2",
        ),
        "UcCo3Fwr",
    );
});

test("a cached font file never takes a name that leaves its entry", () => {
    for (const url of [
        "https://fonts.gstatic.com/..",
        "https://fonts.gstatic.com/s/%2E%2E",
        "https://fonts.gstatic.com/s/.hidden.woff2",
        "https://fonts.gstatic.com/s/a%2Fb.woff2",
        "https://fonts.gstatic.com/",
    ]) {
        const name = cacheFileName(url);
        assert.match(name, /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/, url);
        assert.equal(basename(name), name, url);
    }
    assert.equal(
        cacheFileName("https://fonts.gstatic.com/.."),
        cacheFileName("https://fonts.gstatic.com/.."),
    );
});

test("two writes of one cache file at once both land whole", async () => {
    const { mkdtemp, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const dir = await mkdtemp(join(tmpdir(), "renderizr-cache-"));
    try {
        const path = join(dir, "fonts", "face.ttf");
        await Promise.all([
            writeCached(path, Buffer.from("first")),
            writeCached(path, Buffer.from("second")),
        ]);
        assert.match((await readFile(path)).toString(), /^(first|second)$/);
        assert.deepEqual(await readdir(join(dir, "fonts")), ["face.ttf"]);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});
