/**
 * The pencil into editing and the edit toolbar (spec 4.6, 17.1). Only edit
 * mode draws them; builds compile this module out (ADR 15).
 */

import type {
    AlignEdge,
    CanvasCommand,
    DistributeAxis,
    SelectionState,
} from "../engine/contract";
import { ALIGN_MINIMUM, DISTRIBUTE_MINIMUM } from "../engine/geometry/arrange";
import type { ModelView, WorkspaceModel } from "../model";
import { whyNotEditable } from "../model/editable";
import type { SaveStatus } from "./edit-session";
import { notation, SHORTCUTS } from "./shortcuts";
import styles from "./current-view.module.css";
import pencilIcon from "bootstrap-icons/icons/pencil.svg?raw";
import decreaseIcon from "bootstrap-icons/icons/arrows-angle-contract.svg?raw";
import increaseIcon from "bootstrap-icons/icons/arrows-angle-expand.svg?raw";
import autoIcon from "bootstrap-icons/icons/bounding-box.svg?raw";
import calculateIcon from "bootstrap-icons/icons/diagram-3.svg?raw";
import alignLeftIcon from "bootstrap-icons/icons/align-start.svg?raw";
import alignCenterIcon from "bootstrap-icons/icons/align-center.svg?raw";
import alignRightIcon from "bootstrap-icons/icons/align-end.svg?raw";
import alignTopIcon from "bootstrap-icons/icons/align-top.svg?raw";
import alignMiddleIcon from "bootstrap-icons/icons/align-middle.svg?raw";
import alignBottomIcon from "bootstrap-icons/icons/align-bottom.svg?raw";
import distributeHorizontalIcon from "bootstrap-icons/icons/distribute-horizontal.svg?raw";
import distributeVerticalIcon from "bootstrap-icons/icons/distribute-vertical.svg?raw";
import undoIcon from "bootstrap-icons/icons/arrow-counterclockwise.svg?raw";
import redoIcon from "bootstrap-icons/icons/arrow-clockwise.svg?raw";
import keyboardIcon from "bootstrap-icons/icons/keyboard.svg?raw";
import directIcon from "bootstrap-icons/icons/arrow-up-right.svg?raw";
import orthogonalIcon from "bootstrap-icons/icons/arrow-90deg-right.svg?raw";
import curvedIcon from "bootstrap-icons/icons/bezier2.svg?raw";
import discardIcon from "bootstrap-icons/icons/x-circle.svg?raw";
import doneIcon from "bootstrap-icons/icons/check-circle.svg?raw";

export type EditingRoute = {
    isEditing(): boolean;
    edit(key: string): void;
    done(): void;
    /** Puts every view back as it was on entering editing, and saves that. */
    discard(): void;
    href(key: string): string;
    status(): SaveStatus;
    notice(key: string): string | null;
    resizeCanvas(command: CanvasCommand, recenter: boolean): void;
    calculateLayout(): void;
    align(edge: AlignEdge): void;
    distribute(axis: DistributeAxis): void;
    undo(): void;
    redo(): void;
    showShortcuts(): void;
    editState(): EditState;
    edge(): SelectionState["edge"];
    setRouting(mode: Routing): void;
};

type Routing = NonNullable<SelectionState["edge"]>["routing"];

/** A click moves round Direct, Orthogonal and Curved (spec 12.2). */
const ROUTINGS: Record<Routing, { icon: string; next: Routing }> = {
    Direct: { icon: directIcon, next: "Orthogonal" },
    Orthogonal: { icon: orthogonalIcon, next: "Curved" },
    Curved: { icon: curvedIcon, next: "Direct" },
};

export const nextRouting = (mode: Routing): Routing => ROUTINGS[mode].next;

export function paintRouting(root: ParentNode, edge: SelectionState["edge"]) {
    const button = root.querySelector<HTMLButtonElement>(".routing-mode");
    if (!button) return;
    button.hidden = edge === null;
    if (!edge) return;
    const { icon, next } = ROUTINGS[edge.routing];
    const label = `Routing mode: ${edge.routing}`;
    button.dataset.next = next;
    button.title = `${label} (click or ${notation(SHORTCUTS.routing)} for ${next})`;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-keyshortcuts", SHORTCUTS.routing);
    button.innerHTML = icon;
}

export type EditState = { selected: number; undo: boolean; redo: boolean };

const ALIGN_BUTTONS: [AlignEdge, string, string][] = [
    ["left", "Align left", alignLeftIcon],
    ["center", "Align horizontal centers", alignCenterIcon],
    ["right", "Align right", alignRightIcon],
    ["top", "Align top", alignTopIcon],
    ["middle", "Align vertical centers", alignMiddleIcon],
    ["bottom", "Align bottom", alignBottomIcon],
];

const DISTRIBUTE_BUTTONS: [DistributeAxis, string, string][] = [
    ["horizontal", "Distribute horizontally", distributeHorizontalIcon],
    ["vertical", "Distribute vertically", distributeVerticalIcon],
];

const CANVAS_BUTTONS: [CanvasCommand, string, string][] = [
    ["decrease", "Decrease the canvas size", decreaseIcon],
    ["increase", "Increase the canvas size", increaseIcon],
    ["auto", "Fit the canvas to the diagram", autoIcon],
];

const RECENTER_HINT = "hold Alt to keep the diagram where it is";

const named = (name: string, combo?: string) =>
    combo
        ? `title="${name} (${notation(combo)})" aria-label="${name}" aria-keyshortcuts="${combo.replace("Mod", "Control")}"`
        : `title="${name}" aria-label="${name}"`;

const STATUS_TEXT: Record<SaveStatus["state"], string> = {
    saved: "Saved",
    unsaved: "Unsaved changes",
    saving: "Saving…",
    failed: "Save failed",
};

/** The dot's text stays for assistive technology though hidden from sight. */
export function paintSaveStatus(root: ParentNode, status: SaveStatus) {
    const dot = root.querySelector<HTMLElement>(".save-status");
    if (!dot) return;
    const name = STATUS_TEXT[status.state];
    const text = status.reason ? `${name}: ${status.reason}` : name;
    dot.textContent = text;
    dot.title =
        status.state === "saved" && status.savedAt !== undefined
            ? `Last saved at ${new Date(status.savedAt).toLocaleString()}`
            : text;
    dot.dataset.state = status.state;
}

export function paintEditState(root: ParentNode, state: EditState) {
    for (const button of root.querySelectorAll<HTMLButtonElement>(
        ".align-selection",
    ))
        button.disabled = state.selected < ALIGN_MINIMUM;
    for (const button of root.querySelectorAll<HTMLButtonElement>(
        ".distribute-selection",
    ))
        button.disabled = state.selected < DISTRIBUTE_MINIMUM;
    const undo = root.querySelector<HTMLButtonElement>(".undo-layout");
    if (undo) undo.disabled = !state.undo;
    const redo = root.querySelector<HTMLButtonElement>(".redo-layout");
    if (redo) redo.disabled = !state.redo;
}

const AUTOMATIC_LAYOUT_REASON =
    "This view uses automatic layout; remove `autoLayout` from the DSL to edit it.";

const HINT_GAP = 6;

let hints = 0;

/**
 * Shows at once, where the browser's own tooltip waits, and as a popover so
 * the toolbar's sideways scroll on a phone can't clip it.
 */
function hint(group: HTMLElement, reason: string) {
    const pencil = group.querySelector<HTMLElement>(".edit-view");
    if (!pencil) return;
    const tip = document.createElement("span");
    tip.id = `edit-hint-${++hints}`;
    tip.className = `edit-hint ${styles.hint}`;
    tip.setAttribute("role", "tooltip");
    tip.setAttribute("popover", "manual");
    tip.textContent = reason;
    pencil.setAttribute("aria-describedby", tip.id);
    group.appendChild(tip);

    const isOpen = () => tip.matches(":popover-open");
    const show = () => {
        if (!tip.isConnected || isOpen()) return;
        tip.showPopover?.();
        const anchor = pencil.getBoundingClientRect();
        const room = document.documentElement.clientWidth;
        const left = Math.min(
            anchor.right - tip.offsetWidth,
            room - tip.offsetWidth - HINT_GAP,
        );
        tip.style.left = `${Math.max(HINT_GAP, left)}px`;
        tip.style.top = `${anchor.bottom + HINT_GAP}px`;
    };
    const hide = () => {
        if (isOpen()) tip.hidePopover?.();
    };
    pencil.addEventListener("mouseenter", show);
    pencil.addEventListener("focus", show);
    pencil.addEventListener("mouseleave", hide);
    pencil.addEventListener("blur", hide);
    pencil.addEventListener("keydown", (event) => {
        if (event.key === "Escape") hide();
    });
}

const escapeAttribute = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function editToolbar(group: HTMLElement, route: EditingRoute) {
    // A group of groups, so the toolbar wraps between them.
    group.className = `edit-toolbar ${styles.editToolbar}`;
    group.innerHTML = `
        <div class="arrange-buttons ${styles.btnGroup}" role="group" aria-label="Arrange the selection">
            ${ALIGN_BUTTONS.map(
                ([edge, name, icon]) =>
                    `<button type="button" class="align-selection" data-edge="${edge}" ${named(name, SHORTCUTS[edge])}>${icon}</button>`,
            ).join("")}
            ${DISTRIBUTE_BUTTONS.map(
                ([axis, name, icon]) =>
                    `<button type="button" class="distribute-selection" data-axis="${axis}" ${named(name, SHORTCUTS[axis])}>${icon}</button>`,
            ).join("")}
            <button type="button" class="routing-mode" hidden></button>
        </div>
        <div class="history-buttons ${styles.btnGroup}" role="group" aria-label="History">
            <button type="button" class="undo-layout" ${named("Undo", SHORTCUTS.undo)}>${undoIcon}</button>
            <button type="button" class="redo-layout" ${named("Redo", SHORTCUTS.redo)}>${redoIcon}</button>
        </div>
        <div class="canvas-buttons ${styles.btnGroup}" role="group" aria-label="Layout and canvas">
            <button type="button" class="calculate-layout" ${named("Calculate layout")}>${calculateIcon}</button>
            ${CANVAS_BUTTONS.map(
                ([command, label, icon]) =>
                    `<button type="button" class="resize-canvas" data-command="${command}" title="${label} (${RECENTER_HINT})" aria-label="${label}">${icon}</button>`,
            ).join("")}
        </div>
        <div class="edit-buttons ${styles.btnGroup}">
            <button type="button" class="show-shortcuts" ${named("Keyboard shortcuts", SHORTCUTS.shortcuts)}>${keyboardIcon}</button>
            <span class="save-status ${styles.saveStatus}" role="status" aria-live="polite"></span>
            <button type="button" class="discard-editing ${styles.done}" ${named("Discard changes and close")}>${discardIcon}</button>
            <button type="button" class="done-editing ${styles.done}" ${named("Save and close")}>${doneIcon}</button>
        </div>
    `;
    const on = (
        selector: string,
        action: (button: HTMLElement, event: Event) => void,
    ) => {
        for (const button of group.querySelectorAll<HTMLElement>(selector))
            button.addEventListener("click", (event) => action(button, event));
    };
    on(".align-selection", (button) =>
        route.align(button.dataset.edge as AlignEdge),
    );
    on(".distribute-selection", (button) =>
        route.distribute(button.dataset.axis as DistributeAxis),
    );
    on(".routing-mode", (button) => {
        if (button.dataset.next)
            route.setRouting(button.dataset.next as Routing);
    });
    on(".undo-layout", () => route.undo());
    on(".redo-layout", () => route.redo());
    on(".calculate-layout", () => route.calculateLayout());
    on(".resize-canvas", (button, event) =>
        route.resizeCanvas(
            button.dataset.command as CanvasCommand,
            !(event as MouseEvent).altKey,
        ),
    );
    on(".show-shortcuts", () => route.showShortcuts());
    on(".discard-editing", () => route.discard());
    on(".done-editing", () => route.done());
    paintSaveStatus(group, route.status());
    paintEditState(group, route.editState());
    paintRouting(group, route.edge());
}

/** A filtered view's disabled pencil links to its base view instead. */
export function editButtons(
    view: ModelView,
    model: WorkspaceModel,
    route: EditingRoute,
): HTMLElement | null {
    const reason = whyNotEditable(view);
    if (reason === "image") return null;

    const group = document.createElement("div");
    group.className = `edit-buttons ${styles.btnGroup}`;

    if (route.isEditing() && reason === null) {
        editToolbar(group, route);
        return group;
    }

    if (reason === null) {
        group.innerHTML = `<button type="button" class="edit-view" title="Edit the layout" aria-label="Edit the layout">${pencilIcon}</button>`;
        group
            .querySelector("button")
            ?.addEventListener("click", () => route.edit(view.key));
        return group;
    }

    // `aria-disabled`, so the pencil keeps its focus and the hint's reason.
    if (reason === "automaticLayout") {
        group.innerHTML = `<button type="button" class="edit-view" aria-disabled="true" aria-label="Edit the layout">${pencilIcon}</button>`;
        hint(group, AUTOMATIC_LAYOUT_REASON);
        return group;
    }

    const base = model.findViewByKey(view.baseViewKey);
    const baseTitle = base ? model.getTitleForView(base) : view.baseViewKey;
    const why = `This is a filtered view of ${baseTitle}; edit the layout there.`;
    group.innerHTML = `
        <button type="button" class="edit-view" aria-disabled="true" aria-label="Edit the layout">${pencilIcon}</button>
        ${
            base
                ? `<a class="edit-base-view ${styles.editBase}" href="${escapeAttribute(route.href(base.key))}" title="${escapeAttribute(`Edit the layout of ${baseTitle}`)}">Edit base view</a>`
                : ""
        }
    `;
    hint(group, why);
    return group;
}
