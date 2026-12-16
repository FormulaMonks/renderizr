/**
 * `src/engine/react-flow/provider-style.ts`: the catalogs (ADR 34), how a
 * deployment node matches a boundary style, and how the engine draws them.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importSrc, srcTest as test } from "./support/ts.js";

const { WorkspaceModel, resolveView } = await importSrc("model/index");
const { buildGraph } = await importSrc("engine/react-flow/graph");
const { fittedBox } = await importSrc("engine/react-flow/leaf");
const { boundaryStyleOf, providerStyleOf, PROVIDER_BOUNDARY_PADDING } =
    await importSrc("engine/react-flow/provider-style");

const LABELS = { descriptions: true, technologies: true };

const fixture = (name) =>
    JSON.parse(
        readFileSync(
            new URL(`./__fixtures__/${name}.json`, import.meta.url),
            "utf-8",
        ),
    );

/** A deployment node of the matching tests. */
const node = (tags, technology) => ({
    id: "1",
    type: "DeploymentNode",
    name: "Node",
    tags: ["Element", "Deployment Node", ...tags].join(","),
    ...(technology && { technology }),
});

/** The boundary style `element` takes under the style `value` names. */
const matched = (value, element) =>
    boundaryStyleOf(providerStyleOf(view(value)), element);

/** The bare resolved view `providerStyleOf` reads. */
const view = (value, type = "Deployment") => ({
    type,
    view: { properties: { "renderizr.style": value } },
});

const AWS_VPC = { stroke: "#8C4FFF", border: "Solid" };
const AWS_ZONE = { stroke: "#00A4A6", border: "Dashed" };
const AWS_REGION = { stroke: "#00A4A6", border: "Dashed" };

/* ------------------------------------------------------------------ opt-in */

test("a deployment view opts in with the names it lists, in order", () => {
    assert.deepEqual(providerStyleOf(view("aws, kubernetes")).names, [
        "aws",
        "kubernetes",
    ]);
    assert.deepEqual(providerStyleOf(view("gcp,azure")).names, ["azure"]);
});

test("a view with no known name, or of another type, takes no provider style", () => {
    assert.equal(providerStyleOf(view("gcp")), undefined);
    assert.equal(providerStyleOf(view("")), undefined);
    assert.equal(providerStyleOf(view("aws", "Container")), undefined);
    assert.equal(
        providerStyleOf({ type: "Deployment", view: { properties: {} } }),
        undefined,
    );
});

/* ---------------------------------------------------------------- matching */

test("a tag matches as a catalog prefix followed by a suffix the catalog knows", () => {
    assert.deepEqual(
        matched("aws", node(["Amazon Web Services - VPC"])),
        AWS_VPC,
    );
    assert.deepEqual(
        matched("aws", node(["Amazon Web Services - Region"])),
        AWS_REGION,
    );
});

test("every theme spelling of a boundary style matches it", () => {
    for (const suffix of [
        "VPC",
        "Virtual private cloud VPC",
        "VPC Virtual private cloud VPC",
    ]) {
        assert.deepEqual(
            matched("aws", node([`Amazon Web Services - ${suffix}`])),
            AWS_VPC,
            suffix,
        );
    }
    assert.deepEqual(
        matched("google-cloud", node(["Google Cloud Platform - Zone"])),
        matched("google-cloud", node(["Google Cloud - Zone"])),
    );
    assert.deepEqual(
        matched("oracle-cloud", node(["Oracle Cloud Infrastructure - VCN"])),
        matched(
            "oracle-cloud",
            node(["Oracle Cloud Infrastructure - Virtual Cloud Network"]),
        ),
    );
    for (const suffix of [
        "Virtual Networks",
        "Virtual Networks (Classic)",
        "Virtual Networks - Classic",
    ]) {
        assert.deepEqual(
            matched("azure", node([`Microsoft Azure - ${suffix}`])),
            { stroke: "#1490DF", border: "Dashed" },
            suffix,
        );
    }
});

test("a node whose provider tag names no boundary style takes its catalog's fallback boundary style; AWS has none", () => {
    assert.equal(
        matched("aws", node(["Amazon Web Services - EC2"])),
        undefined,
    );
    assert.deepEqual(
        matched("kubernetes", node(["Kubernetes - deploy"])),
        matched("kubernetes", node(["Kubernetes - pod"])),
    );
    assert.equal(
        matched("kubernetes", node(["Kubernetes - deploy"])).stroke,
        "#326CE5",
    );
});

test("an untagged node matches by technology in every catalog, case-insensitive", () => {
    assert.deepEqual(matched("aws", node([], "availability zone")), AWS_ZONE);
    assert.deepEqual(
        matched("self-hosted", node([], "RACK")),
        matched("self-hosted", node(["Self-hosted - Rack"])),
    );
    assert.deepEqual(
        matched("oracle-cloud", node([], "Fault Domain")),
        matched(
            "oracle-cloud",
            node(["Oracle Cloud Infrastructure - Fault Domain"]),
        ),
    );
    assert.equal(matched("aws", node([], "Ubuntu 24.04")), undefined);
});

test("a tag beats the technology", () => {
    assert.deepEqual(
        matched("aws", node(["Amazon Web Services - VPC"], "Region")),
        AWS_VPC,
    );
});

test("a node with any provider tag never matches by technology", () => {
    assert.equal(
        matched("aws", node(["Amazon Web Services - EC2"], "Region")),
        undefined,
    );
    // A provider tag of a style the view does not list counts too.
    assert.equal(
        matched("aws", node(["Kubernetes - pod"], "Region")),
        undefined,
    );
});

test("the first listed provider style whose prefix a tag carries gives the boundary style", () => {
    const kubernetesNode = node(["Kubernetes - node"]);
    assert.deepEqual(
        matched("kubernetes, openshift", kubernetesNode),
        matched("kubernetes", kubernetesNode),
    );
    assert.deepEqual(
        matched("openshift, kubernetes", kubernetesNode),
        matched("openshift", kubernetesNode),
    );
    assert.notDeepEqual(
        matched("kubernetes", kubernetesNode),
        matched("openshift", kubernetesNode),
    );
    const both = node(["Amazon Web Services - Region", "Kubernetes - cluster"]);
    assert.deepEqual(
        matched("kubernetes, aws", both),
        matched("kubernetes", both),
    );
    assert.deepEqual(matched("aws, kubernetes", both), AWS_REGION);
});

test("the first listed provider style whose prefix a tag carries resolves the node within its own catalog", () => {
    const both = node([
        "Amazon Web Services - Amazon EC2",
        "Kubernetes - cluster",
    ]);
    assert.equal(
        matched("aws, kubernetes", both),
        undefined,
        "AWS claims the node and has no boundary style or fallback for EC2",
    );
    assert.deepEqual(
        matched("kubernetes, aws", both),
        matched("kubernetes", node(["Kubernetes - cluster"])),
    );
});

/* ---------------------------------------------------------------- drawing */

/**
 * An AWS VPC holding one subnet with a container instance, and a second
 * instance outside, styled by `styles` and asking for `style`.
 */
function vpcWorkspace(style, styles = [], relationshipStyles = []) {
    return {
        name: "VPC",
        model: {
            softwareSystems: [
                {
                    id: "1",
                    name: "System",
                    tags: "Element,Software System",
                    containers: [
                        {
                            id: "2",
                            name: "Web",
                            tags: "Element,Container",
                            relationships: [
                                {
                                    id: "9",
                                    sourceId: "2",
                                    destinationId: "3",
                                    tags: "Relationship",
                                },
                            ],
                        },
                        { id: "3", name: "Store", tags: "Element,Container" },
                    ],
                },
            ],
            deploymentNodes: [
                {
                    id: "4",
                    name: "Main VPC",
                    technology: "Amazon VPC",
                    environment: "Live",
                    tags: "Element,Deployment Node,Amazon Web Services - VPC",
                    instances: "1",
                    children: [
                        {
                            id: "5",
                            name: "eu-west-1a",
                            environment: "Live",
                            technology: "Availability Zone",
                            tags: "Element,Deployment Node",
                            instances: "1",
                            containerInstances: [
                                {
                                    id: "6",
                                    containerId: "2",
                                    environment: "Live",
                                    instanceId: 1,
                                    tags: "Container Instance",
                                    relationships: [
                                        {
                                            id: "10",
                                            sourceId: "6",
                                            destinationId: "7",
                                            linkedRelationshipId: "9",
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
                {
                    id: "8",
                    name: "Database host",
                    environment: "Live",
                    tags: "Element,Deployment Node",
                    instances: "1",
                    containerInstances: [
                        {
                            id: "7",
                            containerId: "3",
                            environment: "Live",
                            instanceId: 1,
                            tags: "Container Instance",
                        },
                    ],
                },
            ],
        },
        views: {
            deploymentViews: [
                {
                    key: "Live",
                    environment: "Live",
                    softwareSystemId: "1",
                    ...(style !== undefined && {
                        properties: { "renderizr.style": style },
                    }),
                    automaticLayout: {
                        rankDirection: "LeftRight",
                        rankSeparation: 300,
                        nodeSeparation: 300,
                        edgeSeparation: 0,
                        vertices: false,
                    },
                    elements: ["4", "5", "6", "7", "8"].map((id) => ({
                        id,
                        x: 0,
                        y: 0,
                    })),
                    relationships: [{ id: "10" }],
                },
            ],
            configuration: {
                styles: {
                    elements: styles,
                    relationships: relationshipStyles,
                },
            },
        },
    };
}

const graphOf = (workspace, scheme = "light") =>
    buildGraph(new WorkspaceModel(workspace), "Live", scheme, LABELS);

const boundary = (graph, id) => graph.boundaries.find((b) => b.id === id);

test("a provider boundary takes its boundary style's stroke and border, and no fill of its own", () => {
    const vpc = boundary(graphOf(vpcWorkspace("aws")), "4");
    assert.equal(vpc.stroke, "#8C4FFF");
    assert.equal(vpc.border, "Solid");
    assert.equal(vpc.background, "none");
    assert.equal(vpc.color, "#232F3E", "the name takes the foreground");
    assert.equal(vpc.radius, 0);
});

test("an untagged node matched by its technology draws in that boundary style", () => {
    const zone = boundary(graphOf(vpcWorkspace("aws")), "5");
    assert.equal(zone.stroke, "#00A4A6");
    assert.equal(zone.border, "Dashed");
});

test("fills and name colors follow the color scheme, and rounded styles draw round corners", () => {
    const style = "oracle-cloud";
    const tagged = (workspace) => {
        workspace.model.deploymentNodes[0].tags =
            "Element,Deployment Node,Oracle Cloud Infrastructure - Region";
        return workspace;
    };
    const light = boundary(graphOf(tagged(vpcWorkspace(style))), "4");
    const dark = boundary(graphOf(tagged(vpcWorkspace(style)), "dark"), "4");
    assert.equal(light.background, "#F5F4F2");
    // Neutral 3 at 15% over the dark canvas.
    assert.equal(dark.background, "#262524");
    assert.equal(light.color, "#312D2A");
    assert.equal(dark.color, "#F5F4F2");
    assert.ok(light.radius > 0, "the region keeps its rounded corners");
    const network = (workspace) => {
        workspace.model.deploymentNodes[0].tags =
            "Element,Deployment Node,Oracle Cloud Infrastructure - VCN";
        return workspace;
    };
    assert.equal(
        boundary(graphOf(network(vpcWorkspace(style))), "4").color,
        "#AE562C",
        "a VCN's name takes Sienna",
    );
    assert.equal(
        boundary(graphOf(network(vpcWorkspace(style)), "dark"), "4").color,
        "#D9895F",
    );
});

test("a provider boundary puts its name band on top, keeps 25 around its children and drops the metadata line", () => {
    const graph = graphOf(vpcWorkspace("aws"));
    const zone = boundary(graph, "5");
    const vpc = boundary(graph, "4");
    // A boundary goes around what its children draw: their fitted boxes.
    const web = fittedBox(graph.elements.find((e) => e.id === "6"));
    assert.equal(PROVIDER_BOUNDARY_PADDING, 25);
    assert.equal(zone.band.y, 0, "the band sits on top");
    assert.equal(web.x - zone.x, PROVIDER_BOUNDARY_PADDING);
    assert.equal(
        zone.y + zone.height - (web.y + web.height),
        PROVIDER_BOUNDARY_PADDING,
    );
    assert.equal(web.y - zone.y, zone.band.height + PROVIDER_BOUNDARY_PADDING);
    assert.equal(zone.x - vpc.x, PROVIDER_BOUNDARY_PADDING);
    assert.equal(vpc.metadata, undefined, "no [Deployment Node] line");
    assert.ok(vpc.name.y < web.y, "the name reads above the children");
});

test("a centered boundary style centers its name in the band", () => {
    const workspace = vpcWorkspace("oracle-cloud");
    workspace.model.deploymentNodes[0].tags =
        "Element,Deployment Node,Oracle Cloud Infrastructure - Region";
    const region = boundary(graphOf(workspace), "4");
    const left = region.name.x;
    const right = region.width - (region.name.x + region.name.width);
    assert.ok(Math.abs(left - right) <= 1, `${left} vs ${right}`);
});

test("the boundary spacing step keeps the provider gap between boundaries", () => {
    const graph = graphOf(vpcWorkspace("aws"));
    const vpc = boundary(graph, "4");
    const host = boundary(graph, "8");
    const gap = Math.max(
        host.x - (vpc.x + vpc.width),
        vpc.x - (host.x + host.width),
        host.y - (vpc.y + vpc.height),
        vpc.y - (host.y + host.height),
    );
    assert.ok(gap >= PROVIDER_BOUNDARY_PADDING, `${gap}`);
});

test("edges route orthogonally, solid and thin, in the catalog's edge color, else the foreground", () => {
    const [aws] = graphOf(vpcWorkspace("aws")).edges;
    assert.equal(aws.routing, "Orthogonal");
    assert.equal(aws.style, "Solid");
    assert.equal(aws.thickness, 2);
    assert.equal(aws.color, "#232F3E");
    const [google] = graphOf(vpcWorkspace("google-cloud")).edges;
    assert.equal(google.color, "#4284F3");
    const [dark] = graphOf(vpcWorkspace("aws"), "dark").edges;
    assert.equal(dark.color, "#FFFFFF");
});

test("the first listed provider style gives names and edges", () => {
    const graph = graphOf(vpcWorkspace("openshift, aws"));
    assert.equal(boundary(graph, "4").stroke, "#8C4FFF", "AWS still tags it");
    assert.equal(boundary(graph, "4").color, "#4C4C4C");
    assert.equal(graph.edges[0].color, "#4C4C4C");
});

test("a deployment node with no boundary style keeps its theme fill and colors", () => {
    const styled = {
        tag: "Deployment Node",
        stroke: "#111111",
        background: "#222222",
        color: "#333333",
        border: "Dotted",
        fromTheme: true,
    };
    const plain = boundary(graphOf(vpcWorkspace(undefined, [styled])), "8");
    const host = boundary(graphOf(vpcWorkspace("aws", [styled])), "8");
    for (const key of ["stroke", "background", "color", "border"])
        assert.equal(host[key], plain[key], `${key} stays the theme's`);
});

/* ------------------------------------------------------- color precedence */

const VPC_TAG = "Amazon Web Services - VPC";

test("the catalog beats a theme's style for the same tag", () => {
    const vpc = boundary(
        graphOf(
            vpcWorkspace("aws", [
                {
                    tag: VPC_TAG,
                    stroke: "#111111",
                    background: "#222222",
                    color: "#333333",
                    border: "Dotted",
                    fromTheme: true,
                },
            ]),
        ),
        "4",
    );
    assert.equal(vpc.stroke, "#8C4FFF");
    assert.equal(vpc.background, "none");
    assert.equal(vpc.color, "#232F3E");
    assert.equal(vpc.border, "Solid");
});

test("the workspace's own style beats the catalog, attribute by attribute", () => {
    const vpc = boundary(
        graphOf(
            vpcWorkspace("aws", [
                { tag: VPC_TAG, stroke: "#111111", fromTheme: true },
                { tag: VPC_TAG, background: "#EEEEEE", border: "Dotted" },
                { tag: VPC_TAG, color: "#123456" },
            ]),
        ),
        "4",
    );
    assert.equal(vpc.stroke, "#8C4FFF", "the theme's stroke still loses");
    assert.equal(vpc.background, "#EEEEEE");
    assert.equal(vpc.border, "Dotted");
    assert.equal(vpc.color, "#123456");
});

test("a workspace style on a built-in tag ranks below the catalog", () => {
    const vpc = boundary(
        graphOf(
            vpcWorkspace("aws", [
                { tag: "Element", stroke: "#111111", border: "Dotted" },
                { tag: "Deployment Node", color: "#123456" },
            ]),
        ),
        "4",
    );
    assert.equal(vpc.stroke, "#8C4FFF", "Element's stroke loses");
    assert.equal(vpc.border, "Solid", "Element's border loses");
    assert.equal(vpc.color, "#232F3E", "Deployment Node's color loses");
});

test("a workspace style on an author's own tag beats the catalog", () => {
    const workspace = vpcWorkspace("aws", [
        { tag: "Production", stroke: "#123456" },
    ]);
    workspace.model.deploymentNodes[0].tags += ",Production";
    assert.equal(boundary(graphOf(workspace), "4").stroke, "#123456");
});

test("the workspace's own relationship style beats the catalog's edges, on the author's own tags only", () => {
    const styled = (styles) => {
        const workspace = vpcWorkspace("aws", [], styles);
        workspace.model.softwareSystems[0].containers[0].relationships[0].tags =
            "Relationship,Sync";
        return graphOf(workspace).edges[0];
    };
    assert.equal(
        styled([{ tag: "Relationship", color: "#ABCDEF" }]).color,
        "#232F3E",
        "a style on the built-in Relationship tag loses",
    );
    assert.equal(
        styled([
            { tag: "Relationship", color: "#111111", fromTheme: true },
            { tag: "Sync", color: "#ABCDEF" },
        ]).color,
        "#ABCDEF",
    );
});

/* ----------------------------------------------------- views left alone */

/** `graph` without what only says which view it is. */
const drawing = ({ key: _key, title: _title, ...graph }) => graph;

test("a deployment view without the property, or naming no known style, draws as before", () => {
    const plain = graphOf(vpcWorkspace(undefined));
    assert.deepEqual(drawing(graphOf(vpcWorkspace("gcp"))), drawing(plain));
    const vpc = boundary(plain, "4");
    assert.notEqual(vpc.band.y, 0, "the band stays at the bottom");
    assert.notEqual(vpc.stroke, "#8C4FFF");
});

test("the AWS fixture's C4 view with the property draws as it would without it", () => {
    const workspace = fixture("aws-provider-style");
    const styled = buildGraph(
        new WorkspaceModel(workspace),
        "Containers",
        "light",
        LABELS,
    );
    delete workspace.views.containerViews[0].properties;
    const plain = buildGraph(
        new WorkspaceModel(workspace),
        "Containers",
        "light",
        LABELS,
    );
    assert.deepEqual(styled, plain);
});

test("the AWS fixture's view with an unknown style draws in the C4 look", () => {
    const workspace = fixture("aws-provider-style");
    const model = new WorkspaceModel(workspace);
    assert.equal(
        providerStyleOf(resolveView(model, "UnknownStyleDeployment")),
        undefined,
    );
    assert.ok(
        providerStyleOf(resolveView(model, "AmazonWebServicesDeployment")),
    );
});
