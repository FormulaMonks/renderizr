/**
 * The decision graph's layout, worked out from the decisions alone, with no
 * DOM.
 */

import type { Decision } from "../types/structurizr-documentation";
import { decisionOrder } from "./decisions";

export type LinkKind = "supersede" | "amend" | "reference";

/** By row; `from` is the newer decision. */
export type Edge = { from: number; to: number; kind: LinkKind };

/** By row: `top` is its newest decision or linker. */
export type Lane = {
    col: number;
    top: number;
    bottom: number;
    /** Newest first; each supersedes or amends the next. */
    members: number[];
    /** Rows that join the lane without continuing it, newest first. */
    linkers: number[];
};

export type Fallback = "none" | "lineage" | "scroll";

export type DecisionGraphLayout = {
    rows: Decision[];
    edges: Edge[];
    lanes: Lane[];
    /** Null for a lone dot. */
    laneOf: (Lane | null)[];
    columns: number;
    fallback: Fallback;
    cap: number;
    /** Kept for the lit decision's links; no lane ever takes it. */
    referenceColumn: number;
};

const KIND_RANK: Record<LinkKind, number> = {
    reference: 0,
    amend: 1,
    supersede: 2,
};

/** ADR tools spell supersession "Supersedes", "Supercedes" or "Overrides". */
export function linkKind(wording: string): LinkKind {
    const text = wording.trim().toLowerCase();
    if (/super[sc]ed|overrid/.test(text)) return "supersede";
    if (/amend/.test(text)) return "amend";
    return "reference";
}

/**
 * Merging both sides also recovers a side Structurizr's adr-tools importer
 * drops when it reads a later "(0,0)" on the line as part of the link.
 */
function mergeEdges(rows: Decision[]): Edge[] {
    const rowOf = new Map(rows.map((row, index) => [row.id, index]));
    const pairs = new Map<string, Edge>();

    for (const [row, decision] of rows.entries()) {
        for (const link of decision.links ?? []) {
            const other = rowOf.get(link.id);
            if (other === undefined || other === row) continue;

            const edge: Edge = {
                from: Math.min(row, other),
                to: Math.max(row, other),
                kind: linkKind(link.description),
            };
            const key = `${edge.from}:${edge.to}`;
            const known = pairs.get(key);
            if (!known || KIND_RANK[edge.kind] > KIND_RANK[known.kind]) {
                pairs.set(key, edge);
            }
        }
    }

    return [...pairs.values()];
}

const canContinue = (kind: LinkKind) => kind !== "reference";

/**
 * Each run is named by its oldest row. Like a version control log, a decision
 * continues the first older run nobody has continued yet.
 */
function runs(rows: Decision[], edges: Edge[]) {
    const runOf = rows.map((__, row) => row);
    const continued = new Set<number>();
    const continuing = new Set<Edge>();
    const linksOf = new Map<number, Edge[]>();
    for (const edge of edges) {
        if (!canContinue(edge.kind)) continue;
        linksOf.set(edge.from, [...(linksOf.get(edge.from) ?? []), edge]);
    }

    for (let row = rows.length - 1; row >= 0; row--) {
        const [link] = (linksOf.get(row) ?? [])
            .filter((edge) => !continued.has(edge.to))
            .sort(
                (a, b) => KIND_RANK[b.kind] - KIND_RANK[a.kind] || a.to - b.to,
            );
        if (!link) continue;
        runOf[row] = runOf[link.to];
        continued.add(link.to);
        continuing.add(link);
    }

    return { runOf, continuing };
}

function openLanes(rows: Decision[], edges: Edge[], references: boolean) {
    const { runOf, continuing } = runs(rows, edges);
    const members = new Map<number, number[]>();
    const linkers = new Map<number, Set<number>>();
    const joiningOthers = new Set<number>();

    for (const [row, run] of runOf.entries()) {
        members.set(run, [...(members.get(run) ?? []), row]);
    }
    for (const edge of edges) {
        if (continuing.has(edge)) continue;
        if (canContinue(edge.kind)) joiningOthers.add(runOf[edge.from]);
        else if (!references) continue;
        if (runOf[edge.from] === runOf[edge.to]) continue;
        const run = runOf[edge.to];
        linkers.set(run, (linkers.get(run) ?? new Set()).add(edge.from));
    }

    const lanes: Lane[] = [];
    const laneOf: (Lane | null)[] = rows.map(() => null);
    for (const [run, rowsOfRun] of members) {
        const joining = [...(linkers.get(run) ?? [])].sort((a, b) => a - b);
        const linked =
            rowsOfRun.length > 1 ||
            joiningOthers.has(run) ||
            joining.length > 0;
        if (!linked) continue;

        const lane: Lane = {
            col: 0,
            top: Math.min(...rowsOfRun, ...joining),
            bottom: Math.max(...rowsOfRun),
            members: rowsOfRun,
            linkers: joining,
        };
        lanes.push(lane);
        for (const row of rowsOfRun) laneOf[row] = lane;
    }

    return { lanes, laneOf };
}

/**
 * Each lane takes the lowest column from `first` free at its top row; returns
 * the column count, the kept columns included.
 */
function assignColumns(lanes: Lane[], first: number): number {
    lanes.sort((a, b) => a.top - b.top || b.bottom - a.bottom);

    const bottomOf: number[] = [];
    for (const lane of lanes) {
        let free = 0;
        while (free < bottomOf.length && bottomOf[free] >= lane.top) free++;
        bottomOf[free] = lane.bottom;
        lane.col = free + first;
    }

    return bottomOf.length + first;
}

const REFERENCE_COLUMN = 1;

function placeLanes(rows: Decision[], edges: Edge[], references: boolean) {
    const { lanes, laneOf } = openLanes(rows, edges, references);
    return {
        lanes,
        laneOf,
        columns: assignColumns(lanes, REFERENCE_COLUMN + 1),
    };
}

export function relatedDecisions<D extends Decision>(
    decisions: D[],
    id: string,
): D[] {
    const rows = decisionOrder(decisions);
    const open = rows.findIndex((row) => row.id === id);
    if (open < 0) return [];

    const keep = new Set([open]);
    for (const edge of mergeEdges(rows)) {
        if (edge.from === open || edge.to === open) {
            keep.add(edge.from).add(edge.to);
        }
    }

    return rows.filter((__, row) => keep.has(row));
}

/**
 * The whole set picks the fallback once, so opening a decision or scrolling
 * the menu never moves a column.
 */
export function layoutDecisionGraph(
    decisions: Decision[],
    cap = Number.POSITIVE_INFINITY,
): DecisionGraphLayout {
    const rows = decisionOrder(decisions);
    const edges = mergeEdges(rows);
    const base = { rows, edges, cap, referenceColumn: REFERENCE_COLUMN };

    const everyLane = placeLanes(rows, edges, true);
    if (everyLane.columns <= cap) {
        return { ...base, ...everyLane, fallback: "none" };
    }

    const linkLanes = placeLanes(rows, edges, false);
    return {
        ...base,
        ...linkLanes,
        fallback: linkLanes.columns <= cap ? "lineage" : "scroll",
    };
}

export type DecisionEdges = {
    row: number;
    /** Farthest first, so the nearest draws on top where they overlap. */
    links: Edge[];
    dots: Set<number>;
};

/** In a fallback, a reference opens no lane, so it joins none. */
export function joinsLane(layout: DecisionGraphLayout, edge: Edge): boolean {
    return layout.fallback === "none" || edge.kind !== "reference";
}

export function continuesLane(
    layout: DecisionGraphLayout,
    edge: Edge,
): boolean {
    const lane = layout.laneOf[edge.from];
    if (!canContinue(edge.kind) || !lane || layout.laneOf[edge.to] !== lane) {
        return false;
    }
    const newer = lane.members.indexOf(edge.from);
    return lane.members[newer + 1] === edge.to;
}

/** A decision with no links lights nothing, so it reads as standing alone. */
export function edgesOfDecision(
    layout: DecisionGraphLayout,
    row: number,
): DecisionEdges {
    const reach = (edge: Edge) => edge.to - edge.from;
    const links = layout.edges
        .filter((edge) => edge.from === row || edge.to === row)
        .sort((a, b) => reach(b) - reach(a));

    const dots = new Set<number>();
    for (const edge of links) dots.add(edge.from).add(edge.to);

    return { row, links, dots };
}

/**
 * The lanes to scroll into view, its own first; the first wins when they
 * don't all fit.
 */
export function laneColumnsOfDecision(
    layout: DecisionGraphLayout,
    row: number,
): number[] {
    const { laneOf } = layout;
    const col = (other: number) => laneOf[other]?.col ?? 0;
    const reached = edgesOfDecision(layout, row)
        .links.map((edge) => col(edge.from === row ? edge.to : edge.from))
        .sort((a, b) => a - b);

    return [...new Set([col(row), ...reached])].filter(
        (c) => c > layout.referenceColumn,
    );
}
