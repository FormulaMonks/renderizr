/**
 * Group-first layout (ADR 34, amending ADR 4): each boundary lays out its
 * children on their own, deepest first, lined up on icons.
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after } from "node:test";
import { importSrc, srcTest as test } from "./support/ts.js";

// The canvas is edit mode's, which builds compile out (ADR 15).
globalThis.__RENDERIZR_EDIT_MODE__ = true;
after(() => {
    globalThis.__RENDERIZR_EDIT_MODE__ = false;
});

const { WorkspaceModel } = await importSrc("model/index");
const { buildGraph, calculatedGraph } = await importSrc(
    "engine/react-flow/graph",
);

const { fittedBox, iconAnchor, iconRect, nameRect } = await importSrc(
    "engine/react-flow/leaf",
);
const { scaleSeparations } = await importSrc("engine/layout/provider-layout");
const { isEditable } = await importSrc("model/editable");

const LABELS = { descriptions: true, technologies: true };
const ICON = "data:image/svg+xml,%3Csvg%20fill%3D%22%23FF9900%22%2F%3E";

const LAYOUT = {
    rankDirection: "LeftRight",
    rankSeparation: 300,
    nodeSeparation: 300,
    edgeSeparation: 0,
    vertices: true,
};

/** A container instance `id` of container `containerId`. */
const instance = (id, containerId, relationships = []) => ({
    id,
    containerId,
    environment: "Live",
    instanceId: 1,
    tags: "Container Instance",
    relationships,
});

/**
 * A region with a public subnet (load balancer, web) and a private one (a
 * kebab-case API, database), edges load balancer → web → API → database.
 */
function workspace({ style = "aws", coordinates } = {}) {
    const ids = ["1", "2", "3", "10", "11", "12", "13", "14"];
    return {
        name: "Layout",
        model: {
            softwareSystems: [
                {
                    id: "100",
                    name: "Shop",
                    tags: "Element,Software System",
                    containers: [
                        {
                            id: "101",
                            name: "Web",
                            tags: "Element,Container",
                            relationships: [
                                {
                                    id: "201",
                                    sourceId: "101",
                                    destinationId: "102",
                                    tags: "Relationship",
                                },
                            ],
                        },
                        {
                            id: "102",
                            name: "orders-api-gateway-service-for-the-shop",
                            tags: "Element,Container",
                            relationships: [
                                {
                                    id: "202",
                                    sourceId: "102",
                                    destinationId: "103",
                                    tags: "Relationship",
                                },
                            ],
                        },
                        {
                            id: "103",
                            name: "Database",
                            tags: "Element,Container",
                        },
                    ],
                },
            ],
            deploymentNodes: [
                {
                    id: "1",
                    name: "eu-west-1",
                    environment: "Live",
                    tags: "Element,Deployment Node,Amazon Web Services - Region",
                    instances: "1",
                    children: [
                        {
                            id: "2",
                            name: "Public subnet",
                            environment: "Live",
                            tags: "Element,Deployment Node,Amazon Web Services - VPC subnet public",
                            instances: "1",
                            infrastructureNodes: [
                                {
                                    id: "10",
                                    name: "Load balancer",
                                    environment: "Live",
                                    tags: "Element,Infrastructure Node",
                                    relationships: [
                                        {
                                            id: "20",
                                            sourceId: "10",
                                            destinationId: "11",
                                            tags: "Relationship",
                                        },
                                    ],
                                },
                            ],
                            containerInstances: [
                                instance("11", "101", [
                                    {
                                        id: "21",
                                        sourceId: "11",
                                        destinationId: "12",
                                        linkedRelationshipId: "201",
                                    },
                                ]),
                            ],
                        },
                        {
                            id: "3",
                            name: "Private subnet",
                            environment: "Live",
                            tags: "Element,Deployment Node,Amazon Web Services - VPC subnet private",
                            instances: "1",
                            containerInstances: [
                                instance("12", "102", [
                                    {
                                        id: "22",
                                        sourceId: "12",
                                        destinationId: "13",
                                        linkedRelationshipId: "202",
                                    },
                                ]),
                                instance("13", "103"),
                            ],
                        },
                    ],
                },
                {
                    id: "14",
                    name: "Spare",
                    environment: "Live",
                    tags: "Element,Deployment Node",
                    instances: "1",
                },
            ],
        },
        views: {
            deploymentViews: [
                {
                    key: "Live",
                    environment: "Live",
                    ...(style && { properties: { "renderizr.style": style } }),
                    automaticLayout: LAYOUT,
                    elements: ids.map((id) => ({
                        id,
                        ...(coordinates?.[id] ?? { x: 0, y: 0 }),
                    })),
                    relationships: ["20", "21", "22"].map((id) => ({ id })),
                },
            ],
            configuration: {
                styles: {
                    elements: [{ tag: "Element", icon: ICON }],
                },
            },
        },
    };
}

const graphOf = (source) =>
    buildGraph(new WorkspaceModel(source), "Live", "light", LABELS);

const element = (graph, id) => graph.elements.find((e) => e.id === id);
const boundary = (graph, id) => graph.boundaries.find((b) => b.id === id);

/** Where `id`'s icon center sits on the page. */
const iconCenter = (graph, id) => {
    const box = element(graph, id);
    const icon = iconRect(box);
    return {
        x: box.x + icon.x + icon.width / 2,
        y: box.y + icon.y + icon.height / 2,
    };
};

const near = (actual, expected, message) =>
    assert.ok(
        Math.abs(actual - expected) < 0.5,
        `${message}: ${actual} is not ${expected}`,
    );

/* ---------------------------------------------------------- separations */

test("the separations scale by 120/450, so Structurizr's 300 becomes 80", () => {
    assert.deepEqual(scaleSeparations(LAYOUT), {
        ...LAYOUT,
        rankSeparation: 80,
        nodeSeparation: 80,
        edgeSeparation: 0,
    });
    assert.equal(
        scaleSeparations({ ...LAYOUT, rankSeparation: 100 }).rankSeparation,
        27,
    );
});

test("neighbors sit the scaled rank separation apart", () => {
    const graph = graphOf(workspace());
    const lb = fittedBox(element(graph, "10"));
    const web = fittedBox(element(graph, "11"));
    near(web.x - (lb.x + lb.width), 80, "the gap from load balancer to web");
});

/* ---------------------------------------------------------- group-first */

test("sibling boundaries sit side by side along the ranks", () => {
    const graph = graphOf(workspace());
    const pub = boundary(graph, "2");
    const priv = boundary(graph, "3");
    assert.ok(
        pub.x + pub.width <= priv.x,
        "the public subnet ends before the private subnet starts",
    );
    assert.ok(
        pub.y < priv.y + priv.height && priv.y < pub.y + pub.height,
        "the two subnets share a band across the ranks",
    );
});

test("a boundary keeps 25 around its children", () => {
    const graph = graphOf(workspace());
    const pub = boundary(graph, "2");
    const lb = fittedBox(element(graph, "10"));
    near(lb.x - pub.x, 25, "the load balancer's inset in its subnet");
});

test("neighbors' icon centers share one line, whatever their names", () => {
    const graph = graphOf(workspace());
    const [first, ...rest] = ["10", "11", "12", "13"].map(
        (id) => iconCenter(graph, id).y,
    );
    for (const y of rest) near(y, first, "an icon center");
});

test("an icon anchor is its icon's center below the box's top", () => {
    const graph = graphOf(workspace());
    const api = element(graph, "12");
    const icon = iconRect(api);
    assert.equal(iconAnchor(api), icon.y + icon.height / 2);
});

/* -------------------------------------------------------------- routing */

test("the router draws every edge: no Dagre vertices", () => {
    const graph = graphOf(workspace());
    for (const edge of graph.edges) assert.deepEqual(edge.vertices, []);
});

test("an edge between neighbors runs straight", () => {
    const graph = graphOf(workspace());
    for (const edge of graph.edges) {
        assert.equal(edge.route.length, 2, `${edge.id} has no bends`);
        near(edge.source.y, edge.target.y, `${edge.id} runs level`);
    }
});

test("a lone edge end turns to face its partner", () => {
    // Stored: the web server sits a little below the load balancer.
    const graph = graphOf(
        workspace({
            coordinates: {
                10: { x: 100, y: 100 },
                11: { x: 500, y: 115 },
                12: { x: 900, y: 100 },
                13: { x: 1300, y: 100 },
            },
        }),
    );
    const edge = graph.edges.find((e) => e.id === "20");
    assert.equal(edge.route.length, 2);
    near(edge.source.y, edge.target.y, "the edge runs level");
});

test("an edge to an element below leaves its icon by a side, never the bottom", () => {
    // Stored: the web server sits right below the load balancer.
    const graph = graphOf(
        workspace({
            coordinates: {
                10: { x: 100, y: 100 },
                11: { x: 100, y: 500 },
                12: { x: 900, y: 500 },
                13: { x: 1300, y: 500 },
            },
        }),
    );
    const edge = graph.edges.find((e) => e.id === "20");
    const lb = element(graph, "10");
    const icon = iconRect(lb);
    assert.ok(
        edge.source.y < lb.y + icon.y + icon.height - 0.5,
        `the edge leaves at ${edge.source.y}, on the icon's bottom`,
    );
});

test("an edge goes around another element's name", () => {
    // Stored: the API's name sits on the line from load balancer to web.
    const graph = graphOf(
        workspace({
            coordinates: {
                10: { x: 100, y: 100 },
                11: { x: 1300, y: 100 },
                12: { x: 700, y: 30 },
                13: { x: 700, y: 500 },
            },
        }),
    );
    const api = element(graph, "12");
    const name = nameRect(api);
    const r = { ...name, x: api.x + name.x, y: api.y + name.y };
    const edge = graph.edges.find((e) => e.id === "20");
    for (const [a, b] of edge.route.slice(1).map((p, i) => [edge.route[i], p]))
        assert.ok(!crosses(a, b, r), "the edge crosses the API's name");
});

test("no edge ends on the bottom of an icon", () => {
    const fixture = JSON.parse(
        readFileSync(
            new URL("./__fixtures__/aws-provider-style.json", import.meta.url),
            "utf-8",
        ),
    );
    const model = new WorkspaceModel(fixture);
    for (const key of ["AmazonWebServicesDeployment", "StagingDeployment"]) {
        const graph = buildGraph(model, key, "light", LABELS);
        for (const edge of graph.edges) {
            for (const [id, end] of [
                [edge.sourceId, edge.source],
                [edge.targetId, edge.target],
            ]) {
                const box = element(graph, id);
                const icon = iconRect(box);
                const bottom = box.y + icon.y + icon.height;
                assert.ok(
                    Math.abs(end.y - bottom) > 0.5,
                    `${key}: ${edge.id} ends on ${box.name}'s icon bottom`,
                );
            }
        }
    }
});

test("no edge crosses an element's name or a boundary's band", () => {
    const fixture = JSON.parse(
        readFileSync(
            new URL("./__fixtures__/aws-provider-style.json", import.meta.url),
            "utf-8",
        ),
    );
    const model = new WorkspaceModel(fixture);
    for (const key of ["AmazonWebServicesDeployment", "StagingDeployment"]) {
        const graph = buildGraph(model, key, "light", LABELS);
        const keepOut = [
            ...graph.elements.map((box) => {
                const icon = iconRect(box);
                const top = box.y + icon.y + icon.height + 4;
                return {
                    what: `${box.name}'s name`,
                    x: box.x + box.width / 2 - 10,
                    y: top,
                    width: 20,
                    height: box.y + box.height - top - 4,
                };
            }),
            ...graph.boundaries
                .filter((b) => b.name)
                .map((b) => ({
                    what: `${b.id}'s band`,
                    x: b.x + b.name.x,
                    y: b.y + b.name.y,
                    width: b.name.width,
                    height: b.name.height,
                })),
        ];
        for (const edge of graph.edges)
            for (const [a, b] of edge.route
                .slice(1)
                .map((p, i) => [edge.route[i], p]))
                for (const r of keepOut)
                    assert.ok(
                        !crosses(a, b, r),
                        `${key}: ${edge.id} crosses ${r.what}`,
                    );
    }
});

test("the AWS fixture's edited Live view is editable and draws where the automatic one does", () => {
    const fixture = JSON.parse(
        readFileSync(
            new URL("./__fixtures__/aws-provider-style.json", import.meta.url),
            "utf-8",
        ),
    );
    const model = new WorkspaceModel(fixture);
    assert.ok(isEditable(model.findViewByKey("LiveEditable")));
    const automatic = buildGraph(
        model,
        "AmazonWebServicesDeployment",
        "light",
        LABELS,
    );
    const edited = buildGraph(model, "LiveEditable", "light", LABELS);
    assert.equal(edited.layout, "stored");
    assert.deepEqual(
        edited.elements.map((e) => e.id),
        automatic.elements.map((e) => e.id),
    );
    for (const box of automatic.elements) {
        const stored = element(edited, box.id);
        for (const axis of ["x", "y"])
            assert.ok(
                Math.abs(stored[axis] - box[axis]) <= 1,
                `${box.name}'s ${axis} is ${stored[axis]}, not ${box[axis]}`,
            );
    }
});

/** Whether the axis-aligned segment `a`–`b` passes through `r`'s inside. */
function crosses(a, b, r) {
    const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
    const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    return x0 < r.x + r.width && r.x < x1 && y0 < r.y + r.height && r.y < y1
        ? true
        : x0 === x1
          ? x0 > r.x && x0 < r.x + r.width && y0 < r.y + r.height && r.y < y1
          : y0 === y1 &&
            y0 > r.y &&
            y0 < r.y + r.height &&
            x0 < r.x + r.width &&
            r.x < x1;
}

/* ---------------------------------------------------------- edge labels */

const FIXTURES = new URL("./__fixtures__/", import.meta.url);

/** Whether two boxes share any area; touching edges do not count. */
const overlaps = (a, b) =>
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height;

test("no two edge labels overlap in any provider fixture view", () => {
    const files = readdirSync(FIXTURES).filter((f) =>
        f.endsWith("-provider-style.json"),
    );
    assert.ok(files.length >= 7, "every provider fixture is checked");
    for (const file of files) {
        const fixture = JSON.parse(
            readFileSync(new URL(file, FIXTURES), "utf-8"),
        );
        const model = new WorkspaceModel(fixture);
        for (const { key } of fixture.views.deploymentViews ?? []) {
            const labeled = buildGraph(model, key, "dark", LABELS).edges.filter(
                (e) => e.labelBox,
            );
            for (const [i, a] of labeled.entries())
                for (const b of labeled.slice(i + 1))
                    assert.ok(
                        !overlaps(a.labelBox, b.labelBox),
                        `${file} ${key}: ${a.id}'s label overlaps ${b.id}'s`,
                    );
        }
    }
});

/* ---------------------------------------------------- calculate layout */

test("Calculate layout lays a provider view out group-first, with the dialog's separations unscaled", () => {
    const source = workspace({
        coordinates: Object.fromEntries(
            ["10", "11", "12", "13"].map((id, i) => [
                id,
                { x: 100 + 400 * i, y: 100 + 37 * i },
            ]),
        ),
    });
    const graph = calculatedGraph(
        new WorkspaceModel(source),
        "Live",
        "light",
        LABELS,
        undefined,
        undefined,
        { ...LAYOUT, rankSeparation: 100, nodeSeparation: 50 },
    );
    const lb = fittedBox(element(graph, "10"));
    const web = fittedBox(element(graph, "11"));
    near(web.x - (lb.x + lb.width), 100, "the gap from load balancer to web");
    const [first, ...rest] = ["10", "11", "12", "13"].map(
        (id) => iconCenter(graph, id).y,
    );
    for (const y of rest) near(y, first, "an icon center");
    for (const edge of graph.edges) assert.deepEqual(edge.vertices, []);
});

/* ------------------------------------------------------------- C4 look */

test("a view without a provider style keeps compound mode and Dagre's spacing", () => {
    const graph = graphOf(workspace({ style: null }));
    const lb = element(graph, "10");
    const web = element(graph, "11");
    assert.ok(
        web.x - (lb.x + lb.width) >= 300,
        "the C4 look keeps Structurizr's 300",
    );
});
