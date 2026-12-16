/** The diagrams page's drawer, which lists the views and switches them. */

import { readSetting, writeSetting } from "../storage";
import type { ModelView, WorkspaceModel } from "../model";
import collapseIcon from "bootstrap-icons/icons/arrow-bar-left.svg?raw";
import expandIcon from "bootstrap-icons/icons/arrow-bar-right.svg?raw";
import componentIcon from "bootstrap-icons/icons/box-seam.svg?raw";
import containerIcon from "bootstrap-icons/icons/boxes.svg?raw";
import dynamicIcon from "bootstrap-icons/icons/collection-play-fill.svg?raw";
import imageIcon from "bootstrap-icons/icons/file-earmark-image.svg?raw";
import filteredIcon from "bootstrap-icons/icons/funnel.svg?raw";
import systemLandscapeIcon from "bootstrap-icons/icons/globe2.svg?raw";
import systemContextIcon from "bootstrap-icons/icons/layout-wtf.svg?raw";
import customIcon from "bootstrap-icons/icons/pentagon.svg?raw";
import deploymentIcon from "bootstrap-icons/icons/rocket-takeoff.svg?raw";
import history from "history/hash";
import { inOtherWorkspace, workspaceOf } from "../workspace-trail";
import Component from "./_component";
import styles from "./diagram-navigation.module.css";

const DiagramIcon = new Map([
    ["SystemLandscape", systemLandscapeIcon],
    ["SystemContext", systemContextIcon],
    ["Container", containerIcon],
    ["Component", componentIcon],
    ["Dynamic", dynamicIcon],
    ["Deployment", deploymentIcon],
    ["Image", imageIcon],
    ["Mermaid", imageIcon],
    ["Custom", customIcon],
    ["Filtered", filteredIcon],
]);

/**
 * Trims the middle, since Structurizr names put what tells views apart last.
 * The limit fits the two lines `.name` clamps to.
 */
const shorten = (name: string, limit = 60) => {
    if (name.length <= limit) return name;

    const tail = Math.min(24, Math.floor(limit / 2));
    const head = limit - tail - 1;
    return `${name.slice(0, head).trimEnd()}…${name.slice(-tail).trimStart()}`;
};

/** Tells views apart once the drawer shows only icons. */
const abbreviate = (key: string) => {
    const digits = key.match(/(\d+)\s*$/)?.[1];
    const letters = key.replace(/[^A-Za-z]/g, "");
    const capitals = letters.match(/[A-Z]/g) ?? [];
    const base =
        capitals.length >= 2
            ? capitals.slice(0, 3).join("")
            : letters.slice(0, 3).toUpperCase();

    return digits ? `${base.slice(0, 2)}${Number(digits)}` : base;
};

const COLLAPSED_KEY = "renderizr:diagramDrawerCollapsed";
const SCROLL_KEY = "renderizr:diagramDrawerScroll";

export type ViewSwitcher = {
    getCurrentView(): { key: string } | null | undefined;
    changeView(key: string): void;
};

export default class DiagramNavigation extends Component {
    #diagram: ViewSwitcher;
    #model: WorkspaceModel;
    #navElements: ModelView[] = [];
    #eventListeners: Map<string, (event: Event) => void> = new Map();
    #unlisten: (() => void) | null = null;
    #collapsed = readSetting(COLLAPSED_KEY) === "true";
    #list: HTMLElement | null = null;
    /** Stops a switcher that echoes changes back from looping forever. */
    #shown: string | null = null;
    /** As the address names it when the drawer is drawn (ADR 26). */
    #workspace: string | null = null;
    /** Edit mode still opens a filtered view's hidden base view (spec 4.6). */
    #reachable: (key: string) => boolean;
    /** Edit mode holds a click while changes wait for a save (spec 7.5). */
    #guard: (proceed: () => void) => void;

    constructor(
        element: HTMLElement,
        diagram: ViewSwitcher,
        model: WorkspaceModel,
        reachable: (key: string) => boolean = () => false,
        guard: (proceed: () => void) => void = (proceed) => proceed(),
    ) {
        super(element);
        this.#diagram = diagram;
        this.#model = model;
        this.#navElements = model.getViews();
        this.#reachable = reachable;
        this.#guard = guard;
    }

    #canOpen(key: string) {
        return (
            this.#navElements.some((el) => el.key === key) ||
            this.#reachable(key)
        );
    }

    #items() {
        return Array.from(
            this.element?.querySelectorAll<HTMLElement>("li[data-viewkey]") ??
                [],
        );
    }

    #addEvents() {
        for (const item of this.#items()) {
            const key = item.dataset.viewkey;
            if (!key) continue;

            const callback = (event: Event) => {
                event.preventDefault();
                if (key === this.#shown) this.changeView(key);
                else this.#guard(() => this.changeView(key));
            };

            this.#eventListeners.set(key, callback);
            item.addEventListener("click", callback);
        }
    }

    #removeEvents() {
        for (const item of this.#items()) {
            const key = item.dataset.viewkey;
            const callback = key ? this.#eventListeners.get(key) : undefined;
            if (callback) item.removeEventListener("click", callback);
        }
        this.#eventListeners.clear();
    }

    #setViewInUrl(viewKey: string, replace: boolean) {
        const search = new URLSearchParams(history.location.search);
        if (search.get("view") === viewKey) return;
        search.set("view", viewKey);

        // Only a click pushes; recording the rest made Back need two presses.
        const next = { search: search.toString() };
        if (replace) history.replace(next);
        else history.push(next);
    }

    #followUrl = ({
        pathname,
        search,
    }: {
        pathname: string;
        search: string;
    }) => {
        if (inOtherWorkspace(pathname, this.#workspace)) return;
        const viewKey = new URLSearchParams(search).get("view");
        if (!viewKey) return;
        if (this.#diagram.getCurrentView()?.key === viewKey) return;
        if (!this.#canOpen(viewKey)) return;

        this.changeView(viewKey, true);
    };

    #getViewFromUrl() {
        const view = new URLSearchParams(history.location.search).get("view");
        return view && this.#canOpen(view) ? view : undefined;
    }

    #rememberScroll = () => {
        if (this.#list)
            writeSetting(this.#scrollKey(), String(this.#list.scrollTop));
    };

    /** The landscape keeps the key a lone workspace has always read. */
    #scrollKey = () =>
        this.#workspace === null
            ? SCROLL_KEY
            : `${SCROLL_KEY}:${this.#workspace}`;

    #restoreScroll() {
        if (!this.#list) return;
        const saved = Number(readSetting(this.#scrollKey()) ?? "0");
        if (Number.isFinite(saved) && saved > 0) this.#list.scrollTop = saved;
    }

    #revealActive(viewKey: string) {
        const item = this.element?.querySelector(
            `li[data-viewkey="${viewKey}"]`,
        );
        if (!item || !this.#list) return;

        const list = this.#list.getBoundingClientRect();
        const box = item.getBoundingClientRect();
        if (box.top < list.top || box.bottom > list.bottom) {
            item.scrollIntoView({ block: "nearest" });
        }
    }

    #setCollapsed(collapsed: boolean) {
        this.#collapsed = collapsed;
        this.element?.classList.toggle(styles.collapsed, collapsed);
        writeSetting(COLLAPSED_KEY, String(collapsed));

        const toggle = this.element?.querySelector<HTMLButtonElement>(
            `.${styles.toggle}`,
        );
        if (!toggle) return;

        toggle.innerHTML = collapsed ? expandIcon : collapseIcon;
        toggle.title = collapsed ? "Show view names" : "Collapse to icons";
        toggle.setAttribute("aria-label", toggle.title);
        toggle.setAttribute("aria-expanded", String(!collapsed));
    }

    #handleToggle = () => this.#setCollapsed(!this.#collapsed);

    changeView(viewKey?: string, replace = false) {
        if (!viewKey) return;

        for (const item of this.#items()) {
            const active = item.dataset.viewkey === viewKey;
            item.classList.toggle(styles.active, active);
            const button = item.querySelector("button");
            if (active) button?.setAttribute("aria-current", "true");
            else button?.removeAttribute("aria-current");
        }

        this.#setViewInUrl(viewKey, replace);
        this.#revealActive(viewKey);
        if (viewKey === this.#shown) return;
        this.#shown = viewKey;
        this.#diagram.changeView(viewKey);
    }

    render() {
        if (!this.element) return;
        this.clear();
        this.#workspace = workspaceOf(history.location.pathname);
        this.element.classList.add(styles.drawer);

        this.element.innerHTML = `
            <button type="button" class="${styles.toggle}"></button>
            <div class="${styles.list}">
                <ul>
                    ${this.#navElements
                        .map((view) => {
                            const name = this.#model.getDrawerNameForView(view);
                            const label = `${name} (#${view.key})`;
                            const initials = abbreviate(view.key);

                            return `
                        <li data-viewkey="${view.key}">
                            <button type="button" title="${label}" aria-label="${label}">
                                <span class="${styles.icon}">${DiagramIcon.get(view.type) ?? customIcon}</span>
                                <span class="${styles.initials}" aria-hidden="true">${initials}</span>
                                <span class="${styles.label}">
                                    <span class="${styles.name}">${shorten(name)}</span>
                                    <span class="${styles.key}">#${view.key}</span>
                                </span>
                            </button>
                        </li>`;
                        })
                        .join("")}
                </ul>
            </div>
        `;

        this.#list = this.element.querySelector(`.${styles.list}`);
        this.#list?.addEventListener("scroll", this.#rememberScroll, {
            passive: true,
        });

        this.element
            .querySelector(`.${styles.toggle}`)
            ?.addEventListener("click", this.#handleToggle);
        this.#setCollapsed(this.#collapsed);
        this.#restoreScroll();
        this.#addEvents();

        const startingViewKey =
            this.#getViewFromUrl() ?? this.#navElements[0]?.key;
        if (startingViewKey) this.changeView(startingViewKey, true);

        this.#unlisten?.();
        this.#unlisten = history.listen((update) =>
            this.#followUrl(update.location),
        );
    }

    clear() {
        this.#removeEvents();
        this.#unlisten?.();
        this.#unlisten = null;
        this.#list?.removeEventListener("scroll", this.#rememberScroll);
        this.element
            ?.querySelector(`.${styles.toggle}`)
            ?.removeEventListener("click", this.#handleToggle);
        this.#list = null;
        if (this.element) this.element.innerHTML = "";
    }
}
