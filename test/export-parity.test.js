/**
 * Label parity (ADR 21): the island lays out element labels with CSS and
 * the export's serializer lays them out again for `<text>`. This test draws
 * `test/__fixtures__/export.json` in headless Chrome, exports each view as
 * SVG through the report build's hook, and checks that both break every
 * element's name, metadata and description at the same places.
 *
 * Skips without Chrome, as `test/e2e.test.js` does.
 */

import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { buildForAcceptance, viewUrl } from "./support/acceptance.js";
import { findChrome, openBrowser } from "./support/browser.js";

const CHROME = findChrome();
const SKIP = CHROME
    ? false
    : "no Chrome or Chromium on this machine; set CHROME_PATH to run the browser tests";

const SCRATCH = await mkdtemp(join(tmpdir(), "renderizr-export-"));
after(() => rm(SCRATCH, { recursive: true, force: true }));

/** The views of the fixture to compare, between them every icon position. */
const VIEWS = ["AutoFrame", "Containers", "Request"];

/**
 * In the page: each element's label lines, as the island draws them and as
 * the export writes them, by element id and label part. The island's lines
 * come from where each character lands; collapsed white space has no box.
 */
const COMPARE = `(async () => {
    await document.fonts.ready;
    const blob = await window.renderizrExportView("svg");
    const svg = new DOMParser().parseFromString(await blob.text(), "image/svg+xml");
    const exported = {};
    for (const element of svg.querySelectorAll("[data-element-id]")) {
        const parts = {};
        for (const part of element.querySelectorAll("[data-label]"))
            parts[part.getAttribute("data-label")] = [...part.querySelectorAll("text")]
                .map((text) => text.textContent);
        exported[element.getAttribute("data-element-id")] = parts;
    }

    const linesOf = (block) => {
        const lines = [];
        const range = document.createRange();
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        let top = null;
        let line = "";
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            for (let at = 0; at < node.length; at++) {
                range.setStart(node, at);
                range.setEnd(node, at + 1);
                const [box] = range.getClientRects();
                if (!box || node.data[at] === "\\n") continue;
                if (top !== null && Math.abs(box.top - top) > 0.5) {
                    lines.push(line);
                    line = "";
                }
                top = box.top;
                line += node.data[at];
            }
        }
        lines.push(line);
        return lines.map((text) => text.replace(/\\s+/g, " ").trim()).filter(Boolean);
    };
    const drawn = {};
    const canvas = document.querySelector('[data-ready="true"]');
    for (const element of canvas.querySelectorAll("[data-element-id]")) {
        const label = element.querySelector("[data-element-label]");
        if (!label) continue;
        const shown = (selector) =>
            [...label.querySelectorAll(selector)].find(
                (block) => !block.closest('[aria-hidden="true"]'),
            );
        const parts = {};
        for (const [part, selector] of [
            ["name", "[data-element-name]"],
            ["metadata", "[data-element-metadata]"],
            ["description", "[data-element-description]"],
        ]) {
            const block = shown(selector);
            if (!block) continue;
            // A clamped description keeps the lines it hides in the layout.
            const clamp = Number(block.style.webkitLineClamp) || undefined;
            parts[part] = linesOf(block).slice(0, clamp);
        }
        drawn[element.getAttribute("data-element-id")] = parts;
    }
    const root = svg.documentElement;
    const size = { width: root.getAttribute("width"), height: root.getAttribute("height") };
    return { exported, drawn, size };
})()`;

/** The canvas width each view's export takes: dimensions, then paper size. */
const WIDTHS = { Containers: "2400", Request: "2480" };

test("the island and the export break element labels at the same places", {
    skip: SKIP,
}, async () => {
    const workspace = JSON.parse(
        await readFile(
            new URL("./__fixtures__/export.json", import.meta.url),
            "utf8",
        ),
    );
    const site = await buildForAcceptance(workspace, SCRATCH, {
        report: true,
    });
    const browser = await openBrowser(CHROME);
    try {
        for (const view of VIEWS) {
            const page = await browser.open(viewUrl(site, view));
            await page.waitFor(
                `document.querySelector('[data-ready="true"][data-view-key="${view}"]') && typeof window.renderizrExportView === "function"`,
            );
            await page.settle();
            const { exported, drawn, size } = await page.evaluate(COMPARE);
            if (WIDTHS[view])
                assert.equal(size.width, WIDTHS[view], `${view}: width`);
            assert.deepEqual(
                Object.keys(exported).sort(),
                Object.keys(drawn).sort(),
                `${view}: the same elements are drawn and exported`,
            );
            for (const [id, parts] of Object.entries(drawn)) {
                const lines = exported[id];
                assert.deepEqual(
                    Object.keys(lines).sort(),
                    Object.keys(parts).sort(),
                    `${view}, element ${id}: the same label parts`,
                );
                for (const [part, island] of Object.entries(parts)) {
                    const svg = lines[part];
                    if (part !== "description") {
                        assert.deepEqual(
                            svg,
                            island,
                            `${view}, element ${id}: the ${part} breaks alike`,
                        );
                        continue;
                    }
                    // The island draws the ellipsis over the last line
                    // it keeps, so that line only has to start alike.
                    assert.deepEqual(
                        svg.slice(0, -1),
                        island.slice(0, -1),
                        `${view}, element ${id}: the description breaks alike`,
                    );
                    assert.equal(
                        svg.length,
                        island.length,
                        `${view}, element ${id}: the description keeps as many lines`,
                    );
                    const last = svg.at(-1).replace(/…$/, "");
                    assert.ok(
                        island.at(-1)?.startsWith(last),
                        `${view}, element ${id}: the last description line "${svg.at(-1)}" starts "${island.at(-1)}"`,
                    );
                }
            }
        }
    } finally {
        await browser.close();
    }
});

/* ------------------------------------------------- provider styles (ADR 34) */

/**
 * In the page: every icon the island draws, in model units, with whether it
 * sits on a light tile, beside every icon and tile the toolbar's SVG holds.
 */
const ICONS = `(async () => {
    await document.fonts.ready;
    const blob = await window.renderizrExportView("svg");
    const svg = new DOMParser().parseFromString(await blob.text(), "image/svg+xml");
    const canvas = document.querySelector('[data-ready="true"]');
    const viewport = canvas.querySelector(".react-flow__viewport");
    const { e, f, a } = new DOMMatrix(getComputedStyle(viewport).transform);
    const origin = canvas.querySelector(".react-flow").getBoundingClientRect();
    const model = (r) => [
        (r.left - origin.left - e) / a,
        (r.top - origin.top - f) / a,
        r.width / a,
        r.height / a,
    ];
    const drawn = [...canvas.querySelectorAll(".react-flow__node img")]
        .filter((img) => !img.closest('[aria-hidden="true"]'))
        .map((img) => {
            const background = getComputedStyle(img).backgroundColor;
            const tile = background !== "rgba(0, 0, 0, 0)";
            return { box: model(img.getBoundingClientRect()), tile };
        });
    const sources = new Set(
        [...canvas.querySelectorAll(".react-flow__node img")].map((img) => img.src),
    );
    const tiles = [...svg.querySelectorAll('rect[fill="#E6E6E6"]')];
    const exported = [...svg.querySelectorAll("image")]
        .filter((image) => sources.has(image.getAttribute("href")))
        .map((image) => {
            const tile = tiles.find((rect) => {
                const x = +rect.getAttribute("x");
                const y = +rect.getAttribute("y");
                const ix = +image.getAttribute("x");
                const iy = +image.getAttribute("y");
                return Math.abs(ix - x - 4) < 0.01 && Math.abs(iy - y - 4) < 0.01;
            });
            const box = tile ?? image;
            return {
                box: ["x", "y", "width", "height"].map((n) => +box.getAttribute(n)),
                tile: Boolean(tile),
            };
        });
    return { drawn, exported, tiles: tiles.length };
})()`;

/** Whether two icons sit within half a unit of each other, tiled alike. */
const sameIcon = (a, b) =>
    a.tile === b.tile &&
    a.box.every((value, at) => Math.abs(value - b.box[at]) <= 0.5);

test("the toolbar exports every provider fixture view's icons and tiles where the page draws them, in both schemes", {
    skip: SKIP,
}, async () => {
    const { PROVIDER_SET, prepareWorkspace, viewKeys } = await import(
        "./support/acceptance.js"
    );
    const browser = await openBrowser(CHROME);
    let tiled = 0;
    try {
        for (const entry of PROVIDER_SET) {
            const workspace = prepareWorkspace(entry);
            const site = await buildForAcceptance(
                workspace,
                join(SCRATCH, entry.name),
                { report: true },
            );
            for (const view of viewKeys(workspace)) {
                for (const scheme of ["light", "dark"]) {
                    const page = await browser.open(viewUrl(site, view));
                    await page.waitFor(
                        `location.protocol === "file:" && document.readyState === "complete"`,
                    );
                    // The OS's own scheme reaches headless Chrome: pin it.
                    await page.evaluate(
                        `window.beforeReload = true; localStorage.setItem("renderizr:theme", "${scheme}"); location.reload()`,
                    );
                    await page.waitFor(
                        `!window.beforeReload && document.documentElement.dataset.theme === "${scheme}" && document.querySelector('[data-ready="true"][data-view-key="${view}"]') && typeof window.renderizrExportView === "function"`,
                    );
                    await page.settle();
                    const { drawn, exported } = await page.evaluate(ICONS);
                    const where = `${entry.name} ${view} (${scheme})`;
                    tiled += drawn.filter((icon) => icon.tile).length;
                    assert.equal(
                        exported.length,
                        drawn.length,
                        `${where}: as many icons`,
                    );
                    for (const icon of drawn) {
                        assert.ok(
                            exported.some((other) => sameIcon(icon, other)),
                            `${where}: no exported icon at ${icon.box}${icon.tile ? " on a tile" : ""}`,
                        );
                    }
                }
            }
        }
    } finally {
        await browser.close();
    }
    assert.ok(tiled > 0, "some view draws an icon on a light tile");
});
