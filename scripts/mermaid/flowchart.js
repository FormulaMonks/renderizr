/**
 * Turns Mermaid's parsed flowchart (`FlowDB`) into the plain model the page
 * sizes, lays out and styles (spec: Parsing in the build).
 */

import { checkCss, checkEdgeCss, NODE_CSS } from "./styling.js";
import { NotDrawnYet } from "./warnings.js";

const HTML_TAG = /<(?!br\s*\/?>)\/?[a-z][^>]*>/i;

/** Spec: Shapes. */
const SHAPES = {
    squareRect: "Box",
    rect: "Box",
    rectangle: "Box",
    proc: "Box",
    process: "Box",
    rounded: "RoundedBox",
    roundedRect: "RoundedBox",
    event: "RoundedBox",
    diamond: "Diamond",
    question: "Diamond",
    diam: "Diamond",
    decision: "Diamond",
    circle: "Circle",
    circ: "Circle",
    cylinder: "Cylinder",
    cyl: "Cylinder",
    database: "Cylinder",
    db: "Cylinder",
    hexagon: "Hexagon",
    hex: "Hexagon",
    prepare: "Hexagon",
};

/** What the ignored-styling warning calls a shape that falls back to a rectangle. */
const FALLBACK_NAMES = {
    odd: "asymmetric",
    lean_right: "parallelogram",
    lean_left: "parallelogram",
    trapezoid: "trapezoid",
    inv_trapezoid: "trapezoid",
    doublecircle: "double circle",
};

const ENDS = {
    none: "none",
    arrow_open: "none",
    arrow_point: "arrow",
    arrow_circle: "circle",
    arrow_cross: "cross",
};

/** An unknown end fails the diagram (spec: End markers). */
function endOf(type) {
    const end = Object.hasOwn(ENDS, type) ? ENDS[type] : undefined;
    if (!end) throw new NotDrawnYet(`the arrow end "${type}"`);
    return end;
}

const DIRECTIONS = { TB: "TB", TD: "TB", BT: "BT", LR: "LR", RL: "RL" };

const ENTITIES = {
    quot: '"',
    amp: "&",
    lt: "<",
    gt: ">",
    apos: "'",
    nbsp: " ",
};

const entity = (__, name) =>
    /^\d+$/.test(name)
        ? String.fromCodePoint(Number(name))
        : (ENTITIES[name] ?? `#${name};`);

function withoutTags(text) {
    let previous;
    let current = text;
    do {
        previous = current;
        current = current.replace(/<[^>]*>/g, "");
    } while (current !== previous);
    return current;
}

/** Structurizr's `mermaid <viewKey>` export writes HTML into its labels. */
export function plainLabel(label) {
    return withoutTags(
        String(label ?? "")
            .replace(/<br\s*\/?>/gi, "\n")
            .replace(/<\/(div|p|li|h\d)>/gi, "\n"),
    )
        .replace(/[#&](\w+);/g, entity)
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .join("\n")
        .replace(/^"([\s\S]*)"$/, "$1");
}

function labelOf(item, ignored) {
    if (HTML_TAG.test(String(item.label ?? item.title ?? "")))
        ignored.add("htmlLabels");
    let label = plainLabel(item.label ?? item.title);
    if (/(^|\s)fa[bklrs]?:fa-[\w-]+/.test(label)) {
        ignored.add("fa: icons");
        label = label
            .replace(/(^|\s)fa[bklrs]?:fa-[\w-]+/g, " ")
            .replace(/ {2,}/g, " ")
            .trim();
    }
    if (item.labelType === "markdown" && /\*|__?\w/.test(label)) {
        ignored.add("Markdown strings");
        label = label.replace(/\*\*|__|\*|(?<=\s|^)_|_(?=\s|$)/g, "");
    }
    return label;
}

const classesOf = (value) =>
    String(value ?? "")
        .split(/\s+/)
        .filter((c) => c && c !== "default" && c !== "clickable");

/**
 * Edges take their source order as ids, as `linkStyle` counts them (spec:
 * The view model).
 */
export function readFlowchart(db, ignored) {
    const { nodes: items, edges: links } = db.getData();
    const groups = new Set(items.filter((n) => n.isGroup).map((n) => n.id));
    const directions = new Map(
        db.getSubGraphs().map((subgraph) => [subgraph.id, subgraph.dir]),
    );

    const subgraphs = [];
    const nodes = [];
    for (const item of items) {
        const parent = item.parentId && { parent: item.parentId };
        checkCss(item.cssStyles, NODE_CSS, ignored);
        if (item.isGroup) {
            const direction = DIRECTIONS[directions.get(item.id)];
            subgraphs.push({
                id: item.id,
                label: labelOf(item, ignored),
                ...parent,
                ...(direction && { direction }),
                classes: classesOf(item.cssClasses),
                styles: item.cssStyles ?? [],
            });
            continue;
        }
        // A callback runs the page's own script; only a link leads anywhere.
        if (db.vertices?.get(item.id)?.haveCallback)
            ignored.add("click callbacks");
        const shape = SHAPES[item.shape];
        if (!shape)
            ignored.add(`shape "${FALLBACK_NAMES[item.shape] ?? item.shape}"`);
        nodes.push({
            id: item.id,
            label: labelOf(item, ignored) || item.id,
            shape: shape ?? "Box",
            ...parent,
            classes: classesOf(item.cssClasses),
            styles: item.cssStyles ?? [],
            ...(item.link && { link: item.link }),
            ...(item.linkTarget && { linkTarget: item.linkTarget }),
            ...(item.tooltip && { tooltip: item.tooltip }),
        });
    }

    const edges = [];
    for (const [index, link] of links.entries()) {
        if (groups.has(link.start) || groups.has(link.end)) {
            throw new NotDrawnYet("an edge to a subgraph");
        }
        if (link.pattern === "invisible") {
            ignored.add("invisible links");
            continue;
        }
        if ((link.minlen ?? 1) > 1) ignored.add("link length");
        if (link.animate !== undefined) ignored.add("animate");
        if (link.animation !== undefined) ignored.add("animation");
        checkEdgeCss(link.style, ignored);
        edges.push({
            id: String(index),
            source: link.start,
            target: link.end,
            label: labelOf(link, ignored),
            line:
                link.pattern === "dotted" || link.pattern === "thick"
                    ? link.pattern
                    : "normal",
            start: endOf(link.arrowTypeStart),
            end: endOf(link.arrowTypeEnd),
            styles: link.style ?? [],
        });
    }

    for (const definition of db.getClasses().values())
        checkCss(definition.styles, NODE_CSS, ignored);
    const classDefs = Object.fromEntries(
        [...db.getClasses()].map(([name, definition]) => [
            name,
            definition.styles ?? [],
        ]),
    );

    return {
        kind: "flowchart",
        direction: DIRECTIONS[db.getDirection()] ?? "TB",
        nodes,
        edges,
        subgraphs,
        classDefs,
    };
}
