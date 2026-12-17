/**
 * Icon-only elements (ADR 34): icon on top, name below, no box, fitted to
 * what they draw, with a Tabler fallback icon and its notice.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importSrc, srcTest as test } from "./support/ts.js";

const { WorkspaceModel } = await importSrc("model/index");
const { buildGraph } = await importSrc("engine/react-flow/graph");
const { estimateText } = await importSrc("engine/geometry/boundary");
const { ICON_SIZE, SIDE_PADDING } = await importSrc("engine/geometry/label");
const { fallbackIcon, fallbackIconNotice } = await importSrc(
    "engine/react-flow/fallback-icons",
);
const { iconRect, LEAF_WIDTH, leafSize, nameRect, wrapLeafLines } =
    await importSrc("engine/react-flow/leaf");

const LABELS = { descriptions: true, technologies: true };

/** An SVG data URI's markup. */
const svgOf = (uri) => decodeURIComponent(uri.slice(uri.indexOf(",") + 1));

const ICON = "data:image/svg+xml,%3Csvg%20fill%3D%22%23FF9900%22%2F%3E";

/**
 * A VPC holding web and database (cylinder) container instances, a software
 * system instance, an infrastructure node and an empty host.
 */
function workspace(style, styles = []) {
    return {
        name: "Icons",
        model: {
            softwareSystems: [
                {
                    id: "1",
                    name: "System",
                    tags: "Element,Software System",
                    containers: [
                        {
                            id: "2",
                            name: "orders-api-gateway-service",
                            description: "Takes orders",
                            technology: "Go",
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
                        {
                            id: "3",
                            name: "Database",
                            tags: "Element,Container,Database",
                        },
                    ],
                },
                { id: "11", name: "Payments", tags: "Element,Software System" },
            ],
            deploymentNodes: [
                {
                    id: "4",
                    name: "Main VPC",
                    environment: "Live",
                    tags: "Element,Deployment Node,Amazon Web Services - VPC",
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
                        {
                            id: "7",
                            containerId: "3",
                            environment: "Live",
                            instanceId: 1,
                            tags: "Container Instance",
                        },
                    ],
                    softwareSystemInstances: [
                        {
                            id: "12",
                            softwareSystemId: "11",
                            environment: "Live",
                            instanceId: 1,
                            tags: "Software System Instance",
                        },
                    ],
                    infrastructureNodes: [
                        {
                            id: "13",
                            name: "Load balancer",
                            environment: "Live",
                            tags: "Element,Infrastructure Node,Edge",
                        },
                    ],
                    children: [
                        {
                            id: "14",
                            name: "Spare host",
                            environment: "Live",
                            tags: "Element,Deployment Node",
                            instances: "1",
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
                    elements: ["4", "6", "7", "12", "13", "14"].map((id) => ({
                        id,
                        x: 0,
                        y: 0,
                    })),
                    relationships: [{ id: "10" }],
                },
            ],
            configuration: {
                styles: {
                    elements: [
                        { tag: "Database", shape: "Cylinder", icon: ICON },
                        ...styles,
                    ],
                },
            },
        },
    };
}

const graphOf = (source, scheme = "light") =>
    buildGraph(new WorkspaceModel(source), "Live", scheme, LABELS);

const element = (graph, id) => graph.elements.find((e) => e.id === id);

/* ------------------------------------------------------------ icon-only */

test("every element draws its box at zero opacity, its icon on top, its name below in the foreground, with no description", () => {
    const graph = graphOf(workspace("aws"));
    for (const id of ["6", "7", "12", "13", "14"]) {
        const box = element(graph, id);
        assert.equal(box.opacity, 0, id);
        assert.equal(box.iconPosition, "Top", id);
        assert.equal(box.description, "", id);
        assert.equal(box.metadata, "", id);
        assert.equal(box.color, "#232F3E", id);
        assert.equal(box.iconOnly, true, id);
        assert.ok(box.icon, id);
    }
    assert.equal(
        element(graphOf(workspace("aws"), "dark"), "6").color,
        "#FFFFFF",
    );
});

test("any shape draws as a Box", () => {
    const database = element(graphOf(workspace("aws")), "7");
    assert.equal(database.shape, "Box");
});

test("the workspace's own text color beats the foreground", () => {
    const graph = graphOf(
        workspace("aws", [
            { tag: "Container Instance", color: "#111111", fromTheme: true },
            { tag: "Element", color: "#FEDCBA" },
            { tag: "Edge", color: "#ABCDEF" },
        ]),
    );
    assert.equal(element(graph, "6").color, "#232F3E", "a theme's color loses");
    assert.equal(element(graph, "12").color, "#232F3E", "a built-in tag loses");
    assert.equal(element(graph, "13").color, "#ABCDEF");
});

test("a view without a provider style keeps its boxes", () => {
    const graph = graphOf(workspace(undefined));
    const web = element(graph, "6");
    assert.equal(web.opacity, 1);
    assert.equal(web.description, "Takes orders");
    assert.equal(web.iconOnly, undefined);
    assert.equal(web.icon, undefined, "no fallback icon");
    assert.equal(element(graph, "7").shape, "Cylinder");
    assert.deepEqual(graph.warnings, []);
});

test("edges end on the icon", () => {
    const graph = graphOf(workspace("aws"));
    const [edge] = graph.edges;
    const ends = [
        [edge.source, element(graph, "6")],
        [edge.target, element(graph, "7")],
    ];
    for (const [point, box] of ends) {
        const icon = iconRect(box);
        const left = box.x + icon.x;
        const top = box.y + icon.y;
        assert.ok(
            point.x >= left - 1 &&
                point.x <= left + icon.width + 1 &&
                point.y >= top - 1 &&
                point.y <= top + icon.height + 1,
            `${JSON.stringify(point)} off the icon of ${box.id}`,
        );
    }
});

test("an edge that comes from below ends under the name, not on the icon", () => {
    const source = workspace("aws");
    const [view] = source.views.deploymentViews;
    delete view.automaticLayout;
    view.elements = view.elements.map((e) =>
        e.id === "7" ? { ...e, x: 600 } : e,
    );
    view.relationships = [{ id: "10", vertices: [{ x: 720, y: 600 }] }];
    const graph = graphOf(source);
    const [edge] = graph.edges;
    const target = element(graph, "7");
    const name = nameRect(target);
    assert.equal(edge.target.x, 720);
    assert.equal(edge.target.y, target.y + name.y + name.height);
});

/* ----------------------------------------------------------- fitted size */

test("an icon-only element wraps its text in a 180-wide column", () => {
    assert.equal(LEAF_WIDTH - 2 * SIDE_PADDING, 180);
    const box = element(graphOf(workspace("aws")), "6");
    assert.ok(box.width <= LEAF_WIDTH, `${box.width}`);
    assert.ok(box.width >= ICON_SIZE, `${box.width}`);
});

test("a name breaks after its hyphens as well as at its spaces", () => {
    const lines = wrapLeafLines(
        "orders-api-gateway-service",
        180,
        25,
        true,
        estimateText,
    );
    assert.ok(lines.length > 1, JSON.stringify(lines));
    assert.equal(lines.join(""), "orders-api-gateway-service");
    for (const line of lines.slice(0, -1)) assert.match(line, /-$/);
    assert.deepEqual(wrapLeafLines("Web app", 180, 25, true, estimateText), [
        "Web app",
    ]);
});

test("a hyphen before a digit, or at a word's start, is no break", () => {
    const narrow = (text) => wrapLeafLines(text, 1, 25, true, estimateText);
    assert.deepEqual(narrow("db-0"), ["db-0"]);
    assert.deepEqual(narrow("-x"), ["-x"]);
    assert.deepEqual(narrow("a-b c"), ["a-", "b", "c"]);
});

test("a name with a word wider than the column counts the lines it breaks into", () => {
    const measure = estimateText;
    const one = leafSize({ name: "store", metadata: "", icon: true }, measure);
    const long = leafSize(
        { name: "store.example.com.long-domain", metadata: "", icon: true },
        measure,
    );
    const word = leafSize(
        { name: "store.example.commerce", metadata: "", icon: true },
        measure,
    );
    assert.ok(
        word.height > one.height,
        `a word wider than the column breaks onto two lines: ${word.height} vs ${one.height}`,
    );
    assert.ok(long.height >= word.height);
});

test("a kebab-case name's box holds every line it wraps to, and its icon", () => {
    const measure = estimateText;
    const long = leafSize(
        { name: "orders-api-gateway-service", metadata: "", icon: true },
        measure,
    );
    const short = leafSize(
        { name: "orders", metadata: "", icon: true },
        measure,
    );
    // Split at spaces only, the name is one line and the box one line short.
    assert.ok(long.height > short.height, `${long.height} vs ${short.height}`);
    assert.ok(long.width <= LEAF_WIDTH);
    const metadata = leafSize(
        { name: "orders", metadata: "amazon-rds-mysql-primary", icon: true },
        measure,
    );
    assert.ok(metadata.height > short.height);
});

test("an icon-only element's box and fitted box take whole heights", () => {
    const cases = [
        { name: "Web", metadata: "" },
        { name: "orders-api-gateway-service", metadata: "Amazon RDS / MySQL" },
        { name: "A", metadata: "B", indicators: true },
    ];
    for (const leaf of cases) {
        const { height, fitted } = leafSize(
            { ...leaf, icon: true },
            estimateText,
        );
        assert.ok(Number.isInteger(height), `${leaf.name}: ${height}`);
        assert.ok(
            Number.isInteger(fitted.height),
            `${leaf.name}: ${fitted.height}`,
        );
    }
});

test("an element with indicators keeps room for their row", () => {
    const plain = leafSize(
        { name: "orders", metadata: "", icon: true },
        estimateText,
    );
    const indicated = leafSize(
        { name: "orders", metadata: "", icon: true, indicators: true },
        estimateText,
    );
    assert.ok(indicated.height > plain.height);
});

/* -------------------------------------------------------- fallback icons */

test("an element with no icon draws a Tabler icon in currentColor by its type", () => {
    const expected = {
        Person: "user",
        SoftwareSystem: "box",
        SoftwareSystemInstance: "box",
        Container: "container",
        ContainerInstance: "container",
        Component: "puzzle",
        InfrastructureNode: "server",
        DeploymentNode: "server",
    };
    for (const [type, name] of Object.entries(expected)) {
        const svg = svgOf(fallbackIcon(type));
        assert.match(svg, new RegExp(`icon-tabler-${name}\\b`), type);
        assert.match(svg, /stroke="currentColor"/, type);
    }
    assert.equal(fallbackIcon("Custom"), undefined);
});

test("the fallback server icon is Tabler's, as the self-hosted theme carries it", () => {
    const theme = JSON.parse(
        readFileSync(
            new URL("../themes/self-hosted.json", import.meta.url),
            "utf-8",
        ),
    );
    const server = theme.elements.find(
        (style) => style.tag === "Self-hosted - Server",
    );
    const paths = (svg) => [...svg.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]);
    assert.deepEqual(
        paths(svgOf(fallbackIcon("DeploymentNode"))),
        paths(svgOf(server.icon)),
        "the fallback draws the paths Tabler Icons 3.59.0 ships",
    );
});

test("a provider view draws the fallback icon in the element's text color", () => {
    const graph = graphOf(workspace("aws"));
    const web = svgOf(element(graph, "6").icon);
    assert.match(web, /icon-tabler-container\b/);
    assert.match(web, /color="#232F3E"/);
    assert.match(svgOf(element(graph, "12").icon), /icon-tabler-box\b/);
    assert.match(svgOf(element(graph, "13").icon), /icon-tabler-server\b/);
    assert.match(svgOf(element(graph, "14").icon), /icon-tabler-server\b/);
    const dark = svgOf(element(graphOf(workspace("aws"), "dark"), "6").icon);
    assert.match(dark, /color="#FFFFFF"/);
});

test("an element with an icon of its own keeps it", () => {
    const database = element(graphOf(workspace("aws")), "7");
    assert.equal(database.icon, ICON);
});

test("the view warns once, naming the elements that got a fallback icon", () => {
    const { warnings } = graphOf(workspace("aws"));
    assert.deepEqual(warnings, [
        'View "Live": "orders-api-gateway-service", "Payments", "Load balancer" and "Spare host" have no icon, so they draw a fallback icon.',
    ]);
});

test("a deployment node drawn as an element shows its count after its name, clear of its icon", () => {
    const source = workspace("aws");
    source.model.deploymentNodes[0].children[0].instances = "3";
    const spare = element(graphOf(source), "14");
    assert.equal(spare.name, "Spare host ×3");
    assert.equal(spare.instances, undefined, "no count drawn inside the box");
});

test("the notice names an element by its own name, without its count", () => {
    const source = workspace("aws");
    source.model.deploymentNodes[0].children[0].instances = "3";
    const [notice] = graphOf(source).warnings;
    assert.match(notice, /"Spare host"/);
    assert.doesNotMatch(notice, /×3/);
});

test("the notice is the same in both schemes for an element with an icon in one", () => {
    const darkOnly = [
        { tag: "Infrastructure Node", icon: ICON, colorScheme: "Dark" },
    ];
    const light = graphOf(workspace("aws", darkOnly)).warnings;
    const dark = graphOf(workspace("aws", darkOnly), "dark").warnings;
    assert.deepEqual(dark, light);
    assert.match(light[0], /"Load balancer"/);
});

test("the notice names one element in the singular, and none with no names", () => {
    assert.equal(
        fallbackIconNotice("Live", ["Web"]),
        'View "Live": "Web" has no icon, so it draws a fallback icon.',
    );
    assert.equal(fallbackIconNotice("Live", []), undefined);
});

/* ---------------------------------------------------------------- export */

test("the export breaks an icon-only name after its hyphens, as the page does", async () => {
    const { exportSvg } = await importSrc("engine/react-flow/export-svg");
    const { exportFrame } = await importSrc("engine/geometry/canvas");
    const graph = graphOf(workspace("aws"));
    const { svg } = exportSvg({
        graph,
        frame: exportFrame(undefined, graph.bounds),
        titleBlock: { view: "Live", description: "", user: "", modified: "" },
        text: {
            measure: estimateText,
            ascent: 0.9,
            descent: 0.22,
            family: "Helvetica, Arial, sans-serif",
            fontFaces: "",
        },
    });
    const web = svg.match(
        /data-element-id="6"[\s\S]*?data-label="name">(.*?)<\/g>/,
    );
    assert.ok(web, "the web element's name");
    const lines = [...web[1].matchAll(/<text [^>]*>(.*?)<\/text>/g)].map(
        ([, line]) => line,
    );
    const box = element(graph, "6");
    assert.deepEqual(
        lines,
        wrapLeafLines(
            box.name,
            box.content.width - 2 * SIDE_PADDING,
            25.25,
            true,
            estimateText,
        ),
    );
    for (const line of lines.slice(0, -1)) assert.match(line, /-$/);
});

test("the export draws an icon-only element's icon where its edges end, whatever its text measures", async () => {
    const { exportSvg } = await importSrc("engine/react-flow/export-svg");
    const { exportFrame } = await importSrc("engine/geometry/canvas");
    const graph = graphOf(workspace("aws"));
    // A font that measures every line narrower than the estimate the box
    // was sized by, as a browser's often does.
    const narrow = (text, size, bold) => estimateText(text, size, bold) / 2;
    const { svg } = exportSvg({
        graph,
        frame: exportFrame(undefined, graph.bounds),
        titleBlock: { view: "Live", description: "", user: "", modified: "" },
        text: {
            measure: narrow,
            ascent: 0.9,
            descent: 0.22,
            family: "Helvetica, Arial, sans-serif",
            fontFaces: "",
        },
    });
    for (const id of ["6", "13", "14"]) {
        const box = element(graph, id);
        const drawn = svg.match(
            new RegExp(`data-element-id="${id}"[\\s\\S]*?<image ([^>]*)>`),
        );
        assert.ok(drawn, `element ${id} draws its icon`);
        const y = Number(drawn[1].match(/\by="([^"]+)"/)[1]);
        assert.ok(
            Math.abs(y - (box.y + iconRect(box).y)) < 0.01,
            `element ${id}: icon at ${y}, edges end at ${box.y + iconRect(box).y}`,
        );
    }
});
