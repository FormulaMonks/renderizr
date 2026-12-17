/** The one Vite config the build, the dev server and edit mode share. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ARTIFACT_OUTPUT, artifact as artifactPlugins } from "./artifact.js";
import {
    branding as brandingPlugin,
    NO_BRANDING,
    setModule,
    singleFile,
    workspaceModule,
} from "./plugins.js";
import { shortLines } from "./short-lines.js";

const root = fileURLToPath(new URL("..", import.meta.url));

/**
 * Sends every React import to Preact's compatibility layer (ADR 28). Anchored,
 * so `@xyflow/react` and `react-flow` keep their own packages.
 */
const PREACT_ALIASES = [
    { find: /^react$/, replacement: "preact/compat" },
    { find: /^react-dom$/, replacement: "preact/compat" },
    { find: /^react-dom\/client$/, replacement: "preact/compat/client" },
    { find: /^react\/jsx-runtime$/, replacement: "preact/compat/jsx-runtime" },
    {
        find: /^react\/jsx-dev-runtime$/,
        replacement: "preact/compat/jsx-dev-runtime",
    },
];

/** A missing or unreadable manifest is a footer without a version, never a failed build. */
export const version = (() => {
    try {
        const manifest = readFileSync(resolve(root, "package.json"), "utf8");
        return JSON.parse(manifest).version ?? null;
    } catch {
        return null;
    }
})();

/**
 * `editMode` and `devSet` serve the workspace from disk, so only they bring in edit-mode code (ADR 15, spec 264).
 * `set` is the rest of a set (ADR 26); `output` is `"site"`, `"single-file"` or `"artifact"`.
 */
export function createConfig({
    workspace,
    branding = NO_BRANDING,
    set = null,
    output = "site",
    out = "structurizr-output",
    base = "",
    engineReport = false,
    mode = "build",
    editMode = null,
    devSet = null,
}) {
    const outDir = resolve(process.cwd(), out);
    const { logo, font, primaryColor } = branding;
    const buildDate = new Date().toISOString();
    const asSingleFile = output === "single-file";
    const artifact = output === "artifact";
    // Under `--artifact` only the payloads and the manifest hold these.
    const blankedUnderArtifact = (value) =>
        JSON.stringify(artifact ? null : value);

    return {
        root,
        base: artifact ? "" : base,
        // Loading vite.config.ts too would re-parse argv in dev-server mode.
        ...(mode === "build" || editMode ? { configFile: false } : {}),
        publicDir: asSingleFile || artifact ? false : resolve(root, "public"),
        plugins: [
            // First, before the plugins that fold the output into the page
            // or the artifact's folder: Vite runs `post` plugins in order.
            ...(mode === "build" ? [shortLines()] : []),
            // Under `--artifact`, the shell links the font faces in
            // `branding.css` rather than holding them.
            brandingPlugin({ font: artifact ? null : font, primaryColor }),
            ...(devSet ??
                (artifact
                    ? artifactPlugins({
                          workspace,
                          branding,
                          set,
                          version,
                          buildDate,
                      })
                    : [
                          editMode ?? workspaceModule(workspace),
                          setModule({ ...set, inline: asSingleFile }),
                      ])),
            ...(asSingleFile ? [singleFile()] : []),
        ],
        build: {
            target: "esnext",
            outDir,
            cssCodeSplit: false,
            emptyOutDir: true,
            modulePreload: false,
            chunkSizeWarningLimit: 2048,
            assetsInlineLimit:
                asSingleFile || artifact ? Number.MAX_SAFE_INTEGER : undefined,
            // `shortLines` minifies the scripts itself, to keep their lines
            // short (spec 296), and the stylesheet with them.
            minify: false,
            cssMinify: false,
            rolldownOptions: {
                output: asSingleFile
                    ? { codeSplitting: false }
                    : artifact
                      ? ARTIFACT_OUTPUT
                      : {},
            },
        },
        resolve: {
            alias: PREACT_ALIASES,
            // pnpm gives React Flow no `preact` of its own; resolving it from
            // the package root also keeps the page to one copy of Preact.
            dedupe: ["preact"],
        },
        oxc: { jsx: { runtime: "automatic" } },
        // Under `npx`, Vite never pre-bundles the JSX runtime Oxc injects and ships a second Preact.
        // Without `entries`, a cold dev server scans the built `structurizr-output/index.html` and fails.
        optimizeDeps: {
            include: ["preact/compat/jsx-dev-runtime"],
            entries: ["index.html"],
        },
        define: {
            __RENDERIZR_LOGO__: blankedUnderArtifact(logo),
            __RENDERIZR_FONT__: blankedUnderArtifact(font ? font.family : null),
            // The font's `hhea` ascent and descent, which the page sets the
            // export's text on in place of the canvas's rounded ones.
            __RENDERIZR_FONT_METRICS__: blankedUnderArtifact(
                font?.metrics ?? null,
            ),
            __RENDERIZR_VERSION__: JSON.stringify(version),
            __RENDERIZR_BUILD_DATE__: blankedUnderArtifact(buildDate),
            // A silent Mermaid source fills its nodes with it, and export
            // needs it as a literal rather than the stylesheet's variable.
            __RENDERIZR_PRIMARY_COLOR__: blankedUnderArtifact(primaryColor),
            // The engine's geometry report, for the acceptance harness only
            // (spec 15.1); `false` compiles the writer out of the bundle.
            __RENDERIZR_ENGINE_REPORT__: JSON.stringify(engineReport),
            __RENDERIZR_EDIT_MODE__: JSON.stringify(Boolean(editMode)),
        },
        ...(mode === "serve" ? { server: { open: false } } : {}),
    };
}
