import assert from "node:assert/strict";
import { test } from "node:test";
import { ENTRY_FILE, artifact, vendorTest } from "./artifact.js";
import { RESOLVED_SET_MODULE, RESOLVED_WORKSPACE_MODULE } from "./plugins.js";

/** Where `npx` installs Renderizr: inside another `node_modules`. */
const NPX_ROOT =
    "/home/me/.npm/_npx/0123abcd/node_modules/@formula-monks/renderizr";
const REPO_ROOT = "/work/renderizr";
const WINDOWS_ROOT =
    "C:/Users/me/AppData/npm-cache/_npx/0123/node_modules/@formula-monks/renderizr";
/** A dependency `npx` installs beside Renderizr, outside its folder. */
const NPX_PACKAGE =
    "/home/me/.npm/_npx/0123abcd/node_modules/preact/dist/preact.mjs";

/** Whether each module id is vendor code, for Renderizr installed at `root`. */
const CASES = [
    ...[NPX_ROOT, REPO_ROOT].flatMap((root) => [
        { root, id: `${root}/src/main.tsx`, vendor: false },
        {
            root,
            id: `${root}/index.html?html-proxy&index=0.js`,
            vendor: false,
        },
        { root, id: RESOLVED_WORKSPACE_MODULE, vendor: false },
        { root, id: RESOLVED_SET_MODULE, vendor: false },
        {
            root,
            id: `${root}/node_modules/.pnpm/preact@11.1.1/node_modules/preact/dist/preact.mjs`,
            vendor: true,
        },
        { root, id: NPX_PACKAGE, vendor: true },
        { root, id: "\0vite/preload-helper.js", vendor: true },
    ]),
    // Node gives a Windows root with backslashes and a trailing one; Vite
    // gives ids with forward slashes.
    {
        root: `${WINDOWS_ROOT.replaceAll("/", "\\")}\\`,
        id: `${WINDOWS_ROOT}/src/main.tsx`,
        vendor: false,
    },
    {
        root: `${WINDOWS_ROOT.replaceAll("/", "\\")}\\`,
        id: `${WINDOWS_ROOT}/node_modules/preact/dist/preact.mjs`,
        vendor: true,
    },
];

test("only packages and the helpers Vite adds are vendor code, even when Renderizr is installed under node_modules", () => {
    for (const { root, id, vendor } of CASES)
        assert.equal(
            vendorTest(root)(id),
            vendor,
            `${JSON.stringify(id)} under ${root} is${vendor ? " not" : ""} vendor code`,
        );
});

test("an --artifact build with no renderizr.js fails rather than writing a page that loads no code", () => {
    const [, write] = artifact({
        workspace: { name: "Fixture", views: {} },
        branding: {},
        set: undefined,
        version: "0.0.0",
        buildDate: null,
    });
    const bundle = {
        "index.html": {
            type: "asset",
            source: "<html><head></head><body></body></html>",
        },
        "renderizr-vendor.js": { type: "chunk", code: "export {};" },
    };
    const context = {
        error: (message) => {
            throw new Error(message);
        },
        emitFile: () => {},
    };

    assert.throws(
        () => write.generateBundle.call(context, {}, bundle),
        new RegExp(`no ${ENTRY_FILE.replace(".", "\\.")}`),
    );
});
