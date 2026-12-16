/**
 * The decision graph beside the decisions menu: a dot per decision, colored
 * by its status, and the links between decisions.
 */

import {
    continuesLane,
    type DecisionEdges,
    type DecisionGraphLayout,
    type Edge,
    edgesOfDecision,
    joinsLane,
    type Lane,
    laneColumnsOfDecision,
} from "../model/decision-graph";
import { decisionStatus } from "../model/decisions";
import type { Decision } from "../types/structurizr-documentation";
import Component from "./_component";
import styles from "./decision-graph.module.css";

export type DecisionGraphState = "collapsed" | "expanded";

/** The index spaces its columns wider than the menu. */
export type DecisionGraphOptions = { columnWidth?: number };

/** The page sizes the menu's entries by it, through `--collapsed-gutter`. */
const COLLAPSED_WIDTH = 34;
const DOT_X = COLLAPSED_WIDTH - 10;
const ELBOW_OUT = 12;
const ELBOW_CORNER = 4;
const DOT_RADIUS = 3.5;
const OPEN_DOT_RADIUS = 4.5;
const RING_GAP = 2.5;

const COLUMN_WIDTH = 12;
const PADDING = 9;
const JOIN_CORNER = 3;
const LONE_DOT_RADIUS = 3;
const EXPANDED_RING_GAP = 3;

/** Keeps the first lane clear of the pinned strip while the lanes scroll. */
const LANE_GAP = 8;
/** So no line sits on the pinned strip's edge. */
const PIN_ROOM = 6;
/** The room a lane keeps from the edges of the lanes' view. */
const LANE_MARGIN = 14;
const SCROLL_STEP = 4;

/** Unique on the page, so the pinned strip can repeat a drawing by id. */
let drawings = 0;

type ExpandedDrawing = {
    width: number;
    marks: string;
    x: (col: number) => number;
};

/** Ids come from the workspace author, so they are escaped into attributes. */
const attribute = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const px = (value: number) => `${Math.round(value * 100) / 100}`;

type Point = { x: number; y: number };

function elbowPath(fromY: number, toY: number): string {
    const x = DOT_X;
    const out = x - ELBOW_OUT;
    const corner = Math.min(ELBOW_CORNER, Math.abs(toY - fromY) / 2);
    const down = toY > fromY ? 1 : -1;

    return [
        `M ${px(x)},${px(fromY)}`,
        `H ${px(out + corner)}`,
        `Q ${px(out)},${px(fromY)} ${px(out)},${px(fromY + down * corner)}`,
        `V ${px(toY - down * corner)}`,
        `Q ${px(out)},${px(toY)} ${px(out + corner)},${px(toY)}`,
        `H ${px(x)}`,
    ].join(" ");
}

function joinPath(fromX: number, laneX: number, y: number): string {
    const side = Math.sign(fromX - laneX);

    return [
        `M ${px(fromX)},${px(y)}`,
        `H ${px(laneX + side * JOIN_CORNER)}`,
        `Q ${px(laneX)},${px(y)} ${px(laneX)},${px(y + JOIN_CORNER)}`,
    ].join(" ");
}

function columnPath(from: Point, columnX: number, to: Point): string {
    const corner = Math.min(JOIN_CORNER, Math.abs(to.y - from.y) / 2);
    const fromSide = Math.sign(from.x - columnX);
    const toSide = Math.sign(to.x - columnX);

    return [
        `M ${px(from.x)},${px(from.y)}`,
        `H ${px(columnX + fromSide * corner)}`,
        `Q ${px(columnX)},${px(from.y)} ${px(columnX)},${px(from.y + corner)}`,
        `V ${px(to.y - corner)}`,
        `Q ${px(columnX)},${px(to.y)} ${px(columnX + toSide * corner)},${px(to.y)}`,
        `H ${px(to.x)}`,
    ].join(" ");
}

/** With no decision open, a mark records neither. */
const emphasis = (lit: DecisionEdges | null, on: boolean) =>
    lit === null ? "" : on ? " data-highlighted" : " data-dimmed";

type EdgeMark = {
    mark: "edge" | "stretch" | "join";
    kind: string;
    newer: Decision;
    older: Decision;
    lane?: string;
    emphasis: string;
    d: string;
};

/**
 * Takes the older decision's status color, which says what the newer
 * decision did to it.
 */
const edgePath = ({ mark, kind, newer, older, lane, emphasis, d }: EdgeMark) =>
    `<path class="${styles.edge}" data-mark="${mark}" data-kind="${kind}" data-from="${attribute(newer.id)}" data-to="${attribute(older.id)}" data-status="${decisionStatus(older.status)}"${lane === undefined ? "" : ` data-lane="${lane}"`}${emphasis} d="${d}"></path>`;

/** A lane's name is the id of its oldest decision. */
const laneName = (layout: DecisionGraphLayout, lane: Lane) =>
    attribute(layout.rows[lane.bottom].id);

export default class DecisionGraph extends Component {
    readonly #entries: HTMLElement;
    #layout: DecisionGraphLayout | null = null;
    #open: string | null = null;
    #hover: string | null = null;
    readonly #columnWidth: number;
    #state: DecisionGraphState = "collapsed";
    #resizeObserver: ResizeObserver | null = null;
    readonly #drawingId = `decision-graph-${++drawings}`;
    #scrollToTitles = false;
    #scrollToOpen = false;

    constructor(
        element: HTMLElement,
        entries: HTMLElement,
        { columnWidth = COLUMN_WIDTH }: DecisionGraphOptions = {},
    ) {
        super(element);
        this.#entries = entries;
        this.#columnWidth = columnWidth;
    }

    setLayout(layout: DecisionGraphLayout) {
        this.#layout = layout;
        this.#scrollToTitles = true;
        this.#scrollToOpen = true;
        this.draw();
    }

    setOpen(id: string | null) {
        this.#open = id;
        this.#scrollToOpen = true;
        this.draw();
    }

    /** Wins over the open decision while it lasts. */
    setHover(id: string | null) {
        if (this.#hover === id) return;
        this.#hover = id;
        this.draw();
    }

    #litRow(layout: DecisionGraphLayout): number {
        const id = this.#hover ?? this.#open;
        return layout.rows.findIndex((row) => row.id === id);
    }

    get state(): DecisionGraphState {
        return this.#state;
    }

    setState(state: DecisionGraphState) {
        this.#state = state;
        this.#scrollToTitles = true;
        this.#scrollToOpen = true;
        if (this.element) this.element.dataset.state = state;
        this.draw();
    }

    get scrolling(): boolean {
        return (
            this.#state === "expanded" && this.#layout?.fallback === "scroll"
        );
    }

    scrollLanes(direction: -1 | 1) {
        this.element?.querySelector<HTMLElement>("[data-lanes]")?.scrollBy({
            left: direction * SCROLL_STEP * this.#columnWidth,
            behavior: "smooth",
        });
    }

    /** A dot sits beside its entry's first line, so wrapped titles line up. */
    #measureRows(): Map<string, number> {
        const ys = new Map<string, number>();
        if (!this.element) return ys;

        const top = this.element.getBoundingClientRect().top;
        const anchors =
            this.#entries.querySelectorAll<HTMLElement>("a[data-item-id]");

        for (const anchor of anchors) {
            const style = window.getComputedStyle(anchor);
            const padding = Number.parseFloat(style.paddingTop) || 0;
            const lineHeight = Number.parseFloat(style.lineHeight) || 0;
            const y =
                anchor.getBoundingClientRect().top -
                top +
                padding +
                lineHeight / 2;
            ys.set(anchor.dataset.itemId ?? "", y);
        }

        return ys;
    }

    #dot(
        row: Decision,
        x: number,
        y: number,
        radius: number,
        ringGap: number,
        attributes: string,
    ) {
        const isOpen = row.id === this.#open;
        const id = attribute(row.id);
        const ring = isOpen
            ? `<circle class="${styles.ring}" data-mark="ring" data-decision="${id}" cx="${px(x)}" cy="${px(y)}" r="${radius + ringGap}"></circle>`
            : "";

        return `${ring}<circle class="${styles.dot}" data-mark="dot" data-decision="${id}" data-status="${decisionStatus(row.status)}"${isOpen ? " data-open" : ""}${attributes} cx="${px(x)}" cy="${px(y)}" r="${radius}"></circle>`;
    }

    #drawCollapsed(layout: DecisionGraphLayout, ys: Map<string, number>) {
        const { rows } = layout;
        const open = this.#litRow(layout);
        const lit = open < 0 ? null : edgesOfDecision(layout, open);
        const links = lit?.links ?? [];

        const elbows = links.map((edge) => {
            const newer = rows[edge.from];
            const older = rows[edge.to];
            const other = edge.from === open ? older : newer;
            const d = elbowPath(
                ys.get(rows[open].id) ?? 0,
                ys.get(other.id) ?? 0,
            );
            return edgePath({
                mark: "edge",
                kind: edge.kind,
                newer,
                older,
                emphasis: emphasis(lit, true),
                d,
            });
        });

        const dots = rows.map((row, index) =>
            this.#dot(
                row,
                DOT_X,
                ys.get(row.id) ?? 0,
                row.id === this.#open ? OPEN_DOT_RADIUS : DOT_RADIUS,
                RING_GAP,
                emphasis(lit, lit?.dots.has(index) ?? false),
            ),
        );

        return {
            width: COLLAPSED_WIDTH,
            marks: `${elbows.join("")}${dots.join("")}`,
        };
    }

    #drawExpanded(
        layout: DecisionGraphLayout,
        ys: Map<string, number>,
    ): ExpandedDrawing {
        const { rows, edges, lanes, laneOf, referenceColumn } = layout;
        const columnWidth = this.#columnWidth;
        const gap = layout.fallback === "scroll" ? LANE_GAP : 0;
        const width = 2 * PADDING + gap + (layout.columns - 1) * columnWidth;
        // Column 0 sits next to the titles, and the graph grows to the left.
        const x = (col: number) =>
            width -
            PADDING -
            (col > referenceColumn ? gap : 0) -
            col * columnWidth;
        const y = (row: number) => ys.get(rows[row].id) ?? 0;
        const open = this.#litRow(layout);
        const lit = open < 0 ? null : edgesOfDecision(layout, open);

        // Once a decision lights, every lane stretch dims; only its own
        // supersede and amend links light along their lane, over it.
        const stretch = (
            lane: Lane,
            kind: string,
            newer: number,
            older: number,
            topY: number,
            on = false,
        ) =>
            edgePath({
                mark: "stretch",
                kind,
                newer: rows[newer],
                older: rows[older],
                lane: laneName(layout, lane),
                emphasis: emphasis(lit, on),
                d: `M ${px(x(lane.col))},${px(y(older))} V ${px(topY)}`,
            });

        const stretches: string[] = [];
        for (const lane of lanes) {
            const { members } = lane;
            for (const [index, newer] of members.slice(0, -1).entries()) {
                const older = members[index + 1];
                const link = edges.find(
                    (edge) => edge.from === newer && edge.to === older,
                );
                if (!link) continue;
                stretches.push(
                    stretch(lane, link.kind, newer, older, y(newer)),
                );
            }
            // Above its newest decision, the lane carries references up to
            // its newest referencing linker.
            const newest = members[0];
            const referenceTop = Math.min(
                ...edges
                    .filter(
                        (edge) =>
                            edge.kind === "reference" &&
                            laneOf[edge.to] === lane &&
                            laneOf[edge.from] !== lane &&
                            joinsLane(layout, edge),
                    )
                    .map((edge) => edge.from),
            );
            if (referenceTop < newest) {
                stretches.push(
                    stretch(
                        lane,
                        "reference",
                        referenceTop,
                        newest,
                        y(referenceTop) + JOIN_CORNER,
                    ),
                );
            }
        }

        const dot = (row: number) => ({
            x: x(laneOf[row]?.col ?? 0),
            y: y(row),
        });

        // One on the newer decision's own lane has nothing to cross, so it
        // draws only while lit.
        const join = (edge: Edge, on: boolean) => {
            const lane = laneOf[edge.to];
            if (!lane || !joinsLane(layout, edge)) return [];
            const own = laneOf[edge.from] === lane;
            if (own && (!on || edge.kind === "reference")) return [];
            const across = joinPath(
                dot(edge.from).x,
                x(lane.col),
                y(edge.from),
            );
            const d = own
                ? `M ${px(x(lane.col))},${px(y(edge.from))} V ${px(y(edge.to))}`
                : edge.kind === "reference"
                  ? across
                  : `${across} V ${px(y(edge.to))}`;
            return [
                edgePath({
                    mark: "join",
                    kind: edge.kind,
                    newer: rows[edge.from],
                    older: rows[edge.to],
                    lane: laneName(layout, lane),
                    emphasis: emphasis(lit, on),
                    d,
                }),
            ];
        };
        // Supersede and amend joins sit under the stretches, so a lane's
        // own links read where a join runs down it.
        const branches = edges
            .filter(
                (edge) =>
                    edge.kind !== "reference" && !continuesLane(layout, edge),
            )
            .flatMap((edge) => join(edge, false));
        const references = edges
            .filter((edge) => edge.kind === "reference")
            .flatMap((edge) => join(edge, false));

        // Farthest first, so the nearest sits on top where they overlap.
        const litLanes = (lit?.links ?? []).flatMap((edge) => {
            if (edge.kind === "reference") return [];
            const lane = laneOf[edge.from];
            if (!continuesLane(layout, edge) || !lane) return join(edge, true);
            return [
                stretch(
                    lane,
                    edge.kind,
                    edge.from,
                    edge.to,
                    y(edge.from),
                    true,
                ),
            ];
        });

        // References run in full on the reference column instead.
        const columnX = x(referenceColumn);
        const links = (lit?.links ?? [])
            .filter((edge) => edge.kind === "reference")
            .map((edge) =>
                edgePath({
                    mark: "edge",
                    kind: edge.kind,
                    newer: rows[edge.from],
                    older: rows[edge.to],
                    emphasis: emphasis(lit, true),
                    d: columnPath(dot(edge.from), columnX, dot(edge.to)),
                }),
            );

        const dots = rows.map((row, index) => {
            const lane = laneOf[index];
            const radius =
                row.id === this.#open
                    ? OPEN_DOT_RADIUS
                    : lane
                      ? DOT_RADIUS
                      : LONE_DOT_RADIUS;
            return this.#dot(
                row,
                x(lane?.col ?? 0),
                y(index),
                radius,
                EXPANDED_RING_GAP,
                `${lane ? ` data-lane="${laneName(layout, lane)}"` : ""}${emphasis(lit, lit?.dots.has(index) ?? false)}`,
            );
        });

        return {
            width,
            marks: `${branches.join("")}${stretches.join("")}${references.join("")}${litLanes.join("")}${links.join("")}${dots.join("")}`,
            x,
        };
    }

    /** The view stays from one draw to the next, so it keeps its scroll. */
    #paintScrolling(
        layout: DecisionGraphLayout,
        { width, marks, x }: ExpandedDrawing,
        height: number,
    ) {
        if (!this.element) return;

        const viewWidth = 2 * PADDING + (layout.cap - 1) * this.#columnWidth;
        const pinWidth = width - x(layout.referenceColumn) + PIN_ROOM;

        let view = this.element.querySelector<HTMLElement>("[data-lanes]");
        if (!view) {
            this.element.innerHTML = `<div class="${styles.lanes}" data-lanes></div><svg class="${styles.pinned}" data-pinned aria-hidden="true" focusable="false"></svg>`;
            view = this.element.querySelector<HTMLElement>("[data-lanes]")!;
        }
        view.style.setProperty("--lanes-width", `${px(viewWidth)}px`);
        view.innerHTML = `<svg class="${styles.svg}" width="${px(width)}" height="${px(height)}" aria-hidden="true" focusable="false"><g id="${this.#drawingId}" data-drawing>${marks}</g></svg>`;

        const strip = this.element.querySelector("[data-pinned]")!;
        strip.setAttribute("width", px(pinWidth));
        strip.setAttribute("height", px(height));
        strip.innerHTML = `<rect class="${styles.pinnedBackground}" width="${px(pinWidth)}" height="${px(height)}"></rect><use href="#${this.#drawingId}" x="${px(pinWidth - width)}"></use>`;

        this.#scrollLanesIntoView(view, layout, x, viewWidth - pinWidth);
    }

    /**
     * Moves as little as possible. `room` is the width the lanes show in,
     * beside the pinned strip.
     */
    #scrollLanesIntoView(
        view: HTMLElement,
        layout: DecisionGraphLayout,
        x: (col: number) => number,
        room: number,
    ) {
        if (!this.#scrollToTitles && !this.#scrollToOpen) return;
        // A hidden view measures nothing; it scrolls once it shows.
        if (view.clientWidth === 0) return;

        const end = Math.max(0, view.scrollWidth - view.clientWidth);
        let left = this.#scrollToTitles ? end : view.scrollLeft;
        this.#scrollToTitles = false;
        this.#scrollToOpen = false;

        const open = layout.rows.findIndex((row) => row.id === this.#open);
        const xs = open < 0 ? [] : laneColumnsOfDecision(layout, open).map(x);

        if (xs.length > 0) {
            let lo = Math.min(...xs);
            let hi = Math.max(...xs);
            // When they don't all fit, the first of them wins.
            if (hi - lo > room - 2 * LANE_MARGIN) {
                lo = xs[0];
                hi = lo;
            }
            left = Math.min(
                Math.max(left, hi - room + LANE_MARGIN),
                lo - LANE_MARGIN,
            );
        }

        view.scrollLeft = Math.min(Math.max(left, 0), end);
    }

    draw() {
        if (!this.element) return;

        const ys = this.#measureRows();
        const layout = this.#layout;
        // The menu is a `<select>` on narrow screens, with nothing to sit
        // beside, so the graph takes no room at all.
        if (!layout || ys.size === 0) {
            this.element.innerHTML = "";
            return;
        }
        this.element.dataset.fallback = layout.fallback;
        this.#markLinked(layout);

        const height = this.#entries.getBoundingClientRect().height;
        const expanded =
            this.#state === "expanded" ? this.#drawExpanded(layout, ys) : null;
        if (expanded && layout.fallback === "scroll") {
            this.#paintScrolling(layout, expanded, height);
            return;
        }

        const { width, marks } = expanded ?? this.#drawCollapsed(layout, ys);
        this.element.innerHTML = `<svg class="${styles.svg}" width="${px(width)}" height="${px(height)}" aria-hidden="true" focusable="false">${marks}</svg>`;
    }

    /** So the linked decisions' titles stand out beside the lit dots. */
    #markLinked(layout: DecisionGraphLayout) {
        const lit = this.#litRow(layout);
        const linked = new Set(
            lit < 0
                ? []
                : edgesOfDecision(layout, lit)
                      .links.flatMap((edge) => [edge.from, edge.to])
                      .filter((row) => row !== lit)
                      .map((row) => layout.rows[row].id),
        );
        const anchors =
            this.#entries.querySelectorAll<HTMLElement>("a[data-item-id]");
        for (const anchor of anchors) {
            if (linked.has(anchor.dataset.itemId ?? "")) {
                anchor.setAttribute("data-linked", "");
            } else {
                anchor.removeAttribute("data-linked");
            }
        }
    }

    render() {
        this.clear();
        if (!this.element) return;

        this.element.classList.add(styles.graph);
        this.#entries.style.setProperty(
            "--collapsed-gutter",
            `${COLLAPSED_WIDTH}px`,
        );
        this.element.dataset.decisionGraph = "";
        this.element.dataset.state = this.#state;
        this.#scrollToTitles = true;
        this.#scrollToOpen = true;

        // Entries change height when a web font arrives and titles rewrap;
        // the dots have to follow them.
        this.#resizeObserver = new ResizeObserver(() => this.draw());
        this.#resizeObserver.observe(this.#entries);

        this.draw();
    }

    clear() {
        this.#resizeObserver?.disconnect();
        this.#resizeObserver = null;
        if (this.element) this.element.innerHTML = "";
    }
}
