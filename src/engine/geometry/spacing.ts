/**
 * Makes the room for boundaries Dagre never sizes (spec 8, ADR 9): moves all
 * past a line by the shortfall, keeping Dagre's ranks and order.
 */
import type { Bounds } from "./bounds";
import type { Point } from "./shapes/types";
import type { DeriveBoundaries } from "./unplaced";

export type Axis = "x" | "y";

export type SpacingInput = {
    elements: ReadonlyMap<string, Bounds>;
    /** The boundary each item is drawn directly inside. */
    parent: ReadonlyMap<string, string>;
    boundaries: DeriveBoundaries;
    vertices: ReadonlyMap<string, readonly Point[]>;
    gap: number;
    /** Wins a tie. */
    rankAxis: Axis;
};

export type Spaced = {
    elements: Map<string, Bounds>;
    vertices: Map<string, Point[]>;
};

type Pair = { boundary: string; other: string };

/** Everything starting at or past `line` on `axis` goes `by` further. */
type Move = { axis: Axis; line: number; by: number };

const SIZE = { x: "width", y: "height" } as const;

const start = (box: Bounds, axis: Axis) => box[axis];
const end = (box: Bounds, axis: Axis) => box[axis] + box[SIZE[axis]];

/** Negative where they overlap. */
const distance = (a: Bounds, b: Bounds, axis: Axis) =>
    Math.max(start(b, axis) - end(a, axis), start(a, axis) - end(b, axis));

const crowds = (a: Bounds, b: Bounds, gap: number) =>
    distance(a, b, "x") < gap && distance(a, b, "y") < gap;

const extent = (boxes: readonly Bounds[], axis: Axis) => ({
    from: Math.min(...boxes.map((b) => start(b, axis))),
    to: Math.max(...boxes.map((b) => end(b, axis))),
});

/**
 * Outermost pairs first; the smaller move wins. A pair whose elements
 * interleave on both axes has no line, so it stays.
 */
export function spaceBoundaries(input: SpacingInput): Spaced {
    const elements = new Map(input.elements);
    const vertices = new Map(
        [...input.vertices].map(([key, points]) => [
            key,
            points.map((p) => ({ ...p })),
        ]),
    );

    const ancestors = (id: string) => {
        const around: string[] = [];
        for (let p = input.parent.get(id); p; p = input.parent.get(p))
            around.push(p);
        return around;
    };
    /** At any depth. */
    const members = new Map<string, string[]>();
    for (const id of elements.keys())
        for (const boundary of ancestors(id))
            members.set(boundary, [...(members.get(boundary) ?? []), id]);
    const membersOf = (id: string) => members.get(id) ?? [id];
    const depth = (id: string) => ancestors(id).length;
    const related = (a: string, b: string) =>
        ancestors(a).includes(b) || ancestors(b).includes(a);

    const stuck = new Set<string>();

    const crowding = (boxes: ReadonlyMap<string, Bounds>): Pair[] => {
        const ids = [...boxes.keys()].sort((a, b) => depth(a) - depth(b));
        const pairs: Pair[] = [];
        for (const [i, boundary] of ids.entries()) {
            const box = boxes.get(boundary)!;
            const others = [...ids.slice(i + 1), ...elements.keys()];
            for (const other of others) {
                if (related(boundary, other)) continue;
                if (stuck.has(`${boundary} ${other}`)) continue;
                const near = boxes.get(other) ?? elements.get(other)!;
                if (crowds(box, near, input.gap))
                    pairs.push({ boundary, other });
            }
        }
        return pairs;
    };

    const moveFor = (
        pair: Pair,
        boxes: ReadonlyMap<string, Bounds>,
    ): Move | undefined => {
        const a = boxes.get(pair.boundary)!;
        const b = boxes.get(pair.other) ?? elements.get(pair.other)!;
        const inA = membersOf(pair.boundary).map((id) => elements.get(id)!);
        const inB = membersOf(pair.other).map((id) => elements.get(id)!);
        const moves: Move[] = [];
        for (const axis of ["x", "y"] as const) {
            const ea = extent(inA, axis);
            const eb = extent(inB, axis);
            if (ea.to <= eb.from)
                moves.push({
                    axis,
                    line: eb.from,
                    by: input.gap - (start(b, axis) - end(a, axis)),
                });
            else if (eb.to <= ea.from)
                moves.push({
                    axis,
                    line: ea.from,
                    by: input.gap - (start(a, axis) - end(b, axis)),
                });
        }
        const rank = (m: Move) => (m.axis === input.rankAxis ? 0 : 1);
        return moves.sort((m, n) => m.by - n.by || rank(m) - rank(n))[0];
    };

    const apply = ({ axis, line, by }: Move) => {
        for (const [id, box] of elements)
            if (start(box, axis) >= line)
                elements.set(id, { ...box, [axis]: box[axis] + by });
        for (const points of vertices.values())
            for (const point of points)
                if (point[axis] >= line) point[axis] += by;
    };

    // Moves never outnumber pairs; the bound only guards against a bug.
    for (let moves = 0; ; moves++) {
        const boxes = input.boundaries(elements);
        const [pair] = crowding(boxes);
        if (!pair) break;
        const move = moveFor(pair, boxes);
        if (!move || moves > elements.size * boxes.size) {
            stuck.add(`${pair.boundary} ${pair.other}`);
            continue;
        }
        apply(move);
    }
    return { elements, vertices };
}
