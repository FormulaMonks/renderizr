/**
 * The author's warning of sibling slug collisions (spec: _Addresses_; ADR 30), from
 * `src/components/slug-collisions.ts`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importSrc, srcTest as test } from "./support/ts.js";

const { createSlugCollisionWarner } = await importSrc(
    "components/slug-collisions",
);

const documented = {
    sections: [
        {
            id: "1",
            title: "A",
            content: "# A",
            filename: "a.md",
            format: "Markdown",
            order: 1,
        },
    ],
};

const workspace = (...names) => ({
    name: "W",
    model: {
        softwareSystems: names.map((name, index) => ({
            id: String(index + 1),
            name,
            documentation: documented,
        })),
    },
});

const recording = () => {
    const told = [];
    return { told, warn: createSlugCollisionWarner((text) => told.push(text)) };
};

test("two documented siblings that slug the same warn the author, naming both and the addresses they take", () => {
    const { told, warn } = recording();
    warn(workspace("Orders", "orders!"));
    assert.equal(told.length, 1);
    assert.match(told[0], /"Orders", "orders!"/);
    assert.match(told[0], /orders, orders-2/);
});

test("the slug collision fixture warns of API and Api", () => {
    const { told, warn } = recording();
    warn(
        JSON.parse(
            readFileSync(
                new URL("./__fixtures__/slug-collision.json", import.meta.url),
                "utf-8",
            ),
        ),
    );
    assert.equal(told.length, 1);
    assert.match(told[0], /"API", "Api"/);
    assert.match(told[0], /orders\/api, orders\/api-2/);
});

test("a workspace whose slugs never collide warns of nothing", () => {
    const { told, warn } = recording();
    warn(workspace("Orders", "Payments"));
    warn({});
    assert.deepEqual(told, []);
});

test("the same collisions warn once, and new ones warn again", () => {
    const { told, warn } = recording();
    warn(workspace("Orders", "orders!"));
    warn(workspace("Orders", "orders!"));
    assert.equal(told.length, 1);
    warn(workspace("Payments", "PAYMENTS"));
    assert.equal(told.length, 2);
    warn(workspace("Orders"));
    warn(workspace("Orders", "orders!"));
    assert.equal(told.length, 3);
});
