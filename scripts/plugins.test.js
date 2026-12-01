import assert from "node:assert/strict";
import { test } from "node:test";
import {
    branding,
    pageSet,
    setModule,
    singleFile,
    workspaceModule,
} from "./plugins.js";

/**
 * A stand-in for the Rollup plugin context: `generateBundle` only ever calls
 * `emitFile` and `error` on it.
 */
function pluginContext() {
    const emitted = [];
    const errors = [];

    return {
        emitted,
        errors,
        emitFile(file) {
            emitted.push(file);
        },
        error(message) {
            errors.push(message);
            throw new Error(message);
        },
    };
}

/** The shape Vite hands `generateBundle` for a build of this app. */
const makeBundle = ({
    code = 'console.log("app");',
    css = "body{color:red}",
    html,
} = {}) => ({
    "assets/index-Abc123.js": {
        type: "chunk",
        fileName: "assets/index-Abc123.js",
        code,
    },
    "assets/style-Def456.css": {
        type: "asset",
        fileName: "assets/style-Def456.css",
        source: css,
    },
    "index.html": {
        type: "asset",
        fileName: "index.html",
        source:
            html ??
            `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.png" />
    <title>Fixture | Structurizr</title>
    <script>document.documentElement.dataset.theme = "light";</script>
    <link rel="modulepreload" crossorigin href="/assets/chunk-Ghi789.js" />
    <script type="module" crossorigin src="/assets/index-Abc123.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/style-Def456.css" />
  </head>
  <body>
    <div id="app"></div>
  </body>
</html>
`,
    },
});

const runSingleFile = (bundle) => {
    const context = pluginContext();
    singleFile().generateBundle.call(context, {}, bundle);
    return context;
};

/* -------------------------------------------------------- branding plugin */

test("branding injects nothing when no font was embedded", () => {
    const plugin = branding({ font: null });

    assert.equal(plugin.name, "renderizr:branding");
    assert.equal(plugin.transformIndexHtml.order, "pre");

    const result = plugin.transformIndexHtml.handler("<html></html>");
    assert.equal(result.html, "<html></html>");
    assert.deepEqual(result.tags, []);
});

test("branding injects the font faces into the head before first paint", () => {
    const css =
        "@font-face{font-family:'Inter';src:url(data:font/woff2;base64,AA)}";
    const { tags } = branding({
        font: { family: "Inter", css },
    }).transformIndexHtml.handler("<html></html>");

    assert.deepEqual(tags, [{ tag: "style", children: css, injectTo: "head" }]);
});

test("branding sets the primary color over both color schemes", () => {
    const { tags } = branding({
        font: null,
        primaryColor: "#e4572e",
    }).transformIndexHtml.handler("<html></html>");

    assert.deepEqual(tags, [
        {
            tag: "style",
            children:
                "html:root, html:root[data-theme] { --color-primary: #e4572e; }",
            injectTo: "head",
        },
    ]);
});

/* ----------------------------------------------------- single-file plugin */

test("the single-file plugin runs after everything else", () => {
    const plugin = singleFile();
    assert.equal(plugin.name, "renderizr:single-file");
    assert.equal(plugin.enforce, "post");
});

test("every chunk and stylesheet is folded into the document and removed", () => {
    const bundle = makeBundle();
    runSingleFile(bundle);

    assert.deepEqual(Object.keys(bundle).sort(), ["index.html"]);

    const html = String(bundle["index.html"].source);
    assert.ok(html.includes("<style>body{color:red}</style>"));
    assert.ok(
        html.includes('<script type="module">console.log("app");</script>'),
    );
    assert.ok(!/<script[^>]*\ssrc=/.test(html), "an external script survived");
    assert.ok(
        !/<link[^>]*\sstylesheet/.test(html),
        "an external stylesheet survived",
    );
});

test("the modulepreload and favicon links are dropped", () => {
    const bundle = makeBundle();
    runSingleFile(bundle);

    const html = String(bundle["index.html"].source);
    assert.ok(!html.includes("modulepreload"));
    assert.ok(!html.includes('rel="icon"'));
    assert.ok(!html.includes("favicon.png"));
});

test("Vite's preload marker is neutralized rather than left dangling", () => {
    const bundle = makeBundle({
        code: "const m = __VITE_PRELOAD__; export default __VITE_PRELOAD__;",
    });
    runSingleFile(bundle);

    const html = String(bundle["index.html"].source);
    assert.ok(!html.includes("__VITE_PRELOAD__"));
    assert.equal((html.match(/void 0/g) ?? []).length, 2);
});

test("Vite 8.4's hashed preload marker is neutralized whole", () => {
    // Vite 8.4 appends a 32-digit hex id to the marker. Left behind, the id
    // sticks to `void 0` (`void 0fbceaeb…`) and the chunk no longer parses.
    const bundle = makeBundle({
        code: 'import("./docs.js").then(() => __VITE_PRELOAD__fbceaeb420aa49ca8ce0f2e1a4b1c2d3);',
    });
    runSingleFile(bundle);

    const html = String(bundle["index.html"].source);
    assert.ok(!html.includes("__VITE_PRELOAD__"));
    assert.ok(!html.includes("fbceaeb420"));
    assert.ok(html.includes("then(() => void 0)"));
});

test("$& and friends in minified vendor code are not read as substitutions", () => {
    // A literal `$&` in a replacement string splices the whole match back in;
    // getting this wrong produces a plausible-looking file with the bundle
    // spliced into itself.
    const code = 'const patterns = ["$&", "$\'", "$`", "$1", "$$"];';
    const bundle = makeBundle({ code, css: 'a::after{content:"$&"}' });
    runSingleFile(bundle);

    const html = String(bundle["index.html"].source);
    assert.ok(html.includes(code), "the chunk code was rewritten");
    assert.ok(html.includes('a::after{content:"$&"}'));
});

test("blank lines leave the page's markup and stay in the inlined code", () => {
    // esbuild writes documentation and decisions as template literals with
    // real line breaks, so a blank line in the code is a Markdown paragraph
    // break and has to survive.
    const code = "const section = `First paragraph.\n\nSecond paragraph.`;";
    const css = "a{color:red}\n\nb{color:blue}";
    const bundle = makeBundle({ code, css });
    runSingleFile(bundle);

    const html = String(bundle["index.html"].source);
    assert.ok(html.includes(code), "the inlined code lost its blank line");
    assert.ok(html.includes(css), "the inlined stylesheet was rewritten");

    const markup = html.replace(code, "").replace(css, "");
    assert.doesNotMatch(
        markup,
        /\n\s*\n/,
        "the dropped links left blank lines in the markup",
    );
});

test("a reference the bundle does not contain is left alone", () => {
    const bundle = makeBundle({
        html: `<html><head>
<script type="module" crossorigin src="https://cdn.example.test/other.js"></script>
<link rel="stylesheet" href="/assets/style-Def456.css" />
</head><body><div id="app"></div></body></html>`,
    });
    runSingleFile(bundle);

    const html = String(bundle["index.html"].source);
    assert.ok(html.includes('src="https://cdn.example.test/other.js"'));
    assert.ok(html.includes("<style>body{color:red}</style>"));
});

test("the single file is the one file the plugin leaves", () => {
    const bundle = makeBundle();
    const context = runSingleFile(bundle);

    assert.deepEqual(Object.keys(bundle), ["index.html"]);
    assert.deepEqual(context.emitted, []);
});

test("html files in the bundle are never inlined into themselves", () => {
    const bundle = makeBundle();
    bundle["nested/other.html"] = {
        type: "asset",
        fileName: "nested/other.html",
        source: "<html><body>other</body></html>",
    };

    const context = runSingleFile(bundle);

    assert.ok("nested/other.html" in bundle, "a second html file was deleted");
    assert.equal(
        String(bundle["nested/other.html"].source),
        "<html><body>other</body></html>",
    );
    assert.deepEqual(context.emitted, []);
});

/* ------------------------------------------------------------- set module */

const INTER = {
    family: "Inter",
    css: "@font-face{font-family:'Inter'}",
    metrics: { ascent: 0.96875, descent: 0.2412109375 },
    faces: [{ file: "/cache/inter-400.ttf" }],
};
const LORA = {
    family: "Lora",
    css: "@font-face{font-family:'Lora'}",
    metrics: { ascent: 1.006, descent: 0.274 },
    faces: [{ file: "/cache/lora-400.ttf" }],
};

/** A set as `loadSet` gives it, and its branding as `loadSetBranding` does. */
const SET = {
    landscape: {
        workspace: { name: "Acme" },
        crossings: [{ element: "1", slug: "orders", via: "name" }],
    },
    workspaces: [
        {
            slug: "orders",
            workspace: { name: "Orders" },
            crossings: [],
        },
        {
            slug: "payments",
            workspace: { name: "Payments" },
            crossings: [{ element: "7", slug: "orders", via: "name" }],
            documents: {
                scope: "payments",
                documentation: true,
                decisions: false,
            },
        },
    ],
};
const SET_BRANDING = {
    landscape: { logo: null, font: INTER, primaryColor: "#111" },
    workspaces: [
        { logo: null, font: INTER, primaryColor: "#111" },
        {
            logo: { src: "data:image/png;base64,AA", alt: "Payments" },
            font: LORA,
            primaryColor: "#222",
        },
    ],
};

/**
 * What the page's set module exports, evaluated: `setModule`'s source has
 * only `export const` lines of JSON.
 */
const setModuleExports = (plugin) => {
    const source = plugin.load(plugin.resolveId("virtual:renderizr/set"));
    return Object.fromEntries(
        source
            .split("\n")
            .filter(Boolean)
            .map((line) => {
                const [, name, json] = line.match(
                    /^export const (\w+) = (.*);$/,
                );
                return [name, JSON.parse(json)];
            }),
    );
};

/** What `plugin` writes into a multi-file build, by file name. */
const emittedBy = (plugin) => {
    const context = pluginContext();
    plugin.generateBundle?.call(context, {}, {});
    return Object.fromEntries(
        context.emitted.map((file) => [file.fileName, file.source]),
    );
};

test("each workspace's payload holds its workspace, branding and crossings, without a font the landscape already embeds", () => {
    const { crossings, workspaces } = pageSet(SET, SET_BRANDING);
    assert.deepEqual(crossings, SET.landscape.crossings);
    assert.deepEqual(
        workspaces.map(({ slug }) => slug),
        ["orders", "payments"],
    );
    const [orders, payments] = workspaces.map(({ payload }) => payload);
    assert.deepEqual(orders.workspace, { name: "Orders" });
    assert.deepEqual(orders.branding, {
        logo: null,
        font: { family: "Inter", css: null, metrics: INTER.metrics },
        primaryColor: "#111",
    });
    // Its hhea metrics go with the font; the CLI's static faces stay behind.
    assert.deepEqual(payments.branding.font, {
        family: "Lora",
        css: LORA.css,
        metrics: LORA.metrics,
    });
    assert.equal(payments.branding.logo.alt, "Payments");
    assert.deepEqual(payments.crossings, SET.workspaces[1].crossings);
});

test("a lone workspace's set module names no other workspace and inlines nothing", () => {
    const plugin = setModule(
        pageSet(
            { landscape: SET.landscape, workspaces: [] },
            {
                landscape: SET_BRANDING.landscape,
                workspaces: [],
            },
        ),
    );
    const { workspaces, inlined } = setModuleExports(plugin);
    assert.deepEqual(workspaces, []);
    assert.equal(inlined, null);
    assert.deepEqual(emittedBy(plugin), {});
});

test("a multi-file build writes one JSON file per workspace, named after its slug, and the page names them", () => {
    const plugin = setModule(pageSet(SET, SET_BRANDING));
    const { crossings, workspaces, inlined } = setModuleExports(plugin);
    assert.deepEqual(crossings, SET.landscape.crossings);
    // Each names what its software system carries as a documentation
    // scope, when it carries anything, for the landscape to offer.
    assert.deepEqual(workspaces, [
        { slug: "orders", name: "Orders" },
        {
            slug: "payments",
            name: "Payments",
            documents: SET.workspaces[1].documents,
        },
    ]);
    assert.equal(inlined, null);

    const files = emittedBy(plugin);
    assert.deepEqual(Object.keys(files), ["orders.json", "payments.json"]);
    const payments = JSON.parse(files["payments.json"]);
    assert.equal(payments.workspace.name, "Payments");
    assert.equal(payments.branding.primaryColor, "#222");
});

test("--single-file inlines every workspace into the page and writes no other file", () => {
    const plugin = setModule({ ...pageSet(SET, SET_BRANDING), inline: true });
    const { inlined } = setModuleExports(plugin);
    assert.deepEqual(Object.keys(inlined), ["orders", "payments"]);
    assert.equal(inlined.orders.workspace.name, "Orders");
    assert.deepEqual(emittedBy(plugin), {});
});

test("a set given as a function is read again on every load, as the dev server's reloads need", () => {
    let current = pageSet(SET, SET_BRANDING);
    const plugin = setModule(() => current);
    assert.equal(setModuleExports(plugin).workspaces.length, 2);
    current = { ...current, workspaces: current.workspaces.slice(0, 1) };
    assert.deepEqual(
        setModuleExports(plugin).workspaces.map(({ slug }) => slug),
        ["orders"],
    );
});

test("a workspace given as a function is read again on every load, with its error", () => {
    let current = { workspace: { name: "Before" }, error: null };
    const plugin = workspaceModule(
        () => current.workspace,
        () => current.error,
    );
    const load = () =>
        plugin.load(plugin.resolveId("virtual:renderizr/workspace"));
    assert.match(load(), /"name":"Before"/);
    current = { workspace: { name: "After" }, error: { message: "Nope" } };
    assert.match(load(), /"name":"After"/);
    assert.match(load(), /export const error = \{"message":"Nope"\};/);
});
