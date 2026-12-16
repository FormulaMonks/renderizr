/**
 * The `onViewShown` subscribers of one engine. A late subscriber hears the view
 * already painted, never one asked for but not yet painted.
 */
export class ShownListeners<T> {
    readonly #callbacks = new Set<(value: T) => void>();
    #painted: { value: T } | null = null;

    add(callback: (value: T) => void): () => void {
        this.#callbacks.add(callback);
        if (this.#painted) callback(this.#painted.value);
        return () => {
            this.#callbacks.delete(callback);
        };
    }

    paint(value: T) {
        this.#painted = { value };
        for (const callback of this.#callbacks) callback(value);
    }

    clear() {
        this.#callbacks.clear();
    }
}
