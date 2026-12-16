/**
 * The view toolbar's perspective button and menu. It holds no choice of its
 * own: the page writes the pick to the address and shows it back.
 */

import perspectiveIcon from "bootstrap-icons/icons/binoculars.svg?raw";
import perspectiveOnIcon from "bootstrap-icons/icons/binoculars-fill.svg?raw";
import Component from "./_component";
import PopupMenu from "./popup-menu";
import { type KeyPress, notation, SHORTCUTS, typesText } from "./shortcuts";
// Borrows the toolbar's button group so it matches the label toggles.
import styles from "./current-view.module.css";

export const NO_PERSPECTIVE = "No perspective";

const GAP = 4;

/** By physical key, so the character Option+P types on macOS doesn't count. */
export function isPerspectiveKey(event: Partial<KeyPress>): boolean {
    return (
        event.code === "KeyP" &&
        event.altKey === true &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey
    );
}

export function onPerspectiveKey(open: () => void): () => void {
    const onKey = (event: KeyboardEvent) => {
        if (!isPerspectiveKey(event) || typesText(event.target)) return;
        event.preventDefault();
        open();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
}

export default class PerspectiveControl extends Component {
    readonly #pick: (name: string | null) => void;
    #group: HTMLElement | null = null;
    #names: readonly string[] = [];
    #selected: string | null = null;
    #popup: PopupMenu | null = null;

    constructor(pick: (name: string | null) => void) {
        super(null);
        this.#pick = pick;
    }

    /** The toolbar draws itself again on every view, so it mounts each time. */
    mount(toolbar: HTMLElement) {
        this.element = toolbar;
        this.render();
    }

    render() {
        this.clear();
        const toolbar = this.element;
        if (!toolbar) return;
        const group = document.createElement("div");
        group.className = `perspective-buttons ${styles.btnGroup}`;
        const button = document.createElement("button");
        button.className = "perspective";
        button.setAttribute("aria-haspopup", "menu");
        button.addEventListener("click", () => this.#toggle());
        group.appendChild(button);
        const labels = toolbar.querySelector(".actions");
        toolbar.insertBefore(
            group,
            labels ? labels.nextSibling : toolbar.firstChild,
        );
        this.#group = group;
        this.#paint();
    }

    /** `selected` is the name the address holds; the view may not draw it. */
    show(names: readonly string[], selected: string | null) {
        this.#names = names;
        this.#selected = selected;
        if (this.#popup?.isOpen) this.close(false);
        this.#paint();
    }

    select(selected: string | null) {
        this.show(this.#names, selected);
    }

    on(): string | null {
        return this.#selected !== null && this.#names.includes(this.#selected)
            ? this.#selected
            : null;
    }

    #button(): HTMLButtonElement | null {
        return this.#group?.querySelector("button") ?? null;
    }

    #paint() {
        const group = this.#group;
        const button = this.#button();
        if (!group || !button) return;
        group.hidden = this.#names.length === 0;
        const on = this.on();
        const key = notation(SHORTCUTS.perspective);
        const label = on
            ? `Perspective: ${on} (${key})`
            : `Perspectives (${key})`;
        button.innerHTML = on ? perspectiveOnIcon : perspectiveIcon;
        button.dataset.active = on ? "true" : "";
        button.setAttribute("aria-pressed", String(on !== null));
        button.title = label;
        button.setAttribute("aria-label", label);
    }

    #toggle() {
        if (this.#popup?.isOpen) this.close(true);
        else this.open();
    }

    open() {
        const button = this.#button();
        if (!button || this.#group?.hidden) return;
        const on = this.on();
        const choices: (string | null)[] = [null, ...this.#names];
        const box = button.getBoundingClientRect();
        this.#popup ??= new PopupMenu(document.body, "perspective-menu");
        this.#popup.open(
            choices.map((name) => ({
                label: name ?? NO_PERSPECTIVE,
                checked: name === on,
            })),
            { x: box.left, y: box.bottom + GAP },
            (index) => this.#pick(choices[index] ?? null),
            { opener: button },
        );
    }

    close(restoreFocus = true) {
        this.#popup?.close(restoreFocus);
    }

    clear() {
        this.close(false);
        this.#group?.remove();
        this.#group = null;
    }
}
