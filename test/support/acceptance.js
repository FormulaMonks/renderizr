/**
 * The acceptance set (spec 15.3) and how each workspace in it is built for the
 * harness: `test/acceptance.test.js` checks the React Flow engine's report for
 * every view, and `test/contact-sheet.js` screenshots every view for people
 * to review (ADR 11).
 *
 * Every workspace in the set is committed. Builds run offline: remote
 * themes and their icons come from committed copies, or are dropped, before
 * the CLI sees the workspace, and `fetch` is poisoned in the CLI's process
 * besides.
 */

import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
    fixture,
    REPO_ROOT,
    runCli,
} from "../../scripts/__fixtures__/helpers.js";
import { readMermaidDiagrams } from "../../scripts/mermaid/index.js";
import { packagedTheme } from "../../scripts/themes.js";

/**
 * Every workspace whose views the engine has to draw (spec 15.3): the
 * Structurizr examples, the large landscape, the purpose-built workspace and
 * the fixtures that cover one area of the spec each.
 */
export const ACCEPTANCE_SET = [
    {
        name: "Big Bank plc",
        source: join(REPO_ROOT, "test/__fixtures__/big-bank-plc.json"),
    },
    {
        name: "groups",
        source: join(REPO_ROOT, "test/__fixtures__/groups.json"),
    },
    {
        name: "Amazon Web Services",
        source: join(REPO_ROOT, "test/__fixtures__/amazon-web-services.json"),
    },
    {
        // Big Bank with every view's separations at 100 instead of 300:
        // Dagre never sizes a boundary, so at these separations they crowd
        // each other unless the engine makes room for them (spec 7.1, 8).
        name: "Big Bank plc (tight)",
        source: join(REPO_ROOT, "test/__fixtures__/big-bank-plc-tight.json"),
    },
    {
        name: "Renderizr",
        source: join(REPO_ROOT, "architecture/workspace.json"),
    },
    {
        // One stored-layout view per edge-routing case of spec 10.
        name: "Edge routing",
        source: join(REPO_ROOT, "test/__fixtures__/edge-routing.json"),
    },
    {
        // Stored-layout views with unplaced elements (spec 7.2), each placed
        // beside its neighbors, clear of a foreign boundary, or to the right
        // of the view when every slot is taken.
        name: "Unplaced elements",
        source: join(REPO_ROOT, "test/__fixtures__/unplaced-elements.json"),
    },
    {
        // The filtered, custom and image views of spec 12.
        name: "View types",
        source: join(REPO_ROOT, "test/__fixtures__/view-types.json"),
    },
    {
        // The dynamic and static animations of spec 11.
        name: "Animation",
        source: join(REPO_ROOT, "test/__fixtures__/animation.json"),
    },
    {
        // structurizr/ui's Big Bank, every view with its stored layout: the
        // other Big Bank lays every view out automatically, so the layouts
        // Structurizr's editor saves were never drawn here (#72).
        name: "Big Bank plc (stored layout)",
        source: join(REPO_ROOT, "test/__fixtures__/big-bank-plc-stored.json"),
    },
    {
        // Elements, boundaries and relationships with none, one or several
        // targets and their indicators (spec 6.1, 9.2, 10.9).
        name: "Activation targets",
        source: join(REPO_ROOT, "test/__fixtures__/activation-targets.json"),
    },
    {
        // The large fixture of spec 15.3: 300 elements, 600 relationships and
        // 20 groups in one landscape, laid out automatically and stored,
        // written by `test/support/large-landscape.js`. Spec 15.2 gives it
        // 5 s where an ordinary view has 2 s. The harness allows 8 s: the
        // view paints in about 2 s, but slow CI runners have taken 5.2 s
        // and 5.9 s at best over every timed try, and 8 s still fails the
        // 10.6 s network simplex took before ADR 14.
        name: "Large landscape",
        source: join(REPO_ROOT, "test/__fixtures__/large-landscape.json"),
        readyWithinMs: 8000,
    },
    {
        // The purpose-built workspace of spec 15.3: every shape, icon
        // position, Dark style, opacity, border and routing mode, a filtered
        // and a custom view, the enterprise boundary, a childless deployment
        // node, several targets, parallel orders and an unplaced element.
        // Its workspace.json holds the layout and workspace.dsl the model;
        // export.js merges the DSL into it again.
        name: "Acceptance",
        source: join(REPO_ROOT, "test/__fixtures__/acceptance/workspace.json"),
    },
];

/**
 * Every provider style's fixture (ADR 34), for the contact sheet in both
 * color schemes; the engine report's C4 checks don't apply to them.
 */
export const PROVIDER_SET = [
    "aws",
    "google-cloud",
    "azure",
    "oracle-cloud",
    "kubernetes",
    "openshift",
    "self-hosted",
].map((style) => ({
    name: `Provider style: ${style}`,
    source: join(REPO_ROOT, `test/__fixtures__/${style}-provider-style.json`),
    schemes: ["light", "dark"],
    hostedThemes: true,
}));

/**
 * The workspaces the build refuses (spec 13), each with the message it
 * fails with. `test/acceptance-set.test.js` builds each one.
 */
export const INVALID_SET = [
    {
        name: "Fractional dynamic-view order",
        source: join(REPO_ROOT, "test/__fixtures__/fractional-order.json"),
        message:
            'Dynamic view "SignIn": relationship "API → Database" has order "1.1"; orders must be integers.',
    },
    {
        name: "Filtered view of a filtered view",
        source: join(REPO_ROOT, "test/__fixtures__/filtered-twice.json"),
        message:
            'Filtered view "Twice" has filtered view "NoExternal" as its base; the base of a filtered view must not be filtered.',
    },
];

/** The committed copies of remote themes, beside this repository's fixtures. */
const THEMES = join(REPO_ROOT, "test/__fixtures__/themes");

/**
 * Remote themes with a committed copy, so the build needs no network: the
 * theme itself, and the folder holding the icons its styles name, relative
 * to the theme's URL. A theme committed beside a workspace and named by its
 * path is read the same way, its icons beside it. The AWS theme and its icons
 * are copied verbatim from github.com/structurizr/themes at 3bfd26c, the
 * repository that serves static.structurizr.com. Of its 364 icons, only those
 * of the tags `amazon-web-services.json` uses are committed.
 */
const THEME_COPIES = new Map([
    [
        "https://static.structurizr.com/themes/amazon-web-services-2020.04.30/theme.json",
        {
            theme: join(THEMES, "amazon-web-services-2020.04.30/theme.json"),
            icons: join(THEMES, "amazon-web-services-2020.04.30"),
        },
    ],
]);

/**
 * The theme a workspace at `source` names by its path, `entry`, read against
 * the workspace's folder the way the build reads it; null for a URL.
 */
function localTheme(entry, source) {
    if (/^[a-z][a-z\d+.-]*:/i.test(entry)) return null;
    const theme = resolve(dirname(source), entry);
    return { theme, icons: dirname(theme) };
}

/** The media types of the icon files committed beside theme copies. */
const ICON_TYPES = { ".png": "image/png", ".svg": "image/svg+xml" };

/**
 * `style` with its icon inlined from the theme copy's `icons` folder, the way
 * the contact sheet has to show it (spec 15.2), or without an icon when the
 * folder has no copy of it: no acceptance view uses such a style.
 */
function withCopiedIcon({ icon, ...style }, icons) {
    const file = icon && join(icons, icon);
    const type = file && ICON_TYPES[extname(file)];
    if (!type || !existsSync(file)) return style;
    const data = readFileSync(file).toString("base64");
    return { ...style, icon: `data:${type};base64,${data}` };
}

/**
 * `entry`'s workspace as the harness builds it: each remote theme folded into
 * the styles from its committed copy, the way `loadWorkspace` folds in one it
 * fetched, and dropped when there is no copy. A theme's icons are file names
 * relative to the theme's URL; each is inlined from the copy's icons folder.
 * Image views keep their content: offline, the build warns and keeps a URL,
 * and the engine draws the view as its placeholder. Its `renderizr.*`
 * branding properties are dropped.
 */
export function prepareWorkspace(entry) {
    const workspace = JSON.parse(readFileSync(entry.source, "utf-8"));
    // The build reads each image view's Mermaid diagram the same way.
    readMermaidDiagrams(workspace);

    // Branding would fetch a font from Google Fonts and read a logo beside
    // the source; the harness checks drawing alone.
    for (const name of Object.keys(workspace.properties ?? {}))
        if (name.startsWith("renderizr.")) delete workspace.properties[name];

    const configuration = workspace.views?.configuration;
    const themes = configuration?.themes ?? [];
    if (!themes.length) return workspace;

    configuration.styles ??= {};
    const styles = configuration.styles;
    for (const url of themes) {
        const copy = THEME_COPIES.get(url) ?? localTheme(url, entry.source);
        if (!copy) continue;
        const theme = JSON.parse(readFileSync(copy.theme, "utf-8"));
        styles.elements = [
            ...(theme.elements ?? []).map((style) =>
                withCopiedIcon(style, copy.icons),
            ),
            ...(styles.elements ?? []),
        ];
        styles.relationships = [
            ...(theme.relationships ?? []),
            ...(styles.relationships ?? []),
        ];
    }
    // The build reads Renderizr's hosted themes from the package, offline;
    // only an entry that asks keeps them, so the C4 checks see no theme.
    configuration.themes = entry.hostedThemes
        ? themes.filter((url) => packagedTheme(url))
        : [];
    return workspace;
}

/**
 * Every view key in `workspace` the page can open, in the order the workspace
 * lists them: all but filtered views' bases, which the page hides behind
 * their filtered views, as Structurizr does.
 */
export function viewKeys(workspace) {
    const all = Object.entries(workspace.views ?? {}).flatMap(
        ([kind, views]) =>
            kind === "configuration" || !Array.isArray(views) ? [] : views,
    );
    const bases = new Set(all.map((view) => view.baseViewKey).filter(Boolean));
    return all.map((view) => view.key).filter((key) => !bases.has(key));
}

/**
 * Poison `fetch` inside the CLI so these builds prove they need no network,
 * as `test/e2e.test.js` does.
 */
const OFFLINE = {
    NODE_OPTIONS: [
        process.env.NODE_OPTIONS,
        `--import ${pathToFileURL(fixture("no-network.js")).href}`,
    ]
        .filter(Boolean)
        .join(" "),
};

/**
 * Build `workspace` as a single file into `out`, writing the engine report
 * when `report` is set, and resolve with `out`.
 */
export async function buildForAcceptance(
    workspace,
    out,
    { report = false } = {},
) {
    await mkdir(out, { recursive: true });
    const source = join(out, "workspace.json");
    await writeFile(source, JSON.stringify(workspace));
    const result = await runCli(
        [source, "--out", join(out, "site"), "--single-file"],
        {
            env: {
                ...OFFLINE,
                ...(report ? { RENDERIZR_ENGINE_REPORT: "1" } : {}),
            },
        },
    );
    if (result.code !== 0) {
        throw new Error(
            `building ${workspace.name} failed:\n${result.stdout}\n${result.stderr}`,
        );
    }
    return join(out, "site");
}

/** The URL that opens view `key` of the single file built into `site`. */
export const viewUrl = (site, key) =>
    `${pathToFileURL(join(site, "index.html")).href}#/?page=diagrams&view=${encodeURIComponent(key)}`;

/** How many Chromes run at once where nothing is being timed. */
export const BROWSERS = 4;

/** Run `body` over `items`, at most `limit` at a time, keeping their order. */
export async function mapLimit(items, limit, body) {
    const results = new Array(items.length);
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const at = next++;
            results[at] = await body(items[at], at);
        }
    };
    await Promise.all(
        Array.from({ length: Math.min(limit, items.length) }, worker),
    );
    return results;
}
