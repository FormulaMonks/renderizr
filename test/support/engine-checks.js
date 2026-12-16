/**
 * The rules an engine report is held to (spec 15.1 and 15.2), each returning its problems as sentences.
 * Geometry is worked out here, never read from the engine, so a check cannot pass on the engine's word.
 */

import { importSrc } from "./ts.js";

const { findElementStyle, resolveView } = await importSrc("model/index");

export const OUTLINE_TOLERANCE = 1;

/* ------------------------------------------------- what resolveView says */

/**
 * Repeats `shapeSize` on purpose, as an oracle independent of the engine:
 * upstream derives a Circle, Diamond or Hexagon's height from its width.
 */
function upstreamBox(shape, width, height) {
    if (shape === "Circle" || shape === "Diamond") {
        return { width, height: width };
    }
    if (shape === "Hexagon") {
        return { width, height: Math.floor((width * Math.sqrt(3)) / 2) };
    }
    return { width, height };
}

/**
 * What `resolveView` says the engine should draw for `key`, without the
 * relationships ending at a boundary, which the engine skips (spec 10.6).
 */
export function expectedDrawing(model, key) {
    const view = resolveView(model, key);
    if (!view) throw new Error(`The workspace has no view "${key}"`);

    const boundaries = new Set(view.boundaries.map((boundary) => boundary.id));
    const unplaced = new Set(view.unplaced);
    const elements = view.elements
        .filter((placed) => !boundaries.has(placed.id))
        .map((placed) => {
            const style = findElementStyle(model, placed.element, "Light");
            return {
                id: placed.id,
                x: placed.x,
                y: placed.y,
                ...upstreamBox(style.shape, style.width, style.height),
                placed: !unplaced.has(placed.id),
            };
        });
    const drawn = new Set(elements.map((element) => element.id));
    const edges = view.relationships
        .filter(
            ({ relationship }) =>
                drawn.has(relationship.sourceId) &&
                drawn.has(relationship.destinationId),
        )
        .map((placed) => placed.id);

    return {
        layout: view.layout,
        elements,
        boundaries: [...boundaries],
        nesting: Object.fromEntries(
            view.boundaries.map((boundary) => [boundary.id, boundary.children]),
        ),
        edges,
    };
}

export const isAutomatic = (expected) => expected.layout === "automatic";

/* ------------------------------------------------------------ the same ids */

const shortfall = (left, right) => {
    const remaining = [...right];
    const missing = [];
    for (const id of left) {
        const at = remaining.indexOf(id);
        if (at === -1) missing.push(id);
        else remaining.splice(at, 1);
    }
    return missing;
};

const differences = (kind, wanted, drawn) => [
    ...shortfall(wanted, drawn).map(
        (id) => `${kind} ${id} should be drawn and is not`,
    ),
    ...shortfall(drawn, wanted).map(
        (id) => `${kind} ${id} is drawn but should not be`,
    ),
];

export const sameElementsAndEdgesAsResolved = (report, expected) => [
    ...differences(
        "element",
        expected.elements.map((element) => element.id),
        report.elements.map((element) => element.id),
    ),
    ...differences(
        "edge",
        expected.edges,
        report.edges.map((edge) => edge.id),
    ),
];

/** Apart from the elements and edges, so a view without boundaries yet still checks those. */
export const sameBoundariesAsResolved = (report, expected) =>
    differences(
        "boundary",
        expected.boundaries,
        report.boundaries.map((boundary) => boundary.id),
    );

/* ----------------------------------------------------------- stored layout */

export function storedElementsInPlace(report, expected) {
    if (isAutomatic(expected)) return [];
    const drawn = new Map(
        report.elements.map((element) => [element.id, element]),
    );
    const problems = [];
    for (const want of expected.elements) {
        const got = drawn.get(want.id);
        if (!want.placed || !got) continue;
        const same = ["x", "y", "width", "height"].every(
            (field) => got[field] === want[field],
        );
        if (!same) {
            problems.push(
                `element ${want.id} is drawn at ${describeBox(got)}, not its stored ${describeBox(want)}`,
            );
        }
    }
    return problems;
}

const describeBox = ({ x, y, width, height }) =>
    `${width}×${height} at (${x}, ${y})`;

/* ---------------------------------------------------------------- overlaps */

const overlap = (a, b) =>
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height;

export function noOverlappingElements(report, expected) {
    if (!isAutomatic(expected)) return [];
    const problems = [];
    const { elements } = report;
    for (let i = 0; i < elements.length; i++) {
        for (let j = i + 1; j < elements.length; j++) {
            if (overlap(elements[i], elements[j])) {
                problems.push(
                    `elements ${elements[i].id} and ${elements[j].id} overlap`,
                );
            }
        }
    }
    return problems;
}

/* -------------------------------------------------------------- boundaries */

const INSIDE_TOLERANCE = 1e-6;

const inside = (inner, outer) =>
    inner.x >= outer.x - INSIDE_TOLERANCE &&
    inner.y >= outer.y - INSIDE_TOLERANCE &&
    inner.x + inner.width <= outer.x + outer.width + INSIDE_TOLERANCE &&
    inner.y + inner.height <= outer.y + outer.height + INSIDE_TOLERANCE;

/**
 * Nesting comes from `expected.nesting`, so the engine cannot pass by leaving
 * an element out of the children it reports.
 */
export function elementsInsideBoundaries(report, expected) {
    const boxes = new Map(
        [...report.elements, ...report.boundaries].map((item) => [
            item.id,
            item,
        ]),
    );
    const nesting =
        expected?.nesting ??
        Object.fromEntries(
            report.boundaries.map((boundary) => [
                boundary.id,
                boundary.children,
            ]),
        );
    const within = (id, found = new Set()) => {
        for (const child of nesting[id] ?? []) {
            if (found.has(child)) continue;
            found.add(child);
            within(child, found);
        }
        return found;
    };
    const problems = [];
    for (const boundary of report.boundaries) {
        for (const id of within(boundary.id)) {
            const child = boxes.get(id);
            if (child && !inside(child, boundary)) {
                problems.push(`${id} pokes out of boundary ${boundary.id}`);
            }
        }
    }
    return problems;
}

/** Dagre never sizes a boundary (spec 7.1), so this holds the engine to making room for them. */
export function noOverlappingBoundaries(report, expected) {
    if (expected && !isAutomatic(expected)) return [];
    const nesting =
        expected?.nesting ??
        Object.fromEntries(
            report.boundaries.map((boundary) => [
                boundary.id,
                boundary.children,
            ]),
        );
    const parent = new Map();
    for (const [id, children] of Object.entries(nesting))
        for (const child of children) parent.set(child, id);
    const round = (outer, id) => {
        const seen = new Set();
        for (let p = parent.get(id); p && !seen.has(p); p = parent.get(p)) {
            if (p === outer) return true;
            seen.add(p);
        }
        return false;
    };
    const problems = [];
    const { boundaries, elements } = report;
    for (let i = 0; i < boundaries.length; i++) {
        const a = boundaries[i];
        for (const b of boundaries.slice(i + 1)) {
            if (round(a.id, b.id) || round(b.id, a.id)) continue;
            if (overlap(a, b)) {
                problems.push(`boundaries ${a.id} and ${b.id} overlap`);
            }
        }
        for (const element of elements) {
            if (round(a.id, element.id)) continue;
            if (overlap(a, element)) {
                problems.push(
                    `boundary ${a.id} overlaps element ${element.id}, which it is not drawn around`,
                );
            }
        }
    }
    return problems;
}

/* --------------------------------------------------------------- edge ends */

/*
 * Shapes are outlined as the filled regions the vendored `structurizr-diagram.js` draws,
 * not from the engine's shape modules, so a misplaced edge end fails here.
 */

const ELLIPSE_POINTS = 360;

function arcPoints(cx, cy, rx, ry, start, end) {
    const steps = Math.max(
        2,
        Math.ceil((Math.abs(end - start) / (2 * Math.PI)) * ELLIPSE_POINTS),
    );
    return Array.from({ length: steps + 1 }, (_, i) => {
        const angle = start + ((end - start) * i) / steps;
        return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
    });
}

const ellipseRegion = (cx, cy, rx, ry) =>
    arcPoints(cx, cy, rx, ry, 0, 2 * Math.PI).slice(0, -1);

function rectRegion(x, y, width, height, r = 0) {
    const radius = Math.max(0, Math.min(r, width / 2, height / 2));
    if (radius === 0) {
        return [
            { x, y },
            { x: x + width, y },
            { x: x + width, y: y + height },
            { x, y: y + height },
        ];
    }
    const quarter = Math.PI / 2;
    const left = x + radius;
    const right = x + width - radius;
    const top = y + radius;
    const bottom = y + height - radius;
    return [
        ...arcPoints(right, top, radius, radius, -quarter, 0),
        ...arcPoints(right, bottom, radius, radius, 0, quarter),
        ...arcPoints(left, bottom, radius, radius, quarter, 2 * quarter),
        ...arcPoints(left, top, radius, radius, 2 * quarter, 3 * quarter),
    ];
}

const polygonRegion = (...points) => points.map(([x, y]) => ({ x, y }));

/** Upstream's lid and end caps are ellipses 60 deep. */
const CAP = 30;

const capDepth = (length) => Math.min(CAP, length / 2);

const bodyTop = (height) => 0.4 * height;

/**
 * Upstream's fixed radii, insets and cap depths overrun a small box, so each
 * one here shrinks with the box.
 */
const SHAPE_REGIONS = {
    Box: (w, h) => [rectRegion(0, 0, w, h, 1)],
    RoundedBox: (w, h) => [rectRegion(0, 0, w, h, 20)],
    Circle: (w, h) => {
        const r = Math.min(w, h) / 2;
        return [ellipseRegion(w / 2, h / 2, r, r)];
    },
    Ellipse: (w, h) => [ellipseRegion(w / 2, h / 2, w / 2, h / 2)],
    Hexagon: (w, h) => [
        polygonRegion(
            [w / 4, 0],
            [(3 * w) / 4, 0],
            [w, h / 2],
            [(3 * w) / 4, h],
            [w / 4, h],
            [0, h / 2],
        ),
    ],
    Diamond: (w, h) => [
        polygonRegion([w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]),
    ],
    Cylinder: (w, h) => {
        const cap = capDepth(h);
        return [
            ellipseRegion(w / 2, cap, w / 2, cap),
            rectRegion(0, cap, w, h - 2 * cap),
            ellipseRegion(w / 2, h - cap, w / 2, cap),
        ];
    },
    Bucket: (w, h) => {
        // The lid's lower half is its inner rim, inside the body, so only the upper half is filled;
        // the bottom is an arc whose chord, 0.8 of the width, joins the walls CAP above the bottom.
        const cap = capDepth(h);
        const chord = h - cap;
        const cy = chord - 0.6 * 2 * cap;
        return [
            arcPoints(w / 2, cap, w / 2, cap, Math.PI, 2 * Math.PI),
            polygonRegion(
                [0, cap],
                [w, cap],
                [0.9 * w, chord],
                [0.1 * w, chord],
            ),
            arcPoints(
                w / 2,
                cy,
                w / 2,
                2 * cap,
                Math.atan2(0.6, 0.8),
                Math.atan2(0.6, -0.8),
            ),
        ];
    },
    Pipe: (w, h) => {
        const cap = capDepth(w);
        return [
            ellipseRegion(cap, h / 2, cap, h / 2),
            rectRegion(cap, 0, w - 2 * cap, h),
            ellipseRegion(w - cap, h / 2, cap, h / 2),
        ];
    },
    Person: (w, h) => {
        const r = Math.min(w, h) / 4.5;
        const top = bodyTop(h);
        return [
            ellipseRegion(w / 2, top - 0.8 * r, r, r),
            rectRegion(0, top, w, h - top, 70),
        ];
    },
    Robot: (w, h) => {
        const side = Math.min(w, h) / 2.25;
        const top = bodyTop(h);
        const headX = (w - side) / 2;
        const headY = top - 0.9 * side;
        return [
            rectRegion(headX, headY, side, side, Math.min(30, 0.3875 * side)),
            rectRegion(
                (w - 1.25 * side) / 2,
                headY + (side - 0.225 * side) / 2,
                1.25 * side,
                0.225 * side,
                10,
            ),
            rectRegion(0, top, w, h - top, Math.min(30, 0.3 * h, headX)),
        ];
    },
    Folder: (w, h) => [
        rectRegion(Math.min(10, w / 12), 0, w / 3, h / 4, 10),
        rectRegion(0, h / 8, w, h - h / 8, Math.min(5, w / 4, (7 * h) / 32)),
    ],
    WebBrowser: (w, h) => [rectRegion(0, 0, w, h, 10)],
    Window: (w, h) => [rectRegion(0, 0, w, h, 10)],
    MobileDevicePortrait: (w, h) => [rectRegion(0, 0, w, h, 20)],
    MobileDeviceLandscape: (w, h) => [rectRegion(0, 0, w, h, 20)],
    Component: (w, h) => {
        const blockWidth = w / 6;
        const blockHeight = h / 8;
        const blockRadius = Math.min(5, w / 24);
        return [
            rectRegion(
                blockWidth / 2,
                0,
                w - blockWidth / 2,
                h,
                Math.min(10, 0.075 * h),
            ),
            rectRegion(
                0,
                0.6 * blockHeight,
                blockWidth,
                blockHeight,
                blockRadius,
            ),
            rectRegion(
                0,
                2 * blockHeight,
                blockWidth,
                blockHeight,
                blockRadius,
            ),
        ];
    },
    Shell: (w, h) => [rectRegion(0, 0, w, h, 10)],
    Terminal: (w, h) => [rectRegion(0, 0, w, h, 10)],
};

/** The shapes the harness outlines; anything else is drawn as a Box. */
export const OUTLINED_SHAPES = Object.keys(SHAPE_REGIONS);

export function elementOutline({ shape, x, y, width, height }) {
    const regions = (SHAPE_REGIONS[shape] ?? SHAPE_REGIONS.Box)(width, height);
    return regions.map((region) =>
        region.map((point) => ({ x: x + point.x, y: y + point.y })),
    );
}

const distanceToSegment = (point, a, b) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const t =
        length === 0
            ? 0
            : Math.max(
                  0,
                  Math.min(
                      1,
                      ((point.x - a.x) * dx + (point.y - a.y) * dy) / length,
                  ),
              );
    return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
};

function insideRegion(point, region) {
    let inside = false;
    for (let i = 0, j = region.length - 1; i < region.length; j = i++) {
        const a = region[i];
        const b = region[j];
        if (
            a.y > point.y !== b.y > point.y &&
            point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
        ) {
            inside = !inside;
        }
    }
    return inside;
}

function signedDistance(point, region) {
    let nearest = Number.POSITIVE_INFINITY;
    for (let i = 0; i < region.length; i++) {
        const a = region[i];
        const b = region[(i + 1) % region.length];
        nearest = Math.min(nearest, distanceToSegment(point, a, b));
    }
    return insideRegion(point, region) ? -nearest : nearest;
}

/**
 * Inside, the depth into the deepest region, so a side hidden inside another
 * region (the body's top under a Person's head) is not on the outline.
 */
export function distanceToOutline(point, regions) {
    return Math.abs(
        Math.min(...regions.map((region) => signedDistance(point, region))),
    );
}

export function edgeEndsOnOutlines(report) {
    const elements = new Map(
        report.elements.map((element) => [element.id, element]),
    );
    const problems = [];
    for (const edge of report.edges) {
        const ends = [
            ["source", edge.sourceId, edge.route[0]],
            ["target", edge.targetId, edge.route.at(-1)],
        ];
        for (const [end, id, point] of ends) {
            const element = elements.get(id);
            if (!element || !point) continue;
            const distance = distanceToOutline(point, elementOutline(element));
            if (distance > OUTLINE_TOLERANCE) {
                problems.push(
                    `edge ${edge.key}'s ${end} end is ${round(distance)} units off element ${id}'s ${element.shape} outline`,
                );
            }
        }
    }
    return problems;
}

const round = (value) => Math.round(value * 10) / 10;

/* --------------------------------------------------------------- avoidance */

/** Liang–Barsky clipping against `box` shrunk by the tolerance, so running along a side does not count. */
const crossesBox = (a, b, box) => {
    const left = box.x + OUTLINE_TOLERANCE;
    const right = box.x + box.width - OUTLINE_TOLERANCE;
    const top = box.y + OUTLINE_TOLERANCE;
    const bottom = box.y + box.height - OUTLINE_TOLERANCE;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    let enter = 0;
    let leave = 1;
    for (const [p, q] of [
        [-dx, a.x - left],
        [dx, right - a.x],
        [-dy, a.y - top],
        [dy, bottom - a.y],
    ]) {
        if (p === 0) {
            if (q < 0) return false;
            continue;
        }
        const t = q / p;
        if (p < 0) enter = Math.max(enter, t);
        else leave = Math.min(leave, t);
        if (enter > leave) return false;
    }
    return leave > enter;
};

/** Spec 10.2; boundaries are never obstacles. */
export function avoidsElements(report) {
    const problems = [];
    for (const edge of report.edges) {
        if (edge.routedByAuthor) continue;
        for (const element of report.elements) {
            if (element.id === edge.sourceId || element.id === edge.targetId) {
                continue;
            }
            const crossed = edge.route.some(
                (point, at) =>
                    at > 0 && crossesBox(edge.route[at - 1], point, element),
            );
            if (crossed) {
                problems.push(`edge ${edge.key} crosses element ${element.id}`);
            }
        }
    }
    return problems;
}

/* ------------------------------------------------------------- the console */

export const unexpectedLogs = (lines, known) =>
    lines.filter((line) => !known.some((pattern) => pattern.test(line)));

/* ------------------------------------------------------------------ timing */

export const readyInTime = (elapsed, limit) =>
    elapsed <= limit
        ? []
        : [`ready after ${Math.round(elapsed)} ms, over the ${limit} ms limit`];
