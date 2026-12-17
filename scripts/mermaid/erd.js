/**
 * Turns Mermaid's parsed ERD (`ErDB`) into the plain model the page sizes and
 * styles (spec: ERD entities).
 */

import { plainLabel } from "./flowchart.js";
import { checkCss, NODE_CSS } from "./styling.js";
import { NotDrawnYet } from "./warnings.js";

const CARDINALITIES = {
    ONLY_ONE: "one",
    ZERO_OR_ONE: "zeroOrOne",
    ONE_OR_MORE: "oneOrMore",
    ZERO_OR_MORE: "zeroOrMore",
};

/** The parent cardinality, or an unknown one, fails the diagram. */
function markerOf(cardinality) {
    if (cardinality === "MD_PARENT")
        throw new NotDrawnYet('the cardinality "u" (parent)');
    const marker = Object.hasOwn(CARDINALITIES, cardinality)
        ? CARDINALITIES[cardinality]
        : undefined;
    if (!marker) throw new NotDrawnYet(`the cardinality "${cardinality}"`);
    return marker;
}

const DIRECTIONS = { TB: "TB", TD: "TB", BT: "BT", LR: "LR", RL: "RL" };

const classesOf = (value) =>
    String(value ?? "")
        .split(/\s+/)
        .filter((c) => c && c !== "default");

/** Entity names serve as ids; relationships take their source order as ids. */
export function readErd(db, ignored) {
    if (db.getSubGraphs?.().length) throw new NotDrawnYet("an ERD subgraph");

    const names = new Map();
    const entities = [];
    for (const [name, entity] of db.getEntities()) {
        names.set(entity.id, name);
        checkCss(entity.cssStyles, NODE_CSS, ignored);
        entities.push({
            id: name,
            label: plainLabel(entity.alias || entity.label) || name,
            attributes: (entity.attributes ?? []).map(
                ({ type, name, keys, comment }) => ({
                    type: String(type ?? ""),
                    name: String(name ?? ""),
                    keys: [...(keys ?? [])],
                    comment: plainLabel(comment),
                }),
            ),
            classes: classesOf(entity.cssClasses),
            styles: entity.cssStyles ?? [],
        });
    }

    const relationships = db
        .getRelationships()
        .flatMap((relationship, index) => {
            const source = names.get(relationship.entityA);
            const target = names.get(relationship.entityB);
            if (source === undefined || target === undefined) return [];
            const { cardA, cardB, relType } = relationship.relSpec;
            return [
                {
                    id: String(index),
                    source,
                    target,
                    label: plainLabel(relationship.roleA),
                    identifying: relType !== "NON_IDENTIFYING",
                    // Mermaid names the ends backwards: `cardB` sits at the
                    // first entity and `cardA` at the second.
                    start: markerOf(cardB),
                    end: markerOf(cardA),
                },
            ];
        });

    for (const definition of db.getClasses().values())
        checkCss(definition.styles, NODE_CSS, ignored);
    const classDefs = Object.fromEntries(
        [...db.getClasses()].map(([name, definition]) => [
            name,
            definition.styles ?? [],
        ]),
    );

    return {
        kind: "er",
        direction: DIRECTIONS[db.getDirection()] ?? "TB",
        entities,
        relationships,
        classDefs,
    };
}
