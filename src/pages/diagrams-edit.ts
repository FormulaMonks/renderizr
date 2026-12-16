/**
 * Edit mode's part of the diagrams page (spec 4.6, 6, 7.4, 7.5, 9, ADR 18).
 * Builds compile it out behind `__RENDERIZR_EDIT_MODE__` (ADR 15).
 */

import history from "history/hash";
import { openCalculateLayout } from "../components/calculate-layout-dialog";
import servedWorkspace, {
    error as servedError,
    version as workspaceVersion,
} from "virtual:renderizr/workspace";
import type CurrentView from "../components/current-view";
import {
    type EditingRoute,
    paintRouting,
    type EditState,
    paintEditState,
    paintSaveStatus,
    nextRouting,
} from "../components/edit-buttons";
import { EditSession } from "../components/edit-session";
import { heldEdits, viewSignature } from "../components/live-reload";
import { pageCommand, typesText } from "../components/shortcuts";
import { openShortcuts } from "../components/shortcuts-dialog";
import {
    editingSearch,
    isEditingRoute,
    layoutNotice,
    readingSearch,
} from "../components/editing-route";
import { sessionToken } from "../components/session-token";
import { showError, showErrorInPlace, showNotice } from "../components/toast";
import { confirmLeave } from "../components/unsaved-dialog";
import type { Engine } from "../engine";
import type { SelectionState } from "../engine/contract";
import { isEditable, resolveView, type WorkspaceModel } from "../model";

export const editing = () => isEditingRoute(history.location.search);

/**
 * Outlives the page's renders, so a trip to the documentation and back keeps
 * every edited layout (spec 9.1, ADR 18).
 */
let session: EditSession | null = null;

/** Every Structurizr writer stamps `lastModifiedDate` (spec 7.1). */
function savedAt(workspace: Record<string, unknown>): number | undefined {
    const stamp = workspace.lastModifiedDate;
    const time = typeof stamp === "string" ? Date.parse(stamp) : Number.NaN;
    return Number.isNaN(time) ? undefined : time;
}

export function editSession(): EditSession {
    if (session) return session;
    const created = new EditSession({
        version: workspaceVersion,
        token: sessionToken(),
        savedAt: savedAt(servedWorkspace),
    });
    // Ask before a tab with unsaved changes closes, and send what waits as
    // the page goes (spec 7.4).
    window.addEventListener("beforeunload", (event) => {
        if (!created.unsaved()) return;
        event.preventDefault();
        event.returnValue = "";
    });
    window.addEventListener("pagehide", () => created.saveOnLeave());
    session = created;
    return created;
}

/** `scripts/edit-plugin.js` names these events too (spec 6.1). */
const WORKSPACE_EVENT = "renderizr:workspace";
const ERROR_EVENT = "renderizr:error";
const FLUSH_EVENT = "renderizr:flush";
const FLUSHED_EVENT = "renderizr:flushed";

type Arrived = {
    version: string;
    workspace: Record<string, unknown>;
    source?: string;
    previous?: Record<string, unknown>;
};

/**
 * Measure changes from this, since a save of this page's own leaves the
 * workspace the page shows as it was (spec 6.3).
 */
let lastSent: Record<string, unknown> | undefined;

let arrived: Record<string, unknown> | null = null;

let swapped = false;

let swapIn: ((arrival: Arrived) => void) | null = null;

let failure: string | null = servedError?.message ?? null;

/**
 * No run of the DSL pipeline succeeded before the page loaded, so the first
 * workspace that arrives reloads it.
 */
const blank = servedError?.blank ?? false;

let paintFailure: (() => void) | null = null;

const FAILED =
    "The workspace didn't load. The page keeps the last one that did, and follows once you fix it.";

const NOTHING_TO_DRAW =
    "The workspace didn't load, so there is nothing to draw yet. The page follows once you fix it.";

/** Show the error in place of the canvas until a workspace loads (spec 5.3). */
export function showBlank(target: HTMLElement): boolean {
    if (!blank) return false;
    const paint = () =>
        showErrorInPlace(target, NOTHING_TO_DRAW, failure ?? "");
    paint();
    paintFailure = paint;
    return true;
}

export const liveWorkspace = (served: Record<string, unknown>) =>
    arrived ?? served;

export function onWorkspace(handler: (arrival: Arrived) => void) {
    swapIn = handler;
    return () => {
        if (swapIn === handler) swapIn = null;
    };
}

/**
 * Hear edit mode's server for the life of the page (spec 5.3, 6.1, 6.2). Other
 * pages hold the workspace they loaded with, so they reload in full.
 */
export function startLiveReload() {
    const hot = import.meta.hot;
    if (!hot) return;
    hot.on(WORKSPACE_EVENT, (sent: Arrived) => {
        const arrival = { ...sent, previous: lastSent };
        lastSent = sent.workspace;
        if (session && arrival.source === session.source) return;
        arrived = arrival.workspace;
        failure = null;
        if (!swapIn) {
            window.location.reload();
            return;
        }
        swapped = true;
        swapIn(arrival);
        paintFailure?.();
    });
    hot.on(ERROR_EVENT, ({ error }: { error: string }) => {
        failure = error;
        paintFailure?.();
    });
    hot.on(FLUSH_EVENT, async ({ id }: { id: number }) => {
        if (session && session.held().length === 0) await session.save();
        hot.send(FLUSHED_EVENT, { id });
    });
    history.listen(({ location }) => {
        const page = new URLSearchParams(location.search).get("page");
        if (swapped && page !== "diagrams") window.location.reload();
    });
}

/**
 * Lay the edits still waiting over `after` (spec 6.2, 6.3); the engine keeps
 * the view, its viewport and its selection where it can.
 */
export function swapWorkspace(
    engine: Engine,
    before: WorkspaceModel,
    after: WorkspaceModel,
    arrival: Arrived,
) {
    const edits = editSession();
    const shown = engine.getCurrentView();
    const held = edits.takeWorkspace({
        version: arrival.version,
        savedAt: savedAt(arrival.workspace),
        hold: (key, layout) => heldEdits(before, after, key, layout),
        touched: (key) =>
            viewSignature(before, key) !== viewSignature(after, key),
    });
    engine.setWorkspace(arrival.workspace);
    for (const key of held) {
        const layout = edits.layoutOf(key);
        if (layout) engine.setLayout(key, layout);
    }

    const view = after.findViewByKey(shown.key);
    const first = after.getViews()[0];
    if (!view && first)
        showNotice(
            `workspace.json no longer has ${before.getTitleForView(shown)}, so the page shows ${after.getTitleForView(first)}.`,
        );
    else if (view && editing() && !isEditable(view))
        showNotice(
            `${after.getTitleForView(view)} can no longer be edited, so the page shows it for reading.`,
        );
}

/**
 * In editing, ask before changes since entering are lost (spec 7.5). A failed
 * save of the discarded views keeps the page where it is.
 */
export async function leave(
    engine: Engine,
    model: WorkspaceModel,
    proceed: () => void,
) {
    if (!editing()) {
        proceed();
        return;
    }
    const edits = editSession();
    if (edits.changedSinceEntering()) {
        const title = model.getTitleForView(engine.getCurrentView());
        if (!(await confirmLeave(document.body, title))) return;
        for (const key of edits.revert())
            engine.setLayout(key, edits.layoutOf(key) ?? {});
        if (!(await edits.save())) return;
    }
    // The switch copies the route it leaves, so the next view opens in reading.
    history.replace({ search: readingSearch(history.location.search) });
    proceed();
}

/** Kept so a toolbar drawn again shows the edge's routing mode (spec 12.1). */
let selectedEdge: SelectionState["edge"] = null;
let selected = 0;

/** Undo or redo one step of the view shown (spec 16). */
function step(engine: Engine, direction: "undo" | "redo") {
    const edits = editSession();
    const key = engine.getCurrentView().key;
    const layout = direction === "undo" ? edits.undo(key) : edits.redo(key);
    if (layout) engine.setLayout(key, layout);
}

const editState = (engine: Engine): EditState => ({
    selected,
    ...editSession().history(engine.getCurrentView().key),
});

export function editingRoute(
    engine: Engine,
    model: WorkspaceModel,
): EditingRoute {
    const edits = editSession();
    // Leave editing only once the save succeeds; the toolbar says why not.
    const close = async () => {
        if (await edits.save())
            history.push({ search: readingSearch(history.location.search) });
    };
    return {
        isEditing: editing,
        // The pencil and Done push, so Back undoes either.
        edit: (key) =>
            history.push({
                search: editingSearch(history.location.search, key),
            }),
        done: () => void close(),
        discard: () => {
            for (const key of edits.revert())
                engine.setLayout(key, edits.layoutOf(key) ?? {});
            void close();
        },
        href: (key) =>
            history.createHref({
                search: `?${editingSearch(history.location.search, key)}`,
            }),
        status: () => edits.status(),
        resizeCanvas: (command, recenter) =>
            engine.resizeCanvas(command, { recenter }),
        calculateLayout: () =>
            openCalculateLayout(document.body, {
                calculate: (options) => engine.calculateLayout(options),
                bringBack: () => engine.bringBack(),
            }),
        edge: () => selectedEdge,
        setRouting: (mode) => engine.setRouting(mode),
        notice: (key) => {
            if (edits.layoutOf(key)) return null;
            const view = resolveView(model, key);
            return view
                ? layoutNotice(view.layout, view.unplaced.length)
                : null;
        },
        align: (edge) => engine.align(edge),
        distribute: (axis) => engine.distribute(axis),
        undo: () => step(engine, "undo"),
        redo: () => step(engine, "redo"),
        showShortcuts: () => openShortcuts(document.body),
        editState: () => editState(engine),
    };
}

/**
 * Wire the engine to the edit session while the page shows. Hand every layout
 * change back at once, or it reverts (ADR 18).
 */
export function startEditing(
    engine: Engine,
    currentView: CurrentView,
    container: HTMLElement,
    model: WorkspaceModel,
): (() => void)[] {
    const edits = editSession();
    const root = document.documentElement;
    let shown = editing();
    root.toggleAttribute("data-editing", shown);

    // Keys work with focus anywhere, by physical key, but leave a field that
    // takes typing alone (spec 17.2).
    const onKey = (event: KeyboardEvent) => {
        if (!editing() || typesText(event.target)) return;
        const command = pageCommand(event);
        if (!command) return;
        event.preventDefault();
        if (command === "save") void edits.save();
        else if (command === "shortcuts") openShortcuts(document.body);
        else if (command === "routing") {
            if (selectedEdge)
                engine.setRouting(nextRouting(selectedEdge.routing));
        } else step(engine, command);
    };
    document.addEventListener("keydown", onKey);
    const paintState = () => paintEditState(container, editState(engine));

    // A failed load comes first: keeping held edits would save them into the
    // file that failed (spec 5.3, 6.2, 264). Any save answers the held edits.
    let removeError: (() => void) | null = null;
    let errorShown: string | null = null;
    let answered = false;
    const answer = (then: () => void) => () => {
        answered = true;
        removeError = null;
        errorShown = null;
        then();
    };
    const paintError = () => {
        const [key] = edits.held();
        if (!key) answered = false;
        const next = failure
            ? `failure:${failure}`
            : key && !answered
              ? "held"
              : null;
        if (next === errorShown) return;
        removeError?.();
        removeError = null;
        errorShown = next;
        if (failure) {
            removeError = showError(FAILED, { detail: failure });
            return;
        }
        if (!key || answered) return;
        // A save refused as stale holds edits the engine may no longer draw
        // (spec 6.2).
        for (const held of edits.held()) {
            const layout = edits.layoutOf(held);
            if (layout) engine.setLayout(held, layout);
        }
        const view = model.findViewByKey(key);
        const title = view ? model.getTitleForView(view) : key;
        removeError = showError(
            `workspace.json changed on disk while ${title} had unsaved changes`,
            {
                actions: [
                    {
                        label: "Keep my changes",
                        run: answer(() => void edits.save()),
                    },
                    {
                        label: "Discard them",
                        run: answer(() => {
                            for (const discarded of edits.discard())
                                engine.setLayout(discarded, {});
                            currentView.render(engine.getCurrentView());
                        }),
                    },
                ],
            },
        );
    };
    paintError();
    paintFailure = paintError;

    return [
        engine.onViewShown((view) => edits.setView(view.key)),
        engine.onLayoutChanged((change) => {
            const first = !edits.layoutOf(change.view);
            engine.setLayout(change.view, edits.record(change));
            // The no-coordinates notice goes once the view holds an edit.
            if (first) currentView.render(engine.getCurrentView());
        }),
        edits.onStatus((status) => {
            paintSaveStatus(container, status);
            paintState();
            paintError();
        }),
        engine.onSelectionChanged(({ elements, edge }) => {
            selected = elements.length;
            selectedEdge = edge;
            paintState();
            paintRouting(container, edge);
        }),
        () => {
            selectedEdge = null;
        },
        // The pencil, Done and Back change only the route, never the view.
        history.listen(() => {
            if (editing() === shown) return;
            shown = editing();
            // Discard goes back to here (spec 4.6).
            if (shown) edits.enter();
            root.toggleAttribute("data-editing", shown);
            engine.setEditing(shown);
            currentView.render(engine.getCurrentView());
        }),
        () => document.removeEventListener("keydown", onKey),
        () => {
            removeError?.();
            if (paintFailure === paintError) paintFailure = null;
        },
        () => root.removeAttribute("data-editing"),
    ];
}

/** Send what waits now, as the page goes, rather than in 5 s. */
export function flushEdits() {
    if (session?.waiting()) void session.save();
}
