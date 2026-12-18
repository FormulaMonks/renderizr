/**
 * The hosted OpenShift and self-hosted themes (ADR 33, ADR 34): their tags,
 * their inline icons and the fixtures that name them.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadWorkspace } from "../scripts/assets.js";
import { packagedTheme, THEMES } from "../scripts/themes.js";
import { withFetch, withTempDir } from "../scripts/__fixtures__/helpers.js";
import { importSrc, srcTest as test } from "./support/ts.js";

const { boundaryStyleOf, providerStyleOf } = await importSrc(
    "engine/react-flow/provider-style",
);

/** The JSON file at `path`, relative to the repository root. */
const readJson = (path) =>
    JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));

/** The URL of the hosted theme `name` at the release tag the fixtures name. */
const hosted = (name) =>
    `https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/${name}.json`;

/** The tags each provider theme styles, in the order it lists them. */
const PROVIDER_THEMES = {
    openshift: [
        "OpenShift - Build Config",
        "OpenShift - Cluster",
        "OpenShift - Image Stream",
        "OpenShift - Operator",
        "OpenShift - Route",
    ],
    "self-hosted": [
        "Self-hosted - Data Center",
        "Self-hosted - Firewall",
        "Self-hosted - Load Balancer",
        "Self-hosted - Office",
        "Self-hosted - Router",
        "Self-hosted - Server",
        "Self-hosted - Storage",
        "Self-hosted - Switch",
        "Self-hosted - Virtual Machine",
    ],
};

/** The markup of an SVG data URI, or `undefined` for anything else. */
function svgOf(uri) {
    const match = /^data:image\/svg\+xml(;base64)?,(.*)$/s.exec(uri);
    if (!match) return undefined;
    return match[1]
        ? Buffer.from(match[2], "base64").toString("utf8")
        : decodeURIComponent(match[2]);
}

/** A deployment node tagged `tag`, as the catalogs match it. */
const node = (tag) => ({
    id: "1",
    type: "DeploymentNode",
    name: "Node",
    tags: `Element,Deployment Node,${tag}`,
});

test("renderizr hosts the OpenShift and self-hosted themes", () => {
    for (const name of Object.keys(PROVIDER_THEMES)) {
        assert.ok(THEMES.includes(name), `${name} is no hosted theme`);
        assert.ok(packagedTheme(hosted(name)), `${name} reads the network`);
    }
});

test("each provider theme styles its provider's tags, each with an icon", () => {
    for (const [name, tags] of Object.entries(PROVIDER_THEMES)) {
        const theme = readJson(`themes/${name}.json`);
        assert.equal(typeof theme.name, "string", `${name} has no name`);
        assert.deepEqual(
            theme.elements.map((style) => style.tag),
            tags,
            `${name} styles other tags`,
        );
        for (const style of theme.elements) {
            assert.deepEqual(
                Object.keys(style),
                ["tag", "icon"],
                `${name} sets more than an icon for ${style.tag}`,
            );
        }
    }
});

test("every provider theme icon is an inline SVG, so the build needs no network", () => {
    for (const name of Object.keys(PROVIDER_THEMES)) {
        for (const { tag, icon } of readJson(`themes/${name}.json`).elements) {
            const svg = svgOf(icon);
            assert.ok(svg, `${name} names ${tag}'s icon by URL`);
            assert.match(svg, /^<svg[\s>]/, `${tag}'s icon is no SVG`);
        }
    }
});

test("the self-hosted theme's Server and Virtual Machine are service tags", () => {
    const provider = providerStyleOf({
        type: "Deployment",
        view: { properties: { "renderizr.style": "self-hosted" } },
    });
    // A tag that names no boundary style takes the fallback boundary style.
    const service = boundaryStyleOf(provider, node("Self-hosted - Anything"));
    for (const tag of [
        "Self-hosted - Server",
        "Self-hosted - Virtual Machine",
    ]) {
        assert.deepEqual(boundaryStyleOf(provider, node(tag)), service, tag);
    }
    for (const tag of ["Self-hosted - Data Center", "Self-hosted - Office"]) {
        assert.notDeepEqual(boundaryStyleOf(provider, node(tag)), service, tag);
    }
});

test("a provider theme folds in from the package with its icons and no request", async () => {
    await withTempDir(async (dir) => {
        const path = join(dir, "workspace.json");
        await writeFile(
            path,
            JSON.stringify({
                name: "Themed",
                model: {
                    softwareSystems: [
                        {
                            id: "1",
                            tags: [
                                ...readJson("themes/openshift.json").elements,
                                ...readJson("themes/self-hosted.json").elements,
                            ]
                                .map((style) => style.tag)
                                .join(","),
                        },
                    ],
                },
                views: {
                    configuration: {
                        themes: [hosted("openshift"), hosted("self-hosted")],
                    },
                },
            }),
        );
        await withFetch({}, async (calls) => {
            const workspace = await loadWorkspace(path);
            assert.deepEqual(calls, [], "the build reached the network");
            const { elements } = workspace.views.configuration.styles;
            assert.deepEqual(
                elements.map(({ tag, icon }) => ({ tag, icon })),
                [
                    ...readJson("themes/openshift.json").elements,
                    ...readJson("themes/self-hosted.json").elements,
                ],
                "the icons differ from the packaged themes'",
            );
        });
    });
});

test("the OpenShift and self-hosted fixtures take their icons from the hosted themes", () => {
    for (const [name, tags] of Object.entries(PROVIDER_THEMES)) {
        const { configuration } = readJson(
            `test/__fixtures__/${name}-provider-style.json`,
        ).views;
        assert.equal(
            configuration.themes.at(-1),
            hosted(name),
            `the ${name} fixture names no ${name} theme last`,
        );
        const own = (configuration.styles?.elements ?? []).map(
            (style) => style.tag,
        );
        for (const tag of tags) {
            assert.ok(!own.includes(tag), `the ${name} fixture styles ${tag}`);
        }
    }
});

/** Tags the AWS theme must style: services, and boundary tags the aws catalog matches. */
const AWS_TAGS = [
    "Amazon Web Services - Bedrock",
    "Amazon Web Services - Bedrock AgentCore",
    "Amazon Web Services - Lambda",
    "Amazon Web Services - RDS",
    "Amazon Web Services - Simple Storage Service",
    "Amazon Web Services - Region",
    "Amazon Web Services - VPC Virtual private cloud VPC",
    "Amazon Web Services - VPC subnet private",
    "Amazon Web Services - Auto Scaling",
];

test("renderizr hosts the AWS theme, read from the package", () => {
    assert.ok(THEMES.includes("aws-2026-07-31"));
    assert.ok(packagedTheme(hosted("aws-2026-07-31")));
});

test("the AWS theme styles Structurizr's AWS tags and newer services, each with an inline SVG", () => {
    const { elements } = readJson("themes/aws-2026-07-31.json");
    const tags = new Set(elements.map((style) => style.tag));
    for (const tag of AWS_TAGS) assert.ok(tags.has(tag), `no ${tag}`);
    for (const style of elements) {
        assert.ok(style.tag.startsWith("Amazon Web Services - "), style.tag);
        const { tag, icon, colorScheme, ...rest } = style;
        assert.deepEqual(rest, {}, `${tag} sets more than an icon`);
        assert.ok([undefined, "Dark"].includes(colorScheme), tag);
        assert.match(svgOf(icon) ?? "", /<svg[\s>]/, `${tag}'s icon`);
    }
    const light = elements.filter((style) => !style.colorScheme);
    assert.equal(light.length, tags.size, "a tag has two light icons");
});

test("the AWS fixture takes its icons from the hosted theme with no request", async () => {
    const path = fileURLToPath(
        new URL("./__fixtures__/aws-hosted-theme.json", import.meta.url),
    );
    assert.equal(
        readJson(
            "test/__fixtures__/aws-hosted-theme.json",
        ).views.configuration.themes.at(-1),
        hosted("aws-2026-07-31").replace("v3.5.0", "v3.6.0"),
    );
    await withFetch({}, async (calls) => {
        const workspace = await loadWorkspace(path);
        assert.deepEqual(calls, [], "the build reached the network");
        const icons = workspace.views.configuration.styles.elements.filter(
            (style) => style.tag === "Amazon Web Services - Bedrock",
        );
        assert.equal(icons.length, 1);
        assert.match(svgOf(icons[0].icon), /Bedrock/);
    });
});
