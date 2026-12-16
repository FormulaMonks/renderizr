/**
 * Stored layout in a provider view (ADR 17, ADR 34): `x` and `y` stay the
 * top-left of an element's box, a box 240 wide with its icon centered
 * `ICON_TOP_GAP` below its top and its name below. Layout, boundaries and
 * edit mode's selection go by the fitted box around the icon and name.
 */

import assert from "node:assert/strict";
import { after } from "node:test";
import { importSrc, srcTest as test } from "./support/ts.js";

// Edit mode's canvas and changes, which builds compile out (ADR 15).
globalThis.__RENDERIZR_EDIT_MODE__ = true;
after(() => {
    globalThis.__RENDERIZR_EDIT_MODE__ = false;
});

const { WorkspaceModel } = await importSrc("model/index");
const { buildGraph } = await importSrc("engine/react-flow/graph");
const { estimateText } = await importSrc("engine/geometry/boundary");
const { ICON_SIZE, ICON_TOP_GAP } = await importSrc("engine/geometry/label");
const { fittedBox, iconRect, LEAF_WIDTH, nameRect } = await importSrc(
    "engine/react-flow/leaf",
);
const { dragLayout, dropChange } = await importSrc("engine/react-flow/drag");

const LABELS = { descriptions: true, technologies: true };
const ICON = "data:image/svg+xml,%3Csvg%20fill%3D%22%23FF9900%22%2F%3E";

const deploymentNode = (id, name, tags, rest = {}) => ({
    id,
    name,
    environment: "Live",
    tags: ["Element", "Deployment Node", ...tags].join(","),
    instances: "1",
    ...rest,
});

const instance = (id, containerId, relationships = []) => ({
    id,
    containerId,
    environment: "Live",
    instanceId: 1,
    tags: "Container Instance",
    relationships,
});

const DEPLOYMENT_NODES = ["region", "rds", "mysql", "host"];

/**
 * An AWS region holding `Amazon RDS` (`rds`) > `MySQL` (`mysql`) >
 * `Orders DB` (11), which collapses into the database, and `Web` (10), with
 * a long name, in an untagged `Web host` (`host`), with an edge from `Web`
 * to `Orders DB`. `replica` adds a second instance to `MySQL`, so nothing
 * collapses there.
 */
function workspace({ style = "aws", coordinates, replica = false } = {}) {
    const ids = [...DEPLOYMENT_NODES, "10", "11", ...(replica ? ["12"] : [])];
    return {
        name: "Stored",
        model: {
            softwareSystems: [
                {
                    id: "1",
                    name: "Shop",
                    tags: "Element,Software System",
                    containers: [
                        {
                            id: "2",
                            name: "Storefront web application",
                            tags: "Element,Container",
                            relationships: [
                                {
                                    id: "30",
                                    sourceId: "2",
                                    destinationId: "3",
                                    tags: "Relationship",
                                },
                            ],
                        },
                        {
                            id: "3",
                            name: "Orders DB",
                            tags: "Element,Container",
                        },
                    ],
                },
            ],
            deploymentNodes: [
                deploymentNode(
                    "region",
                    "eu-west-1",
                    ["Amazon Web Services - Region"],
                    {
                        children: [
                            deploymentNode(
                                "rds",
                                "Amazon RDS",
                                ["Amazon Web Services - RDS"],
                                {
                                    children: [
                                        deploymentNode("mysql", "MySQL", [], {
                                            containerInstances: [
                                                instance("11", "3"),
                                                ...(replica
                                                    ? [instance("12", "3")]
                                                    : []),
                                            ],
                                        }),
                                    ],
                                },
                            ),
                            deploymentNode("host", "Web host", [], {
                                containerInstances: [
                                    instance("10", "2", [
                                        {
                                            id: "21",
                                            sourceId: "10",
                                            destinationId: "11",
                                            linkedRelationshipId: "30",
                                        },
                                    ]),
                                ],
                            }),
                        ],
                    },
                ),
            ],
        },
        views: {
            deploymentViews: [
                {
                    key: "Live",
                    environment: "Live",
                    softwareSystemId: "1",
                    ...(style !== null && {
                        properties: { "renderizr.style": style },
                    }),
                    automaticLayout: {
                        rankDirection: "LeftRight",
                        rankSeparation: 300,
                        nodeSeparation: 300,
                        edgeSeparation: 0,
                        vertices: false,
                    },
                    elements: ids.map((id) => ({
                        id,
                        ...(coordinates?.[id] ?? { x: 0, y: 0 }),
                    })),
                    relationships: [{ id: "21" }],
                },
            ],
            configuration: {
                styles: { elements: [{ tag: "Element", icon: ICON }] },
            },
        },
    };
}

const STORED = { 10: { x: 100, y: 200 }, 11: { x: 600, y: 200 } };

const graphOf = (source, edited) =>
    buildGraph(
        new WorkspaceModel(source),
        "Live",
        "light",
        LABELS,
        estimateText,
        edited,
    );

const element = (graph, id) => graph.elements.find((e) => e.id === id);

const inside = (inner, outer, message) =>
    assert.ok(
        inner.x >= outer.x - 0.5 &&
            inner.y >= outer.y - 0.5 &&
            inner.x + inner.width <= outer.x + outer.width + 0.5 &&
            inner.y + inner.height <= outer.y + outer.height + 0.5,
        `${message}: ${JSON.stringify(inner)} is outside ${JSON.stringify(outer)}`,
    );

/* ------------------------------------------------------------ stored box */

test("a stored element's box is 240 wide at its x and y, its icon centered ICON_TOP_GAP below the top", () => {
    const graph = graphOf(workspace({ coordinates: STORED }));
    for (const [id, at] of Object.entries(STORED)) {
        const box = element(graph, id);
        assert.deepEqual({ x: box.x, y: box.y }, at, id);
        assert.equal(box.width, LEAF_WIDTH, id);
        assert.deepEqual(iconRect(box), {
            x: (LEAF_WIDTH - ICON_SIZE) / 2,
            y: ICON_TOP_GAP,
            width: ICON_SIZE,
            height: ICON_SIZE,
        });
        const icon = iconRect(box);
        const name = nameRect(box);
        assert.ok(name.y >= icon.y + icon.height, `${id}'s name is below`);
        assert.ok(name.y + name.height <= box.height, `${id}'s name fits`);
    }
});

test("the box draws its label from ICON_TOP_GAP below its top, its bottom as far below the name", () => {
    const box = element(graphOf(workspace({ coordinates: STORED })), "10");
    const below = box.height - (nameRect(box).y + nameRect(box).height);
    assert.ok(below >= 0 && below <= ICON_TOP_GAP, `${below} below the name`);
});

test("the fitted box frames the icon and the name, centered in the box", () => {
    const graph = graphOf(workspace({ coordinates: STORED }));
    for (const id of ["10", "11"]) {
        const box = element(graph, id);
        const { fitted } = box;
        assert.ok(fitted, `${id} has a fitted box`);
        assert.ok(fitted.width < LEAF_WIDTH, `${id} is narrower than 240`);
        assert.equal(fitted.x, (LEAF_WIDTH - fitted.width) / 2, id);
        inside(iconRect(box), fitted, `${id}'s icon`);
        inside(
            fitted,
            { x: 0, y: 0, width: box.width, height: box.height },
            `${id}'s fitted box`,
        );
        assert.deepEqual(fittedBox(box), {
            x: box.x + fitted.x,
            y: box.y + fitted.y,
            width: fitted.width,
            height: fitted.height,
        });
    }
    const short = element(graph, "11").fitted;
    const long = element(graph, "10").fitted;
    assert.ok(long.width > short.width, "a longer name fits a wider box");
});

test("equal y lines icons up and equal x lines columns up, whatever the names", () => {
    const graph = graphOf(
        workspace({
            coordinates: { 10: { x: 100, y: 200 }, 11: { x: 100, y: 600 } },
        }),
    );
    const center = (id) => {
        const box = element(graph, id);
        const icon = iconRect(box);
        return box.x + icon.x + icon.width / 2;
    };
    assert.equal(center("10"), center("11"));
    const level = graphOf(workspace({ coordinates: STORED }));
    const middle = (id) => {
        const box = element(level, id);
        return box.y + iconRect(box).y;
    };
    assert.equal(middle("10"), middle("11"));
});

test("a style change reads the stored coordinates as they are", () => {
    for (const style of [null, "azure"]) {
        const graph = graphOf(workspace({ style, coordinates: STORED }));
        for (const [id, at] of Object.entries(STORED)) {
            const box = element(graph, id);
            assert.deepEqual({ x: box.x, y: box.y }, at, `${style}: ${id}`);
        }
    }
});

/* ------------------------------------------------------ automatic layout */

test("automatic layout saves the top-left an edited box would have", () => {
    const automatic = graphOf(workspace());
    // Store what automatic layout drew, as the first edit of a view does.
    const stored = graphOf(workspace(), dragLayout(automatic, new Map()));
    assert.equal(stored.layout, "stored");
    for (const id of ["10", "11"]) {
        const drawn = element(automatic, id);
        const kept = element(stored, id);
        assert.deepEqual(
            { x: kept.x, y: kept.y },
            { x: drawn.x, y: drawn.y },
            id,
        );
        assert.deepEqual(fittedBox(kept), fittedBox(drawn), id);
    }
    for (const boundary of automatic.boundaries) {
        const kept = stored.boundaries.find((b) => b.id === boundary.id);
        assert.deepEqual(
            { x: kept.x, y: kept.y, width: kept.width, height: kept.height },
            {
                x: boundary.x,
                y: boundary.y,
                width: boundary.width,
                height: boundary.height,
            },
            boundary.id,
        );
    }
});

test("a boundary forms around its children's fitted boxes", () => {
    const graph = graphOf(workspace({ coordinates: STORED }));
    const boundary = (id) => graph.boundaries.find((b) => b.id === id);
    const web = fittedBox(element(graph, "10"));
    const db = fittedBox(element(graph, "11"));
    // A provider view's boundary keeps 25 around its children.
    assert.equal(web.x - boundary("host").x, 25);
    const region = boundary("region");
    assert.equal(region.x + region.width - (db.x + db.width), 25);
});

/* ------------------------------------------------------- collapsed nodes */

test("an edit stores coordinates for a collapsed node's element and none for any deployment node", () => {
    const graph = graphOf(workspace());
    assert.ok(element(graph, "11"), "Orders DB draws in its nodes' place");
    const change = dropChange(
        "Live",
        graph,
        undefined,
        new Map([["10", { x: 500, y: 500 }]]),
    );
    const saved = Object.keys(change.after.elements).sort();
    assert.deepEqual(saved, ["10", "11"]);
    for (const id of DEPLOYMENT_NODES)
        assert.equal(change.before.elements[id], undefined, id);
});

test("when a view stops collapsing, the element keeps its position and the boundary forms around it", () => {
    const coordinates = { ...STORED, 12: { x: 600, y: 600 } };
    const collapsed = graphOf(workspace({ coordinates }));
    assert.equal(
        collapsed.boundaries.find((b) => b.id === "rds"),
        undefined,
        "the RDS node collapses",
    );
    const expanded = graphOf(workspace({ coordinates, replica: true }));
    const db = element(expanded, "11");
    assert.deepEqual({ x: db.x, y: db.y }, STORED[11]);
    for (const id of ["rds", "mysql"]) {
        const boundary = expanded.boundaries.find((b) => b.id === id);
        assert.ok(boundary, `${id} draws as a boundary`);
        inside(fittedBox(db), boundary, `Orders DB in ${id}`);
    }
});

/* -------------------------------------------------------------- edit mode */

test("middle align in a provider view lines the icons up on the reference's", async () => {
    const { arrangeChange } = await importSrc("engine/react-flow/arrange");
    const graph = graphOf(
        workspace({
            coordinates: { 10: { x: 100, y: 200 }, 11: { x: 600, y: 260 } },
        }),
    );
    const web = element(graph, "10");
    const db = element(graph, "11");
    assert.notEqual(web.height, db.height, "the names differ in height");
    const change = arrangeChange("Live", graph, undefined, ["10", "11"], {
        align: "middle",
    });
    assert.deepEqual(change.after.elements["11"], { x: 600, y: 200 });
});
