/**
 * `src/model/view-style.js`: the view property `renderizr.style` a
 * deployment view opts into a provider style with, and the warnings the
 * build, `pnpm dev`, edit mode and `renderizr export` print for it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
    PROVIDER_STYLES,
    parseViewStyle,
    STYLE_PROPERTY,
    viewStyleWarnings,
} from "../src/model/view-style.js";

const VALID =
    "aws, google-cloud, azure, oracle-cloud, kubernetes, openshift and self-hosted";

const workspace = (views) => ({ views });
const deployment = (key, style) => ({
    key,
    environment: "Live",
    ...(style !== undefined && { properties: { [STYLE_PROPERTY]: style } }),
});

test("the property is renderizr.style and names seven provider styles", () => {
    assert.equal(STYLE_PROPERTY, "renderizr.style");
    assert.deepEqual(PROVIDER_STYLES, [
        "aws",
        "google-cloud",
        "azure",
        "oracle-cloud",
        "kubernetes",
        "openshift",
        "self-hosted",
    ]);
});

test("one name is a provider style", () => {
    assert.deepEqual(parseViewStyle("aws"), { names: ["aws"], unknown: [] });
});

test("a comma-separated list keeps its order, with spaces around commas allowed", () => {
    assert.deepEqual(parseViewStyle("aws, kubernetes"), {
        names: ["aws", "kubernetes"],
        unknown: [],
    });
    assert.deepEqual(parseViewStyle(" self-hosted ,aws "), {
        names: ["self-hosted", "aws"],
        unknown: [],
    });
});

test("unknown names stand apart from the names that remain", () => {
    assert.deepEqual(parseViewStyle("aws, gcp, kubernetes, AWS"), {
        names: ["aws", "kubernetes"],
        unknown: ["gcp", "AWS"],
    });
});

test("an empty value, an empty entry and a repeated name add nothing", () => {
    assert.deepEqual(parseViewStyle(undefined), { names: [], unknown: [] });
    assert.deepEqual(parseViewStyle(" "), { names: [], unknown: [] });
    assert.deepEqual(parseViewStyle("aws,,aws"), {
        names: ["aws"],
        unknown: [],
    });
});

test("a view with known names, or with no property, warns of nothing", () => {
    assert.deepEqual(
        viewStyleWarnings(
            workspace({
                deploymentViews: [
                    deployment("Live", "aws, kubernetes"),
                    deployment("Plain"),
                ],
                containerViews: [{ key: "Containers" }],
            }),
        ),
        [],
    );
    assert.deepEqual(viewStyleWarnings({}), []);
});

test("an unknown name warns, names it, lists the valid names and says what the view draws with", () => {
    assert.deepEqual(
        viewStyleWarnings(
            workspace({
                deploymentViews: [
                    deployment("Mixed", "aws, gcp"),
                    deployment("Unknown", "gcp, amazon"),
                ],
            }),
        ),
        [
            `View "Mixed": renderizr.style names unknown provider style "gcp" (valid names: ${VALID}), so the view draws in aws.`,
            `View "Unknown": renderizr.style names unknown provider styles "gcp" and "amazon" (valid names: ${VALID}), so the view draws as it would with no provider style.`,
        ],
    );
});

test("the property on a view that is not a deployment view warns once and changes nothing", () => {
    assert.deepEqual(
        viewStyleWarnings(
            workspace({
                containerViews: [
                    {
                        key: "Containers",
                        properties: { [STYLE_PROPERTY]: "aws, gcp" },
                    },
                ],
                systemLandscapeViews: [
                    {
                        key: "Landscape",
                        properties: { [STYLE_PROPERTY]: "kubernetes" },
                    },
                ],
            }),
        ),
        [
            `View "Landscape": renderizr.style applies to deployment views only, so this view ignores it.`,
            `View "Containers": renderizr.style applies to deployment views only, so this view ignores it.`,
        ],
    );
});
