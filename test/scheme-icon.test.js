/**
 * `src/engine/react-flow/scheme-icon.ts` (prototype, #404): an icon drawn in
 * `currentColor` takes the text color around it, and an icon whose colors
 * are all dark sits on a light tile on the dark canvas, its colors untouched.
 */

import assert from "node:assert/strict";
import { importSrc, srcTest as test } from "./support/ts.js";

const { schemeIcon } = await importSrc("engine/react-flow/scheme-icon");

const uri = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const svgOf = (src) => decodeURIComponent(src.slice(src.indexOf(",") + 1));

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

test("a color it cannot read leaves the icon alone", () => {
    const icon = uri(
        '<svg xmlns="http://www.w3.org/2000/svg"><path fill="rgb(255,255,255)"/></svg>',
    );
    assert.deepEqual(schemeIcon(icon, "#FFFFFF", "dark"), { src: icon });
});

test("a PNG or a URL passes through", () => {
    for (const icon of [
        "data:image/png;base64,AAAA",
        "https://example.com/a.svg",
    ])
        assert.deepEqual(schemeIcon(icon, "#FFFFFF", "dark"), { src: icon });
});
