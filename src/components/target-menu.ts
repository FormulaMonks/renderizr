/**
 * Follows an activation's one target or offers several in a menu at its
 * anchor (spec 6.1). The engine never navigates.
 */

import type { Anchor } from "../engine/contract";
import type { Target } from "../model";
import Component from "./_component";
import PopupMenu from "./popup-menu";

export default class TargetMenu extends Component {
    readonly #follow: (target: Target) => void;
    #popup: PopupMenu | null = null;

    constructor(element: HTMLElement, follow: (target: Target) => void) {
        super(element);
        this.#follow = follow;
    }

    get isOpen() {
        return this.#popup?.isOpen ?? false;
    }

    activate(targets: Target[], anchor: Anchor) {
        this.close(false);
        if (targets.length === 0) return;
        if (targets.length === 1) {
            this.#follow(targets[0]);
            return;
        }
        if (!this.element) return;
        this.#popup ??= new PopupMenu(this.element, "target-menu");
        this.#popup.open(
            targets.map((target) => ({ label: target.label })),
            anchor,
            (index) => this.#follow(targets[index]),
        );
    }

    close(restoreFocus = true) {
        this.#popup?.close(restoreFocus);
    }

    render() {
        this.clear();
    }

    clear() {
        this.close(false);
    }
}
