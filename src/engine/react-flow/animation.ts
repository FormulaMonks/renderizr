/**
 * Animation in the engine (spec 11): what one step shows, and the player that
 * moves between steps.
 */

import { orderOf } from "../../model/index";
import { type AnimationState, NOT_ANIMATING } from "../contract";
import { type Bounds, boundsOf } from "../geometry/bounds";
import type { Graph } from "./graph";
import { sequenceStepState } from "./sequence-graph";

/* -------------------------------------------------------------- step state */

/**
 * `faded` is a dynamic step's focus effect; `hidden` is also inert and out of
 * the tab order.
 */
export type Presence = "shown" | "faded" | "hidden";

export type StepState = {
    elements: Record<string, Presence>;
    boundaries: Record<string, Presence>;
    edges: Record<string, Presence>;
    /** A sequence diagram's units, keyed so each fades as a whole. */
    sequence?: Record<string, Presence>;
    /** What `zoomOnAnimation` fits. */
    focus?: Bounds;
};

export const PRESENCE_OPACITY: Record<Presence, number> = {
    shown: 1,
    faded: 0.2,
    hidden: 0,
};

/** 0 under reduced motion. */
export const TRANSITION_MS = 200;

export const PLAY_INTERVAL_MS = 2000;

const everything = (ids: string[], presence: Presence) =>
    Object.fromEntries(ids.map((id) => [id, presence]));

/**
 * `step` is 1-based (spec 11). Where a perspective's fade and the step's both
 * apply, the stronger wins (spec: What a selected perspective draws).
 */
export function stepStateOf(graph: Graph, step: number | null): StepState {
    return underPerspective(graph, animationStateOf(graph, step));
}

const STRENGTH: Record<Presence, number> = { shown: 0, faded: 1, hidden: 2 };

const stronger = (a: Presence | undefined, b: Presence): Presence =>
    a !== undefined && STRENGTH[a] >= STRENGTH[b] ? a : b;

function underPerspective(graph: Graph, state: StepState): StepState {
    if (graph.perspective === undefined) return state;
    const elements = { ...state.elements };
    for (const box of graph.elements)
        if (box.faded) elements[box.id] = stronger(elements[box.id], "faded");
    const edges = { ...state.edges };
    for (const edge of graph.edges)
        if (edge.faded) edges[edge.key] = stronger(edges[edge.key], "faded");
    return { ...state, elements, edges };
}

function animationStateOf(graph: Graph, step: number | null): StepState {
    const elementIds = graph.elements.map((e) => e.id);
    const boundaryIds = graph.boundaries.map((b) => b.id);
    const edgeKeys = graph.edges.map((e) => e.key);
    const current =
        step === null ? undefined : graph.animation?.steps[step - 1];
    if (!graph.animation || !current || step === null) {
        return {
            elements: everything(elementIds, "shown"),
            boundaries: everything(boundaryIds, "shown"),
            edges: everything(edgeKeys, "shown"),
        };
    }

    if (graph.sequence) return sequenceStepState(graph, graph.sequence, step);

    const focus = focusOf(graph, current.elements, current.relationships);

    if (graph.animation.kind === "dynamic") {
        const inStep = new Set(current.elements);
        const edges: Record<string, Presence> = {};
        for (const edge of graph.edges) {
            const order = orderOf(edge);
            edges[edge.key] =
                order === undefined || order === current.order
                    ? "shown"
                    : "faded";
        }
        return {
            elements: Object.fromEntries(
                elementIds.map((id) => [
                    id,
                    inStep.has(id) ? "shown" : "faded",
                ]),
            ),
            boundaries: everything(boundaryIds, "shown"),
            edges,
            ...(focus && { focus }),
        };
    }

    const revealed = new Set<string>();
    const revealedEdges = new Set<string>();
    for (const earlier of graph.animation.steps.slice(0, step)) {
        for (const id of earlier.elements) revealed.add(id);
        for (const id of earlier.relationships) revealedEdges.add(id);
    }
    const children = new Map(graph.boundaries.map((b) => [b.id, b.children]));
    const anyRevealed = (id: string): boolean =>
        revealed.has(id) || (children.get(id) ?? []).some(anyRevealed);
    const presence = (shown: boolean): Presence => (shown ? "shown" : "hidden");

    return {
        elements: Object.fromEntries(
            elementIds.map((id) => [id, presence(revealed.has(id))]),
        ),
        boundaries: Object.fromEntries(
            boundaryIds.map((id) => [id, presence(anyRevealed(id))]),
        ),
        edges: Object.fromEntries(
            graph.edges.map((e) => [e.key, presence(revealedEdges.has(e.id))]),
        ),
        ...(focus && { focus }),
    };
}

/**
 * Falls back to the ends of the step's relationships when it lists no element.
 */
function focusOf(
    graph: Graph,
    elements: string[],
    relationships: string[],
): Bounds | undefined {
    const boxes = [...graph.elements, ...graph.boundaries];
    const listed = new Set(elements);
    const own = boxes.filter((box) => listed.has(box.id));
    if (own.length) return boundsOf(own);
    const ends = new Set(
        graph.edges
            .filter((edge) => relationships.includes(edge.id))
            .flatMap((edge) => [edge.sourceId, edge.targetId]),
    );
    return boundsOf(graph.elements.filter((box) => ends.has(box.id)));
}

/* ------------------------------------------------------------------ player */

export type Clock = {
    setTimeout(callback: () => void, ms: number): unknown;
    clearTimeout(id: unknown): void;
    now(): number;
};

/**
 * Wrapped, not passed as `window`, so the timers run with `window` as `this`.
 */
const BROWSER_CLOCK: Clock = {
    setTimeout: (callback, ms) => window.setTimeout(callback, ms),
    clearTimeout: (id) => window.clearTimeout(id as number),
    now: () => performance.now(),
};

/**
 * Only `load` and `stop` end an animation, so a scheme, label, font or size
 * change keeps the step and its time left (spec 11).
 */
export class AnimationPlayer {
    readonly #clock: Clock;
    readonly #listeners = new Set<(state: AnimationState) => void>();
    #state: AnimationState = NOT_ANIMATING;
    #timer: unknown = null;
    #dueAt = 0;
    #remaining: number | null = null;
    #hidden = false;

    constructor(clock: Clock = BROWSER_CLOCK) {
        this.#clock = clock;
    }

    get state(): AnimationState {
        return this.#state;
    }

    onChanged(callback: (state: AnimationState) => void): () => void {
        this.#listeners.add(callback);
        callback(this.#state);
        return () => {
            this.#listeners.delete(callback);
        };
    }

    load(steps: number) {
        this.#cancel();
        this.#set({ steps, step: null, playing: false });
    }

    play() {
        const { steps, step, playing } = this.#state;
        if (steps === 0 || playing) return;
        this.#set({ step: step ?? 1, playing: true });
        this.#schedule(PLAY_INTERVAL_MS);
    }

    pause() {
        if (!this.#state.playing) return;
        this.#cancel();
        this.#set({ playing: false });
    }

    stop() {
        this.#cancel();
        this.#set({ step: null, playing: false });
    }

    stepForward() {
        const { steps, step, playing } = this.#state;
        if (steps === 0) return;
        const next = step === null ? 1 : step + 1;
        if (next > steps) return this.stop();
        this.#set({ step: next });
        if (playing) this.#schedule(PLAY_INTERVAL_MS);
    }

    stepBack() {
        const { step, playing } = this.#state;
        if (step === null) return;
        if (step === 1) return this.stop();
        this.#set({ step: step - 1 });
        if (playing) this.#schedule(PLAY_INTERVAL_MS);
    }

    setHidden(hidden: boolean) {
        if (hidden === this.#hidden) return;
        this.#hidden = hidden;
        if (!this.#state.playing) return;
        if (hidden) {
            if (this.#timer !== null) {
                this.#remaining = Math.max(0, this.#dueAt - this.#clock.now());
                this.#clock.clearTimeout(this.#timer);
                this.#timer = null;
            }
        } else {
            this.#schedule(this.#remaining ?? PLAY_INTERVAL_MS);
        }
    }

    dispose() {
        this.#cancel();
        this.#listeners.clear();
    }

    #schedule(ms: number) {
        this.#cancel();
        this.#remaining = ms;
        if (this.#hidden) return;
        this.#dueAt = this.#clock.now() + ms;
        this.#timer = this.#clock.setTimeout(() => {
            this.#timer = null;
            this.stepForward();
        }, ms);
    }

    #cancel() {
        if (this.#timer !== null) this.#clock.clearTimeout(this.#timer);
        this.#timer = null;
        this.#remaining = null;
    }

    #set(patch: Partial<AnimationState>) {
        const next = { ...this.#state, ...patch };
        const { steps, step, playing } = this.#state;
        if (
            next.steps === steps &&
            next.step === step &&
            next.playing === playing
        ) {
            return;
        }
        this.#state = next;
        for (const listener of this.#listeners) listener(next);
    }
}
