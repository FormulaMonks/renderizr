/**
 * The engine contract (spec section 5): all the page may ask of the engine,
 * reached only through `mountEngine` and `Engine`, with no React (ADR 3).
 */

import type {
    AutomaticLayoutSettings,
    EditedLayout,
    LayoutChange,
    ModelView,
    SetLinks,
} from "../model";
import type { AlignEdge, DistributeAxis } from "./geometry/arrange";
import type { RoutingMode } from "./geometry/routing/path";

/** As multiples of the font size. */
export type FontMetrics = { ascent: number; descent: number };

export type { AlignEdge, DistributeAxis, EditedLayout, LayoutChange };

export type CalculateLayoutOptions = Pick<
    AutomaticLayoutSettings,
    | "rankDirection"
    | "rankSeparation"
    | "nodeSeparation"
    | "edgeSeparation"
    | "vertices"
>;

export type CanvasCommand = "decrease" | "increase" | "auto";

export type ColorScheme = "light" | "dark";

export type Labels = {
    descriptions: boolean;
    technologies: boolean;
    /** One preference for every ERD; collapsed when unset. */
    entitiesCollapsed?: boolean;
    /** Per-entity toggles for this visit, by element id: true collapsed. */
    entityOverrides?: Readonly<Record<string, boolean>>;
};

export type EngineOptions = {
    /** The raw JSON; `src/model` exports no type for it yet. */
    workspace: Record<string, unknown>;
    set?: SetLinks;
    view: string;
    colorScheme: ColorScheme;
    labels: Labels;
    perspective?: string | null;
    /** The entered workspace's branding (ADR 26); none keeps the fallback. */
    font?: string | null;
    /** `hhea` metrics that exports set text on; none keeps the canvas's. */
    fontMetrics?: FontMetrics | null;
    /** ISO timestamp; the title block uses it without a `lastModifiedDate`. */
    buildDate?: string | null;
    editing?: boolean;
    /** By view key, so a reload of the editing route keeps edits (ADR 18). */
    layouts?: Readonly<Record<string, EditedLayout>>;
};

/** `steps` is 0 without animation; a null `step` is the full view. */
export type AnimationState = {
    steps: number;
    step: number | null;
    playing: boolean;
};

/** In client coordinates: under the pointer, or below the focused item. */
export type Anchor = { x: number; y: number };

export const NOT_ANIMATING: Readonly<AnimationState> = {
    steps: 0,
    step: null,
    playing: false,
};

/**
 * Element ids in selection order, the reference element first (spec 10.2).
 * Selecting elements clears the edge, and the other way around.
 */
export type SelectionState = {
    elements: string[];
    edge: { id: string; routing: RoutingMode } | null;
};

export type AnimationControls = {
    /** Advance every 2 s from the step shown, or from step 1. */
    play(): void;
    pause(): void;
    /** Past the last step, back to the full view. */
    stepForward(): void;
    /** Does nothing from the full view. */
    stepBack(): void;
    stop(): void;
    /** Calls back with the current state first. */
    onAnimationChanged(callback: (state: AnimationState) => void): () => void;
};

/**
 * Builds, which never edit, leave these out (ADR 15). Edits answer through
 * `onLayoutChanged`, each as one change.
 */
export type EditControls = {
    /**
     * Keeps the viewport and pauses an animation on its step (spec 18). Does
     * nothing on a view `isEditable` rejects.
     */
    setEditing(on: boolean): void;
    /**
     * Call it synchronously from `onLayoutChanged`: a change not handed back
     * reverts (ADR 18).
     */
    setLayout(view: string, layout: EditedLayout): void;
    /**
     * Once per finished gesture, `before` as drawn. The first change to a view
     * with no edited layout carries every element.
     */
    onLayoutChanged(callback: (change: LayoutChange) => void): () => void;
    onSelectionChanged(
        callback: (selection: SelectionState) => void,
    ): () => void;
    /**
     * Decrease and Increase step 100 each way and delete `paperSize`; Auto
     * fits the content plus 400 (spec 14).
     */
    resizeCanvas(command: CanvasCommand, options: { recenter: boolean }): void;
    bringBack(): void;
    /** Stores a calculated layout, the canvas fitted by Auto (spec 15). */
    calculateLayout(options: CalculateLayoutOptions): void;
    /**
     * Sides align on the outermost element, `center` and `middle` on the
     * reference element; needs two selected (spec 13.1).
     */
    align(edge: AlignEdge): void;
    /** Keeps the outermost two in place; needs three selected (spec 13.2). */
    distribute(axis: DistributeAxis): void;

    /** Stored as `routing` even when it matches the style's (spec 12.2). */
    setRouting(mode: RoutingMode): void;
    /**
     * Keeps the view by key, else the first view, with what still exists (spec
     * 6). Drops every edited layout; the page hands back those that hold.
     */
    setWorkspace(workspace: Record<string, unknown>): void;
};

export const EXPORT_FORMATS = ["png", "svg"] as const;

export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export type Engine = AnimationControls &
    EditControls & {
        showView(key: string): void;
        setColorScheme(scheme: ColorScheme): void;
        setLabels(labels: Labels): void;
        /**
         * A view that carries none of it draws as with null and keeps it for
         * the next.
         */
        setPerspective(perspective: string | null): void;
        getCurrentView(): ModelView;
        /**
         * A PNG is at twice the size, capped at 16,777,216 pixels. Rejects with
         * no view drawn, an image view or a view that cannot be drawn (ADR 21).
         */
        exportView(format: ExportFormat): Promise<Blob>;

        fit(): void;
        zoomIn(): void;
        zoomOut(): void;

        /**
         * `perspectives` are those its items carry, sorted: none on a Mermaid
         * diagram, an image view or a view that cannot be drawn.
         */
        onViewShown(
            callback: (
                view: ModelView,
                animation: AnimationState,
                perspectives: readonly string[],
            ) => void,
        ): () => void;
        /** The engine never navigates: the page resolves targets (spec 6.1). */
        onElementActivated(
            callback: (elementId: string, anchor: Anchor) => void,
        ): () => void;
        onRelationshipActivated(
            callback: (relationshipId: string, anchor: Anchor) => void,
        ): () => void;

        unmount(): void;
    };

export const abortError = () =>
    new DOMException("The engine mount was aborted", "AbortError");

export const isAbortError = (error: unknown) =>
    error instanceof DOMException && error.name === "AbortError";

/**
 * React Flow recovers its size after a 0×0 mount but not its fit (#26), and
 * artifacts, background tabs and collapsed containers start at 0×0.
 */
export function whenMeasurable(element: HTMLElement, start: () => void) {
    const measurable = () =>
        element.clientWidth > 0 && element.clientHeight > 0;

    if (measurable()) {
        start();
        return () => {};
    }

    const observer = new ResizeObserver(() => {
        if (!measurable()) return;
        observer.disconnect();
        start();
    });

    observer.observe(element);
    return () => observer.disconnect();
}
