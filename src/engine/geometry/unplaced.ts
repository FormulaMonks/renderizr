/**
 * Puts each element a stored layout left at (0,0) next to the elements it
 * relates to, not piled in the top-left corner (spec 7.2, ADR 10).
 */
import { type Bounds, boundsOf, type Size } from "./bounds";

export const UNPLACED_GAP = 60;

/** Room on either side of a relationship's label, so it covers neither end. */
export const LABEL_CLEARANCE = 20;

const STEPS = [1, 2, 3];

export type UnplacedElement = {
    id: string;
    width: number;
    height: number;
    /** Innermost first. */
    ancestors: string[];
};

/** The new top-left. */
export type Placement = { id: string; x: number; y: number };

/** Boundaries grow as their children are placed (ADR 9). */
export type DeriveBoundaries = (
    placed: ReadonlyMap<string, Bounds>,
) => ReadonlyMap<string, Bounds>;

export type UnplacedInput = {
    placed: ReadonlyMap<string, Bounds>;
    /** In view order. */
    unplaced: UnplacedElement[];
    /** The label size is there when the label says something. */
    relationships: ReadonlyArray<readonly [string, string, Size?]>;
    separation: number;
    boundaries: DeriveBoundaries;
};

const centerOf = (box: Bounds) => ({
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
});

function centroidOf(boxes: Bounds[]): { x: number; y: number } | undefined {
    if (!boxes.length) return undefined;
    const centers = boxes.map(centerOf);
    return {
        x: centers.reduce((sum, c) => sum + c.x, 0) / centers.length,
        y: centers.reduce((sum, c) => sum + c.y, 0) / centers.length,
    };
}

type Gap = { x: number; y: number };

const crowds = (a: Bounds, b: Bounds, gap: Gap) =>
    a.x < b.x + b.width + gap.x &&
    b.x < a.x + a.width + gap.x &&
    a.y < b.y + b.height + gap.y &&
    b.y < a.y + a.height + gap.y;

const contains = (outer: Bounds, inner: Bounds) =>
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height;

/** Below, right, left and above, one `gap` out and then a step further each. */
function slotsAround(
    neighbor: Bounds,
    width: number,
    height: number,
    gap: Gap,
): Bounds[] {
    const middle = centerOf(neighbor);
    const slots: Bounds[] = [];
    for (const step of STEPS) {
        const across = (step - 1) * (width + gap.x);
        const down = (step - 1) * (height + gap.y);
        const x = middle.x - width / 2;
        const y = middle.y - height / 2;
        slots.push(
            {
                x,
                y: neighbor.y + neighbor.height + gap.y + down,
                width,
                height,
            },
            {
                x: neighbor.x + neighbor.width + gap.x + across,
                y,
                width,
                height,
            },
            { x: neighbor.x - gap.x - width - across, y, width, height },
            { x, y: neighbor.y - gap.y - height - down, width, height },
        );
    }
    return slots;
}

/**
 * Each neighbor once, or parallel relationships pull the centroid toward it.
 * Gaps widen to fit labels, which would otherwise cover an element.
 */
function neighborsOf(
    element: string,
    input: UnplacedInput,
    placed: ReadonlyMap<string, Bounds>,
): { neighbors: Bounds[]; gaps: Map<Bounds, Gap> } {
    const neighbors: Bounds[] = [];
    const gaps = new Map<Bounds, Gap>();
    for (const [source, target, label] of input.relationships) {
        const other =
            source === element
                ? target
                : target === element
                  ? source
                  : undefined;
        const box = other === undefined ? undefined : placed.get(other);
        if (!box) continue;
        if (!gaps.has(box)) neighbors.push(box);
        const gap = gaps.get(box) ?? {
            x: input.separation,
            y: input.separation,
        };
        if (label) {
            gap.x = Math.max(gap.x, label.width + 2 * LABEL_CLEARANCE);
            gap.y = Math.max(gap.y, label.height + 2 * LABEL_CLEARANCE);
        }
        gaps.set(box, gap);
    }
    return { neighbors, gaps };
}

const CLEAR: Gap = { x: UNPLACED_GAP, y: UNPLACED_GAP };

/**
 * A clear slot can still stretch the element's boundary across a non-member.
 * Overlaps the stored layout already had are the author's, so they pass.
 */
function keepsBoundariesClear(
    element: UnplacedElement,
    slot: Bounds,
    placed: ReadonlyMap<string, Bounds>,
    before: ReadonlyMap<string, Bounds>,
    obstacles: Bounds[],
    derive: DeriveBoundaries,
): boolean {
    if (!element.ancestors.length) return true;
    const after = derive(new Map(placed).set(element.id, slot));
    return element.ancestors.every((id) => {
        const grown = after.get(id);
        if (!grown) return true;
        const was = before.get(id);
        return obstacles.every(
            (o) =>
                !crowds(grown, o, CLEAR) ||
                (was !== undefined && crowds(was, o, CLEAR)),
        );
    });
}

/**
 * Right of the view. Past `reach` only the element's own boundary can block
 * it, which no step right clears, so the first spot stands.
 */
function fallback(
    element: UnplacedElement,
    view: Bounds | undefined,
    y: number,
    separation: number,
    reach: number,
    fits: (spot: Bounds) => boolean,
): Bounds {
    const spot = (x: number) => ({
        x,
        y,
        width: element.width,
        height: element.height,
    });
    if (!view) return spot(0);
    const first = view.x + view.width + Math.max(separation, UNPLACED_GAP);
    for (let x = first; x <= first + reach; x += UNPLACED_GAP)
        if (fits(spot(x))) return spot(x);
    return spot(first);
}

/**
 * Tries slots nearest the neighbors' centroid first, inside the element's own
 * boundary first. Placed elements never move.
 */
export function placeUnplaced(input: UnplacedInput): Placement[] {
    const placed = new Map(input.placed);
    const placements: Placement[] = [];
    for (const element of input.unplaced) {
        const boundaries = input.boundaries(placed);
        const { neighbors, gaps } = neighborsOf(element.id, input, placed);
        const centroid = centroidOf(neighbors);
        const distance = (slot: Bounds) => {
            const c = centerOf(slot);
            return centroid
                ? Math.hypot(c.x - centroid.x, c.y - centroid.y)
                : 0;
        };
        const slots = neighbors
            .flatMap((n) =>
                slotsAround(n, element.width, element.height, gaps.get(n)!),
            )
            .sort((a, b) => distance(a) - distance(b));

        const own = boundaries.get(element.ancestors[0] ?? "");
        const inside = own ? slots.filter((s) => contains(own, s)) : [];
        const outside = own ? slots.filter((s) => !contains(own, s)) : slots;
        const ancestors = new Set(element.ancestors);
        const obstacles = [
            ...placed.values(),
            ...[...boundaries]
                .filter(([id]) => !ancestors.has(id))
                .map(([, box]) => box),
        ];
        const fits = (slot: Bounds) =>
            obstacles.every((o) => {
                const gap = gaps.get(o);
                return !crowds(
                    slot,
                    o,
                    gap
                        ? {
                              x: Math.max(CLEAR.x, gap.x),
                              y: Math.max(CLEAR.y, gap.y),
                          }
                        : CLEAR,
                );
            }) &&
            keepsBoundariesClear(
                element,
                slot,
                placed,
                boundaries,
                obstacles,
                input.boundaries,
            );
        const reach =
            element.width +
            Math.max(CLEAR.x, ...[...gaps.values()].map((g) => g.x));
        const view = boundsOf([...placed.values(), ...boundaries.values()]);
        const at =
            [...inside, ...outside].find(fits) ??
            fallback(
                element,
                view,
                centroid ? centroid.y - element.height / 2 : (view?.y ?? 0),
                input.separation,
                reach,
                fits,
            );
        placements.push({ id: element.id, x: at.x, y: at.y });
        placed.set(element.id, {
            x: at.x,
            y: at.y,
            width: element.width,
            height: element.height,
        });
    }
    return placements;
}
