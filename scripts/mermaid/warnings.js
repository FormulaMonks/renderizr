/**
 * The build's Mermaid notices (spec: Styling, When a diagram can't be drawn):
 * a diagram's error, as the page shows it, and its one ignored-styling warning.
 */

/** The page's `ViewError` says the same. */
export const diagramError = (key, reason) =>
    `Mermaid diagram "${key}": ${reason}.`;

export const ignoredWarning = (key, entries) =>
    `Image view "${key}": Renderizr supports only a subset of Mermaid styling; ignored: ${entries.join(", ")}`;

/** Each entry once, in source order. */
export class Ignored {
    #entries = new Set();

    add(entry) {
        this.#entries.add(entry);
    }

    warning(key) {
        return this.#entries.size
            ? ignoredWarning(key, [...this.#entries])
            : undefined;
    }
}

/** A construct whose loss would change the meaning fails the whole diagram. */
export class NotDrawnYet extends Error {
    constructor(construct) {
        super(`${construct} isn't something Renderizr draws yet`);
        this.name = "NotDrawnYet";
    }
}
