/**
 * The diagrams page: a full-viewport shell around the engine (ADR 3, 6).
 * Edit mode's part lives in `diagrams-edit.ts` (ADR 15).
 */

import history from "history/hash";
import CurrentView, {
    applyDiagramTheme,
    getDiagramTheme,
    readLabelState,
} from "../components/current-view";
import DiagramNavigation from "../components/diagram-navigation";
import { isEditingRoute, readingSearch } from "../components/editing-route";
import { exportSaver, type SaveExport } from "../components/save-export";
import PerspectiveControl, {
    onPerspectiveKey,
} from "../components/perspective-control";
import TargetMenu from "../components/target-menu";
import { showNotice } from "../components/toast";
import { type Engine, isAbortError, mountEngine } from "../engine";
import {
    elementTargets,
    isEditable,
    mermaidNodeOf,
    mermaidNodeTargets,
    relationshipTargets,
    type Target,
    WorkspaceModel,
} from "../model";
import Page from "./_page";
import {
    editingRoute,
    editSession,
    flushEdits,
    leave,
    liveWorkspace,
    onWorkspace,
    showBlank,
    startEditing,
    swapWorkspace,
} from "./diagrams-edit";
import styles from "./diagrams.module.css";
import { disclaimerKind, showDisclaimer } from "../components/disclaimer";
import {
    buildDate,
    crossWorkspace,
    currentWorkspace,
    setLinksOf,
} from "../current-workspace";
import { showDevBlank } from "../dev-set";
import {
    followPerspective,
    type PerspectiveFollower,
} from "../perspective-address";

/** Whether the page shows the editing route (spec 4.6). */
const editing = () =>
    __RENDERIZR_EDIT_MODE__ && isEditingRoute(history.location.search);

/**
 * Go where `target` leads (spec 6.1, ADR 26). Edit mode's `guard` holds a
 * switch while changes wait for a save (spec 7.5).
 */
function follow(
    target: Target,
    changeView: (key: string) => void,
    guard: (proceed: () => void) => void,
) {
    switch (target.kind) {
        case "view":
            guard(() => changeView(target.key));
            return;
        case "documentation":
        case "decisions":
            guard(() => history.push({ search: target.search }));
            return;
        case "workspace":
            guard(() => crossWorkspace(target));
            return;
        case "link":
            window.open(target.url, "_blank", "noopener,noreferrer");
            return;
    }
}

/**
 * The URL may open a filtered view's base view on the editing route, though
 * the drawer doesn't list it (spec 4.6).
 */
const reachableIn = (model: WorkspaceModel) => (key: string | null) => {
    if (!key || !editing()) return false;
    const view = model.findViewByKey(key);
    return view ? isEditable(view) : false;
};

const goOn = (proceed: () => void) => proceed();

export default class Diagrams extends Page {
    #engine: Engine | null = null;
    #abort: AbortController | null = null;
    #unsubscribe: (() => void)[] = [];
    #targetMenu: TargetMenu | null = null;
    #perspective: PerspectiveFollower | null = null;
    #perspectiveControl: PerspectiveControl | null = null;
    #workspace: string | null | undefined = undefined;

    /**
     * Nothing waits on it: a viewer that never answers only hides the export
     * group.
     */
    readonly #saving: Promise<SaveExport | null> = exportSaver();

    render() {
        if (!this.container) return;
        this.clear();

        applyDiagramTheme(getDiagramTheme());
        document.documentElement.dataset.diagramShell = "";

        // Edit mode draws what the disk last held (ADR 26, spec 6.1).
        const entered = currentWorkspace();
        const workspace = __RENDERIZR_EDIT_MODE__
            ? liveWorkspace(entered.workspace)
            : entered.workspace;
        const set = setLinksOf(entered);
        const model = new WorkspaceModel(workspace, set);
        const views = model.getViews();
        const requested = new URLSearchParams(history.location.search).get(
            "view",
        );
        const reachable = reachableIn(model);
        const first =
            views.find((view) => view.key === requested)?.key ??
            (requested && reachable(requested) ? requested : undefined) ??
            views[0]?.key;

        this.container.classList.add(styles.pageContent);
        this.container.innerHTML = `
            <div class="${styles.layout}">
                <nav id="structurizr-diagram-navigation" aria-label="Views"></nav>
                <div class="${styles.main}">
                    <section id="structurizr-current-view"></section>
                    <div id="structurizr-diagram-target" class="${styles.diagramTarget}">
                        <div class="loading">Loading workspace...</div>
                    </div>
                </div>
            </div>
        `;

        const target = this.container.querySelector<HTMLElement>(
            "#structurizr-diagram-target",
        ) as HTMLElement;

        // A DSL that never parsed leaves only the error to show (spec 5.3).
        if (__RENDERIZR_EDIT_MODE__ && showBlank(target)) return;
        // So does `pnpm dev` before any set loaded (spec 264).
        if (showDevBlank(target)) return;

        // Without a view nothing would ever replace the loading message.
        if (!first) {
            target.innerHTML = `<p class="${styles.empty}">This workspace has no views.</p>`;
            return;
        }
        const abort = new AbortController();
        this.#abort = abort;

        const opened = this.#workspace === undefined;
        const crossed = !opened && this.#workspace !== entered.slug;
        this.#workspace = entered.slug;
        const control = new PerspectiveControl((name) =>
            this.#perspective?.pick(name),
        );
        this.#perspectiveControl = control;
        this.#perspective = followPerspective({
            history,
            model,
            workspace: entered.name,
            crossed,
            opened,
            notice: (text) => void showNotice(text),
            apply: (name) => {
                this.#engine?.setPerspective(name);
                control.select(name);
            },
        });

        mountEngine(
            target,
            {
                workspace,
                set,
                view: first,
                font: entered.branding.font?.family ?? null,
                fontMetrics: entered.branding.font?.metrics ?? null,
                buildDate,
                colorScheme: getDiagramTheme(),
                labels: readLabelState(),
                perspective: this.#perspective.selected(),
                // A page render keeps the edit session's layouts.
                ...(__RENDERIZR_EDIT_MODE__
                    ? { editing: editing(), layouts: editSession().layouts() }
                    : {}),
            },
            abort.signal,
        ).then(
            (engine) => {
                if (abort.signal.aborted) {
                    engine.unmount();
                    return;
                }
                this.#engine = engine;
                // The address may have changed while the engine mounted.
                engine.setPerspective(this.#perspective?.selected() ?? null);
                this.#start(engine, model, reachable);
            },
            (error) => {
                if (!isAbortError(error)) throw error;
            },
        );
    }

    #start(
        engine: Engine,
        model: WorkspaceModel,
        reachable: (key: string) => boolean,
    ) {
        const swap = __RENDERIZR_EDIT_MODE__
            ? onWorkspace((arrival) => {
                  const after = new WorkspaceModel(arrival.workspace);
                  // Measure changes from what the file held last, this page's
                  // own saves included (spec 6.3).
                  const before = arrival.previous
                      ? new WorkspaceModel(arrival.previous)
                      : model;
                  this.#stop();
                  this.#perspective?.swap(after);
                  swapWorkspace(engine, before, after, arrival);
                  this.#start(engine, after, reachableIn(after));
              })
            : null;

        const guard = __RENDERIZR_EDIT_MODE__
            ? (proceed: () => void) => void leave(engine, model, proceed)
            : goOn;

        const navigation = this.addComponent(
            new DiagramNavigation(
                document.getElementById(
                    "structurizr-diagram-navigation",
                ) as HTMLElement,
                {
                    getCurrentView: () => engine.getCurrentView(),
                    changeView: (key) => engine.showView(key),
                },
                model,
                reachable,
                guard,
            ),
        );

        const currentView = this.addComponent(
            new CurrentView(
                document.getElementById(
                    "structurizr-current-view",
                ) as HTMLElement,
                engine,
                model,
                __RENDERIZR_EDIT_MODE__ ? editingRoute(engine, model) : null,
                this.#saving,
                this.#perspectiveControl,
            ),
        );

        this.renderAllComponents();

        const menu = new TargetMenu(this.container as HTMLElement, (target) =>
            follow(target, (key) => navigation.changeView(key), guard),
        );
        menu.render();
        this.#targetMenu = menu;
        const current = () => engine.getCurrentView().key;

        this.#unsubscribe = [
            engine.onViewShown((view, _animation, perspectives) => {
                // A view edit mode can't edit drops to reading (spec 7.5).
                if (editing() && !isEditable(view)) {
                    history.replace({
                        search: readingSearch(history.location.search),
                    });
                }
                currentView.render(view);
                const follower = this.#perspective;
                if (follower) {
                    this.#perspectiveControl?.show(
                        perspectives,
                        follower.selected(),
                    );
                    follower.viewShown(
                        model.getDrawerNameForView(view) || view.key,
                        perspectives,
                    );
                }
                showDisclaimer(disclaimerKind(view));
            }),
            onPerspectiveKey(() => this.#perspectiveControl?.open()),
            engine.onElementActivated((id, anchor) => {
                const element = model.findElementById(id);
                if (element) {
                    menu.activate(
                        elementTargets(model, element, current()),
                        anchor,
                    );
                    return;
                }
                // A Mermaid node isn't in the model; its diagram holds its link.
                const view = model.findViewByKey(current());
                const node = mermaidNodeOf(view, id);
                if (!node) return;
                menu.activate(
                    mermaidNodeTargets(model, node.link, current()),
                    anchor,
                );
            }),
            engine.onRelationshipActivated((id, anchor) => {
                const relationship = model.findRelationshipById(id);
                if (!relationship) return;
                menu.activate(
                    relationshipTargets(model, relationship, current()),
                    anchor,
                );
            }),
        ];

        if (__RENDERIZR_EDIT_MODE__ && swap)
            this.#unsubscribe.push(
                swap,
                ...startEditing(
                    engine,
                    currentView,
                    this.container as HTMLElement,
                    model,
                ),
            );
    }

    #stop() {
        for (const unsubscribe of this.#unsubscribe) unsubscribe();
        this.#unsubscribe = [];
        this.#targetMenu?.clear();
        this.#targetMenu = null;
        this.removeAllComponents();
        this.components.clear();
    }

    clear() {
        if (__RENDERIZR_EDIT_MODE__) flushEdits();
        // The island goes before the router replaces the page.
        this.#abort?.abort();
        this.#abort = null;
        this.#stop();
        this.#perspective?.stop();
        this.#perspective = null;
        this.#perspectiveControl?.clear();
        this.#perspectiveControl = null;
        this.#engine?.unmount();
        this.#engine = null;
        delete document.documentElement.dataset.diagramShell;
        if (this.container) this.container.innerHTML = "";
    }
}
