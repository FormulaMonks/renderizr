/**
 * `src/engine/react-flow/scheme-icon.ts`: an icon drawn in `currentColor`
 * takes the text color around it, and an icon whose every paint is dark sits
 * on a light tile on the dark canvas, its colors untouched.
 */

import assert from "node:assert/strict";
import { importSrc, srcTest as test } from "./support/ts.js";

const { schemeIcon } = await importSrc("engine/react-flow/scheme-icon");

const uri = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const svgOf = (src) => decodeURIComponent(src.slice(src.indexOf(",") + 1));
const filled = (fill) =>
    uri(`<svg xmlns="http://www.w3.org/2000/svg"><path fill="${fill}"/></svg>`);

const TABLER =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 7h18"/></svg>';
const RED_HAT =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><path d="M1 1h34"/></svg>';
const AWS =
    '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="#ED7100"/><path fill="#FFF"/></svg>';

test("a currentColor icon takes the text color in both schemes", () => {
    for (const scheme of ["light", "dark"]) {
        const { src, tile } = schemeIcon(uri(TABLER), "#E6E6E6", scheme);
        assert.match(svgOf(src), /<svg[^>]* color="#E6E6E6"/);
        assert.equal(tile, undefined);
    }
});

test("a currentColor icon replaces the color its root already sets", () => {
    const icon = uri(TABLER.replace("<svg ", '<svg color="#000000" '));
    const svg = svgOf(schemeIcon(icon, "#FFFFFF", "light").src);
    assert.match(svg, /color="#FFFFFF"/);
    assert.doesNotMatch(svg, /color="#000000"/);
});

test("a currentColor icon replaces a color set after its other attributes", () => {
    const icon = uri(
        TABLER.replace('fill="none"', 'fill="none" color="#000000" data-x="1"'),
    );
    const svg = svgOf(schemeIcon(icon, "#FFFFFF", "light").src);
    const root = svg.slice(0, svg.indexOf(">") + 1);
    assert.equal(
        root.match(/\scolor=/g)?.length,
        1,
        `expected one color attribute on the root, got ${root}`,
    );
    assert.match(root, /color="#FFFFFF"/, "the root takes the text color");
    for (const kept of ['viewBox="0 0 24 24"', 'fill="none"', 'data-x="1"'])
        assert.ok(root.includes(kept), `the root keeps ${kept}: ${root}`);
});

test("a currentColor icon in base64 is recolored too", () => {
    const base64 = `data:image/svg+xml;base64,${Buffer.from(TABLER).toString("base64")}`;
    const { src } = schemeIcon(base64, "#FFFFFF", "dark");
    assert.match(svgOf(src), /color="#FFFFFF"/);
});

test("an icon with no color sits on a tile on dark only, unchanged", () => {
    const icon = uri(RED_HAT);
    assert.deepEqual(schemeIcon(icon, "#FFFFFF", "dark"), {
        src: icon,
        tile: true,
    });
    assert.deepEqual(schemeIcon(icon, "#000000", "light"), { src: icon });
});

test("a paint below luminance 0.12 counts as dark, one above it does not", () => {
    // #555555 has a luminance of about 0.09, #666666 about 0.13.
    for (const fill of ["#000", "black", "#151515", "#555555"])
        assert.equal(
            schemeIcon(filled(fill), "#FFFFFF", "dark").tile,
            true,
            fill,
        );
    for (const fill of ["#666666", "white"])
        assert.equal(
            schemeIcon(filled(fill), "#FFFFFF", "dark").tile,
            undefined,
            fill,
        );
});

test("an icon with a light color gets no tile", () => {
    const icon = uri(AWS);
    assert.deepEqual(schemeIcon(icon, "#FFFFFF", "dark"), { src: icon });
});

test("a dark icon colored in a CSS rule sits on a tile", () => {
    const icon = uri(
        '<svg xmlns="http://www.w3.org/2000/svg"><style>.a{fill:#151515}</style><path class="a"/></svg>',
    );
    assert.equal(schemeIcon(icon, "#FFFFFF", "dark").tile, true);
});

test("a dark icon keeps its tile beside fill none and gradients", () => {
    const icon = uri(
        '<svg xmlns="http://www.w3.org/2000/svg"><path fill="none" stroke="#111"/><path fill="url(#g)"/></svg>',
    );
    assert.equal(schemeIcon(icon, "#FFFFFF", "dark").tile, true);
});

test("a color it cannot read leaves the icon alone", () => {
    for (const fill of ["rgb(255,255,255)", "hsl(0, 0%, 100%)", "teal"]) {
        const icon = filled(fill);
        assert.deepEqual(
            schemeIcon(icon, "#FFFFFF", "dark"),
            { src: icon },
            fill,
        );
    }
});

test("a PNG or a URL passes through", () => {
    for (const icon of [
        "data:image/png;base64,AAAA",
        "https://example.com/a.svg",
    ])
        assert.deepEqual(schemeIcon(icon, "#FFFFFF", "dark"), { src: icon });
});
