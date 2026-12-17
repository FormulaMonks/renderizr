/**
 * The large fixture of spec 15.3, item 4, from a seeded generator.
 * After a change here, write the committed copy again with `pnpm fixtures:large`.
 */

import { fileURLToPath } from "node:url";
import { writeFixture } from "./fixtures.js";

export const LARGE_LANDSCAPE_FIXTURE = fileURLToPath(
    new URL("../__fixtures__/large-landscape.json", import.meta.url),
);

export const AUTOMATIC_VIEW = "LargeLandscapeAutomatic";
export const STORED_VIEW = "LargeLandscapeStored";

// Spec 15.3.
const ELEMENTS = 300;
const RELATIONSHIPS = 600;
const GROUPS = 20;
/** The elements past `GROUPS * SYSTEMS_PER_GROUP` are people, in no group. */
const SYSTEMS_PER_GROUP = 14;
/** Relationships run to a later tier, so the landscape reads top to bottom. */
const TIERS = [1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3];
const WITHIN_GROUP_SHARE = 0.7;
const SEED = 51;

const GROUP_COLUMNS = 5;
const MEMBER_COLUMNS = 4;
const CELL_WIDTH = 700;
const CELL_HEIGHT = 650;
const GROUP_GAP = 500;
/** An element at (0,0) counts as unplaced (spec 7). */
const MARGIN = 100;

/** Mulberry32, uniform in [0, 1). */
export function random(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const pad = (number) => String(number).padStart(2, "0");

const groupOf = (index) =>
    index < GROUPS * SYSTEMS_PER_GROUP
        ? `Group ${pad(Math.floor(index / SYSTEMS_PER_GROUP) + 1)}`
        : null;

function storedPosition(index) {
    const blockWidth = MEMBER_COLUMNS * CELL_WIDTH + GROUP_GAP;
    const blockHeight =
        Math.ceil(SYSTEMS_PER_GROUP / MEMBER_COLUMNS) * CELL_HEIGHT + GROUP_GAP;
    if (index >= GROUPS * SYSTEMS_PER_GROUP) {
        const at = index - GROUPS * SYSTEMS_PER_GROUP;
        const columns = GROUP_COLUMNS * MEMBER_COLUMNS;
        return {
            x: MARGIN + (at % columns) * CELL_WIDTH,
            y:
                MARGIN +
                Math.ceil(GROUPS / GROUP_COLUMNS) * blockHeight +
                Math.floor(at / columns) * CELL_HEIGHT,
        };
    }
    const group = Math.floor(index / SYSTEMS_PER_GROUP);
    const member = index % SYSTEMS_PER_GROUP;
    return {
        x:
            MARGIN +
            (group % GROUP_COLUMNS) * blockWidth +
            (member % MEMBER_COLUMNS) * CELL_WIDTH,
        y:
            MARGIN +
            Math.floor(group / GROUP_COLUMNS) * blockHeight +
            Math.floor(member / MEMBER_COLUMNS) * CELL_HEIGHT,
    };
}

export function largeLandscape() {
    const next = random(SEED);
    const pick = (items) => items[Math.floor(next() * items.length)];

    const elements = Array.from({ length: ELEMENTS }, (_, index) => {
        const id = String(index + 1);
        const group = groupOf(index);
        return {
            id,
            tags: group ? "Element,Software System" : "Element,Person",
            name: group ? `System ${id}` : `Person ${id}`,
            description: group
                ? `Software system ${id} of the large landscape.`
                : `Uses the front-end systems of the landscape, person ${id}.`,
            ...(group ? { group } : {}),
            location: "Unspecified",
            relationships: [],
        };
    });
    const tierOf = (element) => {
        const index = Number(element.id) - 1;
        return element.group ? TIERS[index % SYSTEMS_PER_GROUP] : 0;
    };

    const pairs = new Set();
    let id = ELEMENTS;
    while (pairs.size < RELATIONSHIPS) {
        const source = pick(elements.filter((e) => tierOf(e) < 3));
        const inside = source.group && next() < WITHIN_GROUP_SHARE;
        const destination = pick(
            elements.filter(
                (e) =>
                    e.group &&
                    (source.group
                        ? tierOf(e) > tierOf(source) &&
                          (e.group === source.group) === inside
                        : tierOf(e) === 1),
            ),
        );
        const pair = `${source.id}->${destination.id}`;
        if (pairs.has(pair)) continue;
        pairs.add(pair);
        id += 1;
        source.relationships.push({
            id: String(id),
            tags: "Relationship",
            sourceId: source.id,
            destinationId: destination.id,
            description: "Uses",
            technology: pick(["HTTPS", "gRPC", "AMQP", "SQL"]),
        });
    }

    const relationshipIds = elements.flatMap((element) =>
        element.relationships.map((relationship) => ({ id: relationship.id })),
    );
    const people = elements.filter((element) =>
        element.tags.endsWith("Person"),
    );
    const systems = elements.filter((element) => !people.includes(element));

    return {
        id: 0,
        name: "Large landscape",
        description:
            "A system landscape with 300 elements, 600 relationships and 20 groups, written by test/support/large-landscape.js.",
        configuration: {},
        model: { people, softwareSystems: systems },
        documentation: {},
        views: {
            systemLandscapeViews: [
                {
                    key: AUTOMATIC_VIEW,
                    order: 1,
                    title: "Large landscape, automatic layout",
                    automaticLayout: {
                        implementation: "Graphviz",
                        rankDirection: "TopBottom",
                        rankSeparation: 300,
                        nodeSeparation: 300,
                        edgeSeparation: 0,
                        vertices: false,
                    },
                    enterpriseBoundaryVisible: false,
                    elements: elements.map((element) => ({
                        id: element.id,
                        x: 0,
                        y: 0,
                    })),
                    relationships: relationshipIds,
                },
                {
                    key: STORED_VIEW,
                    order: 2,
                    title: "Large landscape, stored layout",
                    enterpriseBoundaryVisible: false,
                    elements: elements.map((element, index) => ({
                        id: element.id,
                        ...storedPosition(index),
                    })),
                    relationships: relationshipIds,
                },
            ],
            configuration: {
                branding: {},
                styles: {
                    elements: [
                        {
                            tag: "Person",
                            shape: "Person",
                            background: "#08427b",
                            color: "#ffffff",
                        },
                        {
                            tag: "Software System",
                            background: "#1168bd",
                            color: "#ffffff",
                        },
                    ],
                },
                terminology: {},
            },
        },
    };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    writeFixture(LARGE_LANDSCAPE_FIXTURE, largeLandscape());
    process.stdout.write(`Wrote ${LARGE_LANDSCAPE_FIXTURE}\n`);
}
