/**
 * Each view's edited layout, its undo history and its saves (spec 7.4, 9.1,
 * 16, ADR 18). Only edit mode creates one; builds compile it out (ADR 15).
 */

import {
    type EditedLayout,
    isEmptyLayout,
    type LayoutChange,
    mergeLayouts,
} from "../model/edited-layout";

export const SAVE_ENDPOINT = "/__renderizr/save";

export const TOKEN_HEADER = "X-Renderizr-Token";

export const AUTOSAVE_MS = 5000;

/** How long a save after a stale one waits for the workspace it named. */
export const ARRIVAL_MS = 2000;

export type SaveState = "saved" | "unsaved" | "saving" | "failed";

export type SaveStatus = {
    state: SaveState;
    reason?: string;
    /** In ms since the epoch. */
    savedAt?: number;
    waiting: boolean;
};

export type SessionHost = {
    fetch: typeof fetch;
    setTimeout(callback: () => void, ms: number): unknown;
    clearTimeout(timer: unknown): void;
    now(): number;
};

const browserHost = (): SessionHost => ({
    fetch: (...args) => window.fetch(...args),
    now: () => Date.now(),
    setTimeout: (callback, ms) => window.setTimeout(callback, ms),
    clearTimeout: (timer) => window.clearTimeout(timer as number),
});

type Layouts = Map<string, EditedLayout>;

type History = { done: LayoutChange[]; undone: LayoutChange[] };

export type Arrival = {
    version: string;
    savedAt?: number;
    hold(key: string, layout: EditedLayout): EditedLayout;
    touched(key: string): boolean;
};

export class EditSession {
    /** Lets the page know its own save when it comes back (spec 6.2). */
    readonly source = Math.random().toString(36).slice(2);
    readonly #host: SessionHost;
    readonly #token: string | null;
    #version: string | null;
    readonly #layouts: Layouts = new Map();
    /** Changed since the last save that succeeded. */
    #pending: Layouts = new Map();
    #inFlight: Layouts | null = null;
    #inFlightVersion: string | null = null;
    /** The version a stale save's refusal named, until it arrives. */
    #awaited: { version: string; arrived: () => void } | null = null;
    #failure: string | null = null;
    #savedAt: number | null;
    #timer: unknown = null;
    /** A save stamps it (spec 7.1). */
    #view: string | null = null;
    #queue: Promise<boolean> = Promise.resolve(true);
    readonly #listeners = new Set<(status: SaveStatus) => void>();
    readonly #history = new Map<string, History>();
    /** History lengths on entering editing; a missing view held none. */
    readonly #entered = new Map<string, number>();
    /** Edits that couldn't be saved wait for Keep or Discard. */
    #held = false;
    /** From a workspace that arrived mid-save; a failed save's edits use it. */
    #arrivedHold: Arrival["hold"] | null = null;

    constructor({
        version,
        token,
        savedAt = null,
        host = browserHost(),
    }: {
        version: string | null;
        token: string | null;
        savedAt?: number | null;
        host?: SessionHost;
    }) {
        this.#version = version;
        this.#savedAt = savedAt;
        this.#token = token;
        this.#host = host;
    }

    layouts(): Record<string, EditedLayout> {
        return Object.fromEntries(this.#layouts);
    }

    layoutOf(key: string): EditedLayout | undefined {
        return this.#layouts.get(key);
    }

    setView(key: string) {
        this.#view = key;
    }

    record(change: LayoutChange): EditedLayout {
        const history = this.#historyOf(change.view);
        history.done.push(change);
        history.undone = [];
        return this.#apply(change.view, change.after);
    }

    /** Lays `before` back as a change of its own, which waits for a save. */
    undo(key: string): EditedLayout | null {
        const history = this.#history.get(key);
        const change = history?.done.pop();
        if (!history || !change) return null;
        history.undone.push(change);
        return this.#apply(key, change.before);
    }

    redo(key: string): EditedLayout | null {
        const history = this.#history.get(key);
        const change = history?.undone.pop();
        if (!history || !change) return null;
        history.done.push(change);
        return this.#apply(key, change.after);
    }

    history(key: string): { undo: boolean; redo: boolean } {
        const history = this.#history.get(key);
        return {
            undo: (history?.done.length ?? 0) > 0,
            redo: (history?.undone.length ?? 0) > 0,
        };
    }

    /** Keeps the edited layout (spec 6.2, 16). */
    clearHistory(key: string) {
        this.#entered.delete(key);
        if (!this.#history.delete(key)) return;
        this.#notify();
    }

    enter() {
        this.#entered.clear();
        for (const [key, { done }] of this.#history)
            this.#entered.set(key, done.length);
    }

    changedSinceEntering(): boolean {
        if (this.unsaved()) return true;
        for (const [key, { done }] of this.#history)
            if (done.length > (this.#entered.get(key) ?? 0)) return true;
        return false;
    }

    /** A view whose history a change on disk cleared goes back to it. */
    revert(): string[] {
        const reverted: string[] = [];
        for (const [key, history] of this.#history) {
            const entered = this.#entered.get(key) ?? 0;
            if (history.done.length <= entered) continue;
            while (history.done.length > entered) this.undo(key);
            reverted.push(key);
        }
        return reverted;
    }

    #historyOf(key: string): History {
        let history = this.#history.get(key);
        if (!history) {
            history = { done: [], undone: [] };
            this.#history.set(key, history);
        }
        return history;
    }

    #apply(key: string, fields: EditedLayout): EditedLayout {
        const layout = mergeLayouts(this.#layouts.get(key), fields);
        this.#layouts.set(key, layout);
        this.#pending.set(key, mergeLayouts(this.#pending.get(key), fields));
        this.#schedule();
        this.#notify();
        return layout;
    }

    /**
     * Edits still waiting lie over the new workspace and are held, which stops
     * the autosave until Keep or Discard (spec 6.2, 6.3).
     */
    takeWorkspace({ version, savedAt, hold, touched }: Arrival): string[] {
        this.#version = version;
        if (this.#awaited?.version === version) this.#awaited.arrived();
        if (savedAt !== undefined) this.#savedAt = savedAt;
        if (this.#inFlight) this.#arrivedHold = hold;
        for (const key of [...this.#history.keys()])
            if (touched(key)) this.#history.delete(key);
        this.#layouts.clear();
        const pending: Layouts = new Map();
        for (const [key, layout] of this.#pending) {
            const kept = hold(key, layout);
            if (isEmptyLayout(kept)) continue;
            pending.set(key, kept);
            this.#layouts.set(key, kept);
        }
        this.#pending = pending;
        this.#hold(pending.size > 0);
        return [...pending.keys()];
    }

    held(): string[] {
        return this.#held ? [...this.#pending.keys()] : [];
    }

    discard(): string[] {
        const keys = this.held();
        for (const key of keys) {
            this.#layouts.delete(key);
            this.#pending.delete(key);
            this.#history.delete(key);
            this.#entered.delete(key);
        }
        this.#failure = null;
        this.#hold(false);
        return keys;
    }

    #hold(held: boolean) {
        this.#held = held;
        this.#cancel();
        this.#notify();
    }

    waiting(): boolean {
        return this.#pending.size > 0;
    }

    /** Counts a save on its way too (spec 7.4, 7.5). */
    unsaved(): boolean {
        return this.waiting() || this.#inFlight !== null;
    }

    status(): SaveStatus {
        const waiting = this.waiting();

        if (this.#inFlight) return { state: "saving", waiting };
        if (this.#failure !== null)
            return { state: "failed", reason: this.#failure, waiting };
        const status: SaveStatus = {
            state: waiting ? "unsaved" : "saved",
            waiting,
        };
        if (this.#savedAt !== null) status.savedAt = this.#savedAt;
        return status;
    }

    onStatus(listener: (status: SaveStatus) => void): () => void {
        this.#listeners.add(listener);
        return () => {
            this.#listeners.delete(listener);
        };
    }

    save(): Promise<boolean> {
        this.#cancel();
        // Saving held edits keeps them (spec 6.2).
        this.#held = false;
        this.#queue = this.#queue.then(() => {
            const send = () => {
                this.#held = false;
                return this.#send();
            };
            return this.#awaited ? this.#arrival().then(send) : send();
        });
        return this.#queue;
    }

    /**
     * A save before that workspace arrives would write what the author never
     * moved back over the other page's (spec 6.2).
     */
    #arrival(): Promise<void> {
        const awaited = this.#awaited;
        if (!awaited) return Promise.resolve();
        return new Promise((done) => {
            const timer = this.#host.setTimeout(
                () => awaited.arrived(),
                ARRIVAL_MS,
            );
            awaited.arrived = () => {
                this.#host.clearTimeout(timer);
                if (this.#awaited === awaited) this.#awaited = null;
                done();
            };
        });
    }

    /** A `keepalive` request outlives the page, unheard (spec 7.4). */
    saveOnLeave() {
        if (!this.unsaved()) return;
        this.#cancel();
        // The browser may cancel a save on its way, so this one carries it too;
        // should that one land first, the server refuses this one as stale.
        const views = new Map(this.#inFlight ?? []);
        for (const [key, layout] of this.#pending)
            views.set(key, mergeLayouts(views.get(key), layout));
        const version = this.#inFlight ? this.#inFlightVersion : this.#version;
        void this.#post(views, { keepalive: true, version }).catch(() => {});
    }

    dispose() {
        this.#cancel();
        this.#listeners.clear();
    }

    #schedule() {
        this.#cancel();
        // Held edits wait for the author (spec 6.2).
        if (this.#held) return;
        this.#timer = this.#host.setTimeout(() => {
            this.#timer = null;
            void this.save();
        }, AUTOSAVE_MS);
    }

    #cancel() {
        if (this.#timer === null) return;
        this.#host.clearTimeout(this.#timer);
        this.#timer = null;
    }

    #notify() {
        const status = this.status();
        for (const listener of this.#listeners) listener(status);
    }

    #post(views: Layouts, { keepalive = false, version = this.#version } = {}) {
        const headers: Record<string, string> = {
            "Content-Type": "application/json",
        };
        if (this.#token) headers[TOKEN_HEADER] = this.#token;
        return this.#host.fetch(SAVE_ENDPOINT, {
            method: "POST",
            headers,
            keepalive,
            body: JSON.stringify({
                version,
                view: this.#view,
                views: Object.fromEntries(views),
                source: this.source,
            }),
        });
    }

    async #send(): Promise<boolean> {
        if (this.#pending.size === 0) return this.#failure === null;
        const views = this.#pending;
        this.#inFlight = views;
        this.#inFlightVersion = this.#version;
        this.#pending = new Map();
        this.#notify();

        let failure: string | null = null;
        let stale = false;
        try {
            const response = await this.#post(views);
            const answer = await response.json().catch(() => ({}));
            if (response.ok && typeof answer.version === "string") {
                this.#version = answer.version;
                this.#savedAt = this.#host.now();
            } else {
                stale = response.status === 409;
                // Keep saves against the version the server names, once that
                // workspace arrives or `ARRIVAL_MS` passes (spec 6.2).
                if (
                    stale &&
                    typeof answer.version === "string" &&
                    answer.version !== this.#version
                ) {
                    this.#version = answer.version;
                    this.#awaited = {
                        version: answer.version,
                        arrived: () => {
                            this.#awaited = null;
                        },
                    };
                }
                failure =
                    typeof answer.error === "string"
                        ? answer.error
                        : `the server answered ${response.status}`;
            }
        } catch (error) {
            failure = `edit mode's server can't be reached (${error instanceof Error ? error.message : String(error)})`;
        }

        const arrived = this.#arrivedHold;
        this.#arrivedHold = null;
        if (failure !== null) {
            // What failed waits again, under anything changed since.
            for (const [key, sent] of views) {
                const layout = arrived ? arrived(key, sent) : sent;
                if (isEmptyLayout(layout)) continue;
                const later = this.#pending.get(key);
                this.#pending.set(
                    key,
                    later ? mergeLayouts(layout, later) : layout,
                );
                // A workspace taken meanwhile dropped them from the view.
                this.#layouts.set(
                    key,
                    mergeLayouts(layout, this.#layouts.get(key) ?? {}),
                );
            }
        }
        for (const [key, layout] of this.#pending)
            if (isEmptyLayout(layout)) this.#pending.delete(key);
        this.#failure = failure;
        this.#inFlight = null;
        // A stale save's edits wait for Keep or Discard (spec 6.2), as do
        // a failed save's once a workspace arrived meanwhile.
        if ((stale || (arrived && failure !== null)) && this.#pending.size > 0)
            this.#held = true;
        this.#notify();
        return failure === null && this.#pending.size === 0;
    }
}
