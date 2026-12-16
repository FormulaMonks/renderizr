/**
 * `src/engine/react-flow/collapse.ts`: under a provider style (ADR 34) a
 * service node with one drawn child folds into that child, a collapsed
 * node, and the element draws in its place.
 */

import assert from "node:assert/strict";
import { importSrc, srcTest as test } from "./support/ts.js";

const { WorkspaceModel, resolveView } = await importSrc("model/index");
const { buildGraph } = await importSrc("engine/react-flow/graph");
const { providerStyleOf } = await importSrc("engine/react-flow/provider-style");
const { collapseNodes } = await importSrc("engine/react-flow/collapse");

const LABELS = { descriptions: true, technologies: true };

const RDS_ICON = "data:image/png;base64,cmRz";
const EC2_ICON = "data:image/png;base64,ZWMy";
const DB_ICON = "data:image/png;base64,ZGI=";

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

/**
 * An AWS region holding:
 * - `Amazon RDS` (`rds`) > `MySQL` (untagged, `mysql`) > `Orders DB` (11),
 * - `Web` (10) in an untagged `Web host`,
 * with relationships from `Web` to the RDS node (20), to `Orders DB` (21)
 * and from `Orders DB` to the MySQL node (22).
 */
function awsWorkspace({
    style = "aws",
    rds = {},
    mysql = {},
    styles = [],
    region = ["Amazon Web Services - Region"],
} = {}) {
    return {
        name: "Collapse",
        model: {
            softwareSystems: [
                {
                    id: "1",
                    name: "Shop",
                    tags: "Element,Software System",
                    containers: [
                        {
                            id: "2",
                            name: "Web",
                            tags: "Element,Container",
                            relationships: [
                                {
                                    id: "30",
                                    sourceId: "2",
                                    destinationId: "3",
                                    description: "Reads",
                                    tags: "Relationship",
                                },
                            ],
                        },
                        {
                            id: "3",
                            name: "Orders DB",
                            tags: "Element,Container,Database",
                        },
                    ],
                },
            ],
            deploymentNodes: [
                deploymentNode("region", "eu-west-1", region, {
                    children: [
                        deploymentNode(
                            "rds",
                            "Amazon RDS",
                            ["Amazon Web Services - RDS"],
                            {
                                ...rds,
                                children: [
                                    deploymentNode("mysql", "MySQL", [], {
                                        ...mysql,
                                        containerInstances: [
                                            instance("11", "3", [
                                                {
                                                    id: "22",
                                                    sourceId: "11",
                                                    destinationId: "mysql",
                                                    tags: "Relationship",
                                                },
                                            ]),
                                        ],
                                    }),
                                ],
                            },
                        ),
                        deploymentNode("host", "Web host", [], {
                            containerInstances: [
                                instance("10", "2", [
                                    {
                                        id: "20",
                                        sourceId: "10",
                                        destinationId: "rds",
                                        description: "Connects",
                                        tags: "Relationship",
                                    },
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
                }),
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
                    elements: [
                        "region",
                        "rds",
                        "mysql",
                        "host",
                        "10",
                        "11",
                    ].map((id) => ({ id, x: 0, y: 0 })),
                    relationships: [{ id: "20" }, { id: "21" }, { id: "22" }],
                },
            ],
            configuration: {
                styles: {
                    elements: [
                        { tag: "Amazon Web Services - RDS", icon: RDS_ICON },
                        { tag: "Amazon Web Services - EC2", icon: EC2_ICON },
                        ...styles,
                    ],
                },
            },
        },
    };
}

const graphOf = (workspace) =>
    buildGraph(new WorkspaceModel(workspace), "Live", "light", LABELS);

const collapsedOf = (workspace) => {
    const view = resolveView(new WorkspaceModel(workspace), "Live");
    return collapseNodes(view, providerStyleOf(view));
};

const element = (graph, id) => graph.elements.find((e) => e.id === id);
const boundaryIds = (graph) => graph.boundaries.map((b) => b.id).sort();

/* --------------------------------------------------------------- the rules */

test("a service node with one drawn child that is not a boundary collapses into it", () => {
    const graph = graphOf(awsWorkspace());
    assert.deepEqual(boundaryIds(graph), ["host", "region"]);
    assert.ok(element(graph, "11"), "the element draws in its place");
    const { view } = collapsedOf(awsWorkspace());
    const region = view.boundaries.find((b) => b.id === "region");
    assert.deepEqual(region.children, ["11", "host"]);
    assert.deepEqual(
        view.boundaries.map((b) => [b.id, b.depth]),
        [
            ["region", 0],
            ["host", 1],
        ],
    );
    assert.ok(!view.elements.some((e) => e.id === "rds" || e.id === "mysql"));
});

test("an untagged runtime node collapses only as a service node's only child", () => {
    const { collapsed } = collapsedOf(awsWorkspace());
    assert.deepEqual(
        collapsed.get("11").map((node) => node.name),
        ["Amazon RDS", "MySQL"],
    );
    // An untagged node elsewhere, such as the web host, stays a boundary.
    assert.ok(boundaryIds(graphOf(awsWorkspace())).includes("host"));
});

test("a service node whose only child is still a boundary stays one", () => {
    const workspace = awsWorkspace();
    const mysql = workspace.model.deploymentNodes[0].children[0].children[0];
    mysql.containerInstances.push(instance("12", "2"));
    workspace.views.deploymentViews[0].elements.push({ id: "12", x: 0, y: 0 });
    assert.deepEqual(boundaryIds(graphOf(workspace)), [
        "host",
        "mysql",
        "rds",
        "region",
    ]);
});

test("nothing collapses in a view without a provider style", () => {
    assert.deepEqual(boundaryIds(graphOf(awsWorkspace({ style: null }))), [
        "host",
        "mysql",
        "rds",
        "region",
    ]);
});

test("a node matching a boundary style never collapses", () => {
    const graph = graphOf(
        awsWorkspace({
            rds: { tags: "Element,Deployment Node,Amazon Web Services - VPC" },
        }),
    );
    assert.ok(boundaryIds(graph).includes("rds"));
});

/** A self-hosted server running `children`, with the `Server` tag's icon. */
function serverWorkspace(children) {
    return {
        name: "Servers",
        model: {
            softwareSystems: [
                {
                    id: "1",
                    name: "Shop",
                    tags: "Element,Software System",
                    containers: [
                        { id: "2", name: "Web", tags: "Element,Container" },
                        { id: "3", name: "API", tags: "Element,Container" },
                    ],
                },
            ],
            deploymentNodes: [
                deploymentNode("server", "app-1", ["Self-hosted - Server"], {
                    containerInstances: children.map((containerId, index) =>
                        instance(String(10 + index), containerId),
                    ),
                }),
            ],
        },
        views: {
            deploymentViews: [
                {
                    key: "Live",
                    environment: "Live",
                    softwareSystemId: "1",
                    properties: { "renderizr.style": "self-hosted" },
                    automaticLayout: { rankDirection: "LeftRight" },
                    elements: [
                        "server",
                        ...children.map((_, index) => String(10 + index)),
                    ].map((id) => ({ id, x: 0, y: 0 })),
                },
            ],
            configuration: {
                styles: {
                    elements: [{ tag: "Self-hosted - Server", icon: EC2_ICON }],
                },
            },
        },
    };
}

test("a service node with several drawn children stays a boundary in the fallback boundary style, its icon in the band", () => {
    const graph = graphOf(serverWorkspace(["2", "3"]));
    const server = graph.boundaries.find((b) => b.id === "server");
    assert.ok(server, "the server stays a boundary");
    assert.equal(server.radius > 0, true, "self-hosted's host is rounded");
    assert.equal(server.border, "Solid");
    assert.equal(server.icon, EC2_ICON);
    assert.deepEqual(boundaryIds(graphOf(serverWorkspace(["2"]))), []);
});

/* --------------------------------------------------------------- the element */

test("the element keeps its name, and its metadata line names the collapsed nodes outermost first", () => {
    const orders = element(graphOf(awsWorkspace()), "11");
    assert.equal(orders.name, "Orders DB");
    assert.equal(orders.metadata, "Amazon RDS / MySQL");
});

test("the technologies toggle hides the collapsed nodes' line", () => {
    const graph = buildGraph(
        new WorkspaceModel(awsWorkspace()),
        "Live",
        "light",
        { ...LABELS, technologies: false },
    );
    assert.equal(element(graph, "11").metadata, "");
});

test("the element takes the innermost tagged node's icon when it has none", () => {
    assert.equal(element(graphOf(awsWorkspace()), "11").icon, RDS_ICON);
    const nested = awsWorkspace({
        rds: { tags: "Element,Deployment Node,Amazon Web Services - EC2" },
        mysql: { tags: "Element,Deployment Node,Amazon Web Services - RDS" },
    });
    assert.equal(element(graphOf(nested), "11").icon, RDS_ICON);
});

test("the element's own icon beats the service icon", () => {
    const own = awsWorkspace({ styles: [{ tag: "Database", icon: DB_ICON }] });
    assert.equal(element(graphOf(own), "11").icon, DB_ICON);
});

test("×N follows the name, from the outermost collapsed node with a count", () => {
    assert.equal(
        element(
            graphOf(
                awsWorkspace({
                    rds: { instances: "2" },
                    mysql: { instances: "3" },
                }),
            ),
            "11",
        ).name,
        "Orders DB ×2",
    );
    assert.equal(
        element(graphOf(awsWorkspace({ mysql: { instances: "3" } })), "11")
            .name,
        "Orders DB ×3",
    );
    assert.equal(element(graphOf(awsWorkspace()), "11").name, "Orders DB");
});

/* ----------------------------------------------------------- relationships */

test("a relationship that ends at a collapsed node moves to its element", () => {
    const graph = graphOf(awsWorkspace());
    const moved = graph.edges.find((edge) => edge.id === "20");
    assert.ok(moved, "the relationship to the RDS node draws");
    assert.equal(moved.sourceId, "10");
    assert.equal(moved.targetId, "11");
    assert.ok(graph.edges.some((edge) => edge.id === "21"));
    assert.ok(
        !graph.warnings.some((warning) =>
            warning.includes("ends at a boundary"),
        ),
    );
});

test("a relationship that would become a self-loop drops", () => {
    const graph = graphOf(awsWorkspace());
    assert.ok(!graph.edges.some((edge) => edge.id === "22"));
    const { view } = collapsedOf(awsWorkspace());
    assert.ok(!view.relationships.some((placed) => placed.id === "22"));
});

/* ------------------------------------------------------------- interaction */

test("the element keeps its own activation targets; a collapsed node offers none", () => {
    const styled = graphOf(awsWorkspace());
    const plain = graphOf(awsWorkspace({ style: null }));
    assert.deepEqual(
        element(styled, "11").targets,
        element(plain, "11").targets,
    );
    const ids = [
        ...styled.elements.map((e) => e.id),
        ...styled.boundaries.map((b) => b.id),
    ];
    assert.ok(!ids.includes("rds") && !ids.includes("mysql"));
});

/* ------------------------------------------------------------ icon-only */

test("a collapsed element's fitted box measures its ×N name and its metadata line", async () => {
    const { leafSize } = await importSrc("engine/react-flow/leaf");
    const { estimateText } = await importSrc("engine/geometry/boundary");
    const orders = element(
        graphOf(awsWorkspace({ rds: { instances: "2" } })),
        "11",
    );
    assert.equal(orders.iconOnly, true);
    const size = (name, metadata) =>
        leafSize({ name, metadata, icon: true }, estimateText);
    assert.deepEqual(
        { width: orders.width, height: orders.height },
        size("Orders DB ×2", "Amazon RDS / MySQL"),
    );
    assert.ok(orders.height > size("Orders DB ×2", "").height);
});
