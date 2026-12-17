/**
 * The acceptance set (spec 15.3) and how the harness builds each workspace in it (ADR 11).
 * Builds run offline: remote themes come from committed copies, and `fetch` is poisoned.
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
        // Separations at 100 instead of 300 crowd boundaries unless the
        // engine makes room for them (spec 7.1, 8).
        name: "Big Bank plc (tight)",
        source: join(REPO_ROOT, "test/__fixtures__/big-bank-plc-tight.json"),
    },
    {
        name: "Renderizr",
        source: join(REPO_ROOT, "architecture/workspace.json"),
    },
    {
        name: "Edge routing",
        source: join(REPO_ROOT, "test/__fixtures__/edge-routing.json"),
    },
    {
        // Spec 7.2.
        name: "Unplaced elements",
        source: join(REPO_ROOT, "test/__fixtures__/unplaced-elements.json"),
    },
    {
        // Spec 12.
        name: "View types",
        source: join(REPO_ROOT, "test/__fixtures__/view-types.json"),
    },
    {
        // Spec 11.
        name: "Animation",
        source: join(REPO_ROOT, "test/__fixtures__/animation.json"),
    },
    {
        // The other Big Bank lays every view out automatically, so stored
        // layouts went undrawn (#72).
        name: "Big Bank plc (stored layout)",
        source: join(REPO_ROOT, "test/__fixtures__/big-bank-plc-stored.json"),
    },
    {
        // Spec 6.1, 9.2 and 10.9.
        name: "Activation targets",
        source: join(REPO_ROOT, "test/__fixtures__/activation-targets.json"),
    },
    {
        // Spec 15.2 gives it 5 s, but slow CI runners took up to 5.9 s; 8 s
        // still fails the 10.6 s network simplex took before ADR 14.
        name: "Large landscape",
        source: join(REPO_ROOT, "test/__fixtures__/large-landscape.json"),
        readyWithinMs: 8000,
    },
    {
        // The purpose-built workspace of spec 15.3; export.js merges its
        // workspace.dsl into this workspace.json.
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

/** The workspaces the build refuses (spec 13), each with its message. */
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

const THEMES = join(REPO_ROOT, "test/__fixtures__/themes");

/**
 * Copied verbatim from structurizr/themes at 3bfd26c, with the icons `amazon-web-services.json`
 * uses; the provider fixtures' `refs/heads/master` URL stays unmapped.
 */
const THEME_COPIES = new Map([
    [
        "https://raw.githubusercontent.com/structurizr/themes/master/amazon-web-services-2020.04.30/theme.json",
        {
            theme: join(THEMES, "amazon-web-services-2020.04.30/theme.json"),
            icons: join(THEMES, "amazon-web-services-2020.04.30"),
        },
    ],
]);

function localTheme(entry, source) {
    if (/^[a-z][a-z\d+.-]*:/i.test(entry)) return null;
    const theme = resolve(dirname(source), entry);
    return { theme, icons: dirname(theme) };
}

const ICON_TYPES = { ".png": "image/png", ".svg": "image/svg+xml" };

/** Inlined for the contact sheet (spec 15.2); an icon with no copy is dropped. */
function withCopiedIcon({ icon, ...style }, icons) {
    const file = icon && join(icons, icon);
    const type = file && ICON_TYPES[extname(file)];
    if (!type || !existsSync(file)) return style;
    const data = readFileSync(file).toString("base64");
    return { ...style, icon: `data:${type};base64,${data}` };
}

/**
 * Folds each remote theme in from its committed copy, as `loadWorkspace` does
 * with one it fetched, and drops `renderizr.*` branding properties.
 */
export function prepareWorkspace(entry) {
    const workspace = JSON.parse(readFileSync(entry.source, "utf-8"));
    readMermaidDiagrams(workspace);

    // Branding would fetch a font from Google Fonts.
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

/** All but filtered views' bases, which the page hides, as Structurizr does. */
export function viewKeys(workspace) {
    const all = Object.entries(workspace.views ?? {}).flatMap(
        ([kind, views]) =>
            kind === "configuration" || !Array.isArray(views) ? [] : views,
    );
    const bases = new Set(all.map((view) => view.baseViewKey).filter(Boolean));
    return all.map((view) => view.key).filter((key) => !bases.has(key));
}

const OFFLINE = {
    NODE_OPTIONS: [
        process.env.NODE_OPTIONS,
        `--import ${pathToFileURL(fixture("no-network.js")).href}`,
    ]
        .filter(Boolean)
        .join(" "),
};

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

export const viewUrl = (site, key) =>
    `${pathToFileURL(join(site, "index.html")).href}#/?page=diagrams&view=${encodeURIComponent(key)}`;

export const BROWSERS = 4;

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
