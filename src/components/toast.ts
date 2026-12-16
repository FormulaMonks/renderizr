/**
 * The toast (spec 264): the one region every system message goes to. Each
 * kind has one slot, so a new message replaces the last of its kind.
 */

import closeIcon from "bootstrap-icons/icons/x-lg.svg?raw";
import styles from "./toast.module.css";

export type ToastKind = "notice" | "error";

/** Takes the toast away, then runs. */
export type ToastAction = { label: string; run: () => void };

export type ErrorOptions = {
    detail?: string;
    /** The first is primary. An error with actions waits for one. */
    actions?: readonly ToastAction[];
};

/** Unless the pointer rests on the notice or focus is inside it. */
export const NOTICE_MS = 6000;

const shown = new Map<ToastKind, { toast: HTMLElement; remove: () => void }>();

function region(): HTMLElement {
    const found = document.querySelector<HTMLElement>("[data-toasts]");
    if (found) return found;
    const created = document.createElement("div");
    created.className = styles.region;
    created.setAttribute("data-toasts", "");
    created.setAttribute("role", "region");
    created.setAttribute("aria-label", "Messages");
    document.body.appendChild(created);
    return created;
}

/** The remover it returns leaves alone any toast that replaced this one. */
function show(
    kind: ToastKind,
    text: string,
    { detail, actions = [] }: ErrorOptions = {},
): () => void {
    dismissToast(kind);
    const toast = document.createElement("div");
    toast.className = styles.toast;
    toast.setAttribute("data-toast", kind);
    toast.setAttribute("role", kind === "error" ? "alert" : "status");
    toast.innerHTML = `<p></p>${
        actions.length
            ? ""
            : `<button type="button" class="${styles.close}" aria-label="Dismiss" title="Dismiss">${closeIcon}</button>`
    }`;
    toast.querySelector("p")!.textContent = text;

    let timer: number | undefined;
    const remove = () => {
        window.clearTimeout(timer);
        toast.remove();
        if (shown.get(kind)?.toast === toast) shown.delete(kind);
    };
    toast.querySelector("button")?.addEventListener("click", () => remove());

    if (detail) {
        const pre = document.createElement("pre");
        pre.textContent = detail;
        toast.appendChild(pre);
    }

    if (actions.length) {
        const row = document.createElement("div");
        row.className = styles.actions;
        for (const [index, action] of actions.entries()) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = index === 0 ? styles.primary : styles.secondary;
            button.setAttribute("data-toast-action", "");
            button.textContent = action.label;
            button.addEventListener("click", () => {
                remove();
                action.run();
            });
            row.appendChild(button);
        }
        toast.appendChild(row);
    }

    if (kind === "notice")
        holdWhileInUse(toast, (wait) => {
            window.clearTimeout(timer);
            timer = wait === null ? undefined : window.setTimeout(remove, wait);
        });

    region().appendChild(toast);
    shown.set(kind, { toast, remove });
    return remove;
}

/**
 * `schedule(null)` means not while held. Once released, the notice gets the
 * rest of its time; its bar pauses with it through `data-paused`.
 */
function holdWhileInUse(
    toast: HTMLElement,
    schedule: (wait: number | null) => void,
) {
    const bar = document.createElement("div");
    bar.className = styles.timer;
    bar.setAttribute("data-toast-timer", "");
    bar.innerHTML = "<i></i>";
    bar.style.setProperty("--toast-lasts", `${NOTICE_MS}ms`);
    toast.appendChild(bar);

    let hovered = false;
    let focused = false;
    let left = NOTICE_MS;
    let since = Date.now();
    const follow = () => {
        const held = hovered || focused;
        if (held === toast.hasAttribute("data-paused")) return;
        if (held) {
            left = Math.max(0, left - (Date.now() - since));
            toast.setAttribute("data-paused", "");
            schedule(null);
        } else {
            since = Date.now();
            toast.removeAttribute("data-paused");
            schedule(left);
        }
    };
    schedule(NOTICE_MS);

    toast.addEventListener("pointerenter", () => {
        hovered = true;
        follow();
    });
    toast.addEventListener("pointerleave", () => {
        hovered = false;
        follow();
    });
    toast.addEventListener("focusin", () => {
        focused = true;
        follow();
    });
    toast.addEventListener("focusout", (event) => {
        // Focus moving between the notice's own buttons still holds it.
        const next = (event as FocusEvent).relatedTarget;
        if (next instanceof Node && toast.contains(next)) return;
        focused = false;
        follow();
    });
}

export function showNotice(text: string): () => void {
    return show("notice", text);
}

/** Stays until the caller takes it away, an action runs or it is closed. */
export function showError(text: string, options?: ErrorOptions): () => void {
    return show("error", text, options);
}

export function dismissToast(kind: ToastKind) {
    shown.get(kind)?.remove();
}

/** For a page with nothing to draw yet; stays until the page reloads. */
export function showErrorInPlace(
    target: HTMLElement,
    text: string,
    detail: string,
) {
    target.innerHTML = `
        <div class="${styles.toast} ${styles.inPlace}" data-error-in-place role="alert">
            <p></p>
            <pre></pre>
        </div>
    `;
    target.querySelector("p")!.textContent = text;
    target.querySelector("pre")!.textContent = detail;
}
