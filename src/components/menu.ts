/** The sidebar menu: a nested list on wide screens, a `<select>` on narrow. */

import Component from "./_component";
import styles from "./menu.module.css";

type MenuItem = {
    id: string;
    title: string;
    items?: MenuItem[];
    /**
     * `false` for "on this page" anchors: they emit a selection event but never
     * become the selection, and stay out of the `<select>`.
     */
    selectable?: boolean;
};

type Orientation = "wide" | "narrow";

type BoundListener = {
    target: EventTarget;
    type: string;
    handler: EventListener;
};

export default class Menu<Item extends MenuItem> extends Component {
    #items: Item[];
    #orientation: Orientation | null = null;
    #resizeObserver: ResizeObserver | null = null;
    #callbacks = new Map<string, (item: Item) => void>();
    #selectedItem: Item | null = null;
    #highlightedId: string | null = null;
    #listeners: BoundListener[] = [];
    #redrawCallbacks = new Set<(orientation: Orientation) => void>();

    readonly #fixedOrientation: Orientation | null;

    constructor(
        element: HTMLElement,
        menuItems: Item[],
        orientation: Orientation | null = null,
    ) {
        super(element);
        this.#items = menuItems;
        this.#fixedOrientation = orientation;
    }

    #textContentFn = (item: Item) => `${item.title}`;

    /** The number gets its own column so wrapped titles keep to one edge. */
    #numberFn: ((item: Item) => string) | null = null;

    #addListener(target: EventTarget, type: string, handler: EventListener) {
        target.addEventListener(type, handler);
        this.#listeners.push({ target, type, handler });
    }

    #removeListeners() {
        for (const { target, type, handler } of this.#listeners) {
            target.removeEventListener(type, handler);
        }
        this.#listeners = [];
    }

    #clearMenu() {
        this.#removeListeners();

        if (this.element?.childNodes.length) {
            for (const child of Array.from(this.element.childNodes)) {
                this.element.removeChild(child);
            }
        }
    }

    #findItem(id: string, items: Item[] = this.#items): Item | null {
        for (const item of items) {
            if (item.id === id) return item;

            const nested = item.items as Item[] | undefined;
            if (nested?.length) {
                const found = this.#findItem(id, nested);
                if (found) return found;
            }
        }

        return null;
    }

    #ancestorIds(
        id: string,
        items: Item[] = this.#items,
        trail: string[] = [],
    ): string[] | null {
        for (const item of items) {
            if (item.id === id) return trail;

            const nested = item.items as Item[] | undefined;
            if (nested?.length) {
                const found = this.#ancestorIds(id, nested, [
                    ...trail,
                    item.id,
                ]);
                if (found) return found;
            }
        }

        return null;
    }

    /** The router lives in the hash, so `href="#id"` would leave the page. */
    #onLinkClick = (event: Event) => {
        event.preventDefault();

        const target = (event.currentTarget ??
            event.target) as HTMLAnchorElement;
        const item = this.#findItem(target.dataset?.itemId ?? "");

        if (item) this.setActive(item);
    };

    #onSelectChange = (event: Event) => {
        const target = event.target as HTMLSelectElement;
        const item = this.#findItem(target.value);

        if (item) this.setActive(item);
    };

    #renderList(container: HTMLElement, items: Item[], depth: number) {
        const list = document.createElement("ul");
        list.dataset.depth = `${depth}`;

        for (const item of items) {
            const listItem = document.createElement("li");
            const link = document.createElement("a");

            link.dataset.itemId = `${item.id}`;
            link.dataset.depth = `${depth}`;
            link.href = `#${item.id}`;
            this.#fillLink(link, item);

            listItem.appendChild(link);
            list.appendChild(listItem);

            this.#addListener(link, "click", this.#onLinkClick);

            const nested = item.items as Item[] | undefined;
            if (nested?.length) {
                this.#renderList(listItem, nested, depth + 1);
            }
        }

        container.appendChild(list);
    }

    #fillLink(link: HTMLAnchorElement, item: Item) {
        if (!this.#numberFn) {
            link.textContent = this.#textContentFn(item);
            return;
        }

        const number = document.createElement("span");
        number.className = styles.number;
        number.textContent = this.#numberFn(item);

        const title = document.createElement("span");
        title.className = styles.title;
        title.textContent = this.#textContentFn(item);

        link.classList.add(styles.numbered);
        // The grid drops this space from the layout, but a screen reader
        // still reads "0007 Title" rather than "0007Title".
        link.appendChild(number);
        link.appendChild(document.createTextNode(" "));
        link.appendChild(title);

        const badge = this.#badgeFn?.(item);
        if (badge) {
            const text = title.firstChild;
            title.insertBefore(badge, text);
            title.insertBefore(document.createTextNode(" "), text);
        }
    }

    #badgeFn: ((item: Item) => HTMLElement | null) | null = null;

    /** An option has no room for a badge, so it puts its text in brackets. */
    setBadgeFn(fn: ((item: Item) => HTMLElement | null) | null) {
        this.#badgeFn = fn;
    }

    #optionText(item: Item) {
        const badge = this.#badgeFn?.(item)?.textContent;
        const text = badge
            ? `[${badge}] ${this.#textContentFn(item)}`
            : this.#textContentFn(item);
        return this.#numberFn ? `${this.#numberFn(item)} ${text}` : text;
    }

    #appendOptions(select: HTMLSelectElement, items: Item[], depth: number) {
        for (const item of items) {
            if (item.selectable === false) continue;

            const option = document.createElement("option");
            // Non-breaking spaces: browsers collapse regular ones in options.
            const indent = "   ".repeat(depth);

            option.value = `${item.id}`;
            option.textContent = `${indent}${depth > 0 ? "· " : ""}${this.#optionText(item)}`;
            select.appendChild(option);

            const nested = item.items as Item[] | undefined;
            if (nested?.length) {
                this.#appendOptions(select, nested, depth + 1);
            }
        }
    }

    #renderMenu(orientation: Orientation) {
        if (!this.element) return;

        // Rebuilding must keep where the reader scrolled the sidebar to.
        const { scrollTop } = this.element;

        this.#orientation = orientation;
        this.#clearMenu();

        if (orientation === "narrow") {
            const select = document.createElement("select");
            this.#appendOptions(select, this.#items, 0);
            this.#addListener(select, "change", this.#onSelectChange);
            this.element.appendChild(select);
        } else {
            this.#renderList(this.element, this.#items, 0);
        }

        this.element.scrollTop = scrollTop;
        this.#paint();

        for (const callback of this.#redrawCallbacks) callback(orientation);
    }

    #matchOrientation(): Orientation {
        if (this.#fixedOrientation) return this.#fixedOrientation;
        // Width, not orientation: a phone held sideways is still a phone, and
        // a tall desktop window still has room for a sidebar.
        return window?.matchMedia("(min-width: 900px)").matches
            ? "wide"
            : "narrow";
    }

    /** Repaint the current selection and highlight, emitting nothing. */
    #paint() {
        if (!this.element) return;

        if (this.#orientation === "narrow") {
            const select = this.element.querySelector("select");
            if (select && this.#selectedItem) {
                select.value = this.#selectedItem.id;
            }
            return;
        }

        const anchors =
            this.element.querySelectorAll<HTMLAnchorElement>("a[data-item-id]");
        const ancestors = this.#selectedItem
            ? this.#ancestorIds(this.#selectedItem.id)
            : null;
        const trail = new Set(ancestors ?? []);

        for (const anchor of anchors) {
            const id = anchor.dataset.itemId ?? "";
            const isActive = id === this.#selectedItem?.id;

            anchor.classList.toggle(styles.active, isActive);
            anchor.classList.toggle(styles.activeTrail, trail.has(id));
            anchor.classList.toggle(styles.current, id === this.#highlightedId);

            if (isActive) anchor.setAttribute("aria-current", "true");
            else anchor.removeAttribute("aria-current");
        }
    }

    #emitItemSelection(item: Item) {
        for (const callback of this.#callbacks.values()) {
            callback(item);
        }
    }

    setTextContentFn(fn: (item: Item) => string) {
        this.#textContentFn = fn;
    }

    setNumberFn(fn: (item: Item) => string) {
        this.#numberFn = fn;
    }

    /**
     * After any redraw, whatever the owner drew beside the entries no longer
     * lines up with them.
     */
    onRedraw(callback: (orientation: Orientation) => void) {
        this.#redrawCallbacks.add(callback);
    }

    setItems(items: Item[]) {
        this.#items = items;
        if (this.#orientation) this.#renderMenu(this.#orientation);
    }

    setActive(item: Item | null = this.#selectedItem) {
        if (!item) return;

        if (item.selectable === false) {
            this.#paint();
            this.#emitItemSelection(item);
            return;
        }

        this.#selectedItem = item;
        this.#paint();
        this.#emitItemSelection(item);
    }

    /** Highlights without selecting, for the scroll spy. */
    setHighlighted(id: string | null) {
        if (this.#highlightedId === id) return;

        this.#highlightedId = id;
        this.#paint();
    }

    getSelected(): Item | null {
        return this.#selectedItem;
    }

    onSelectionChange(callback: (item: Item) => void) {
        this.#callbacks.set(callback.name, callback);
    }

    render() {
        if (!this.element) return;

        this.element.classList.add(styles.menu);
        // Built now, so `setActive` has something to paint right away.
        this.#renderMenu(this.#matchOrientation());

        this.#resizeObserver = new ResizeObserver(() => {
            const orientation = this.#matchOrientation();
            // Rebuilding repaints rather than re-selecting: a resize is not
            // a navigation.
            if (orientation !== this.#orientation) {
                this.#renderMenu(orientation);
            }
        });

        this.#resizeObserver.observe(this.element);
    }

    clear() {
        this.#resizeObserver?.disconnect();
        this.#resizeObserver = null;
        this.#clearMenu();
        this.#orientation = null;
        this.#selectedItem = null;
        this.#highlightedId = null;
    }
}
