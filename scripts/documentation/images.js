/**
 * Resolves the relative image paths in documentation to the copy the workspace
 * embeds (ADR 31).
 */

import { decodeAddress, HAS_SCHEME } from "./addresses.js";

/**
 * The embedded source for an image path, or `undefined` to leave it.
 *
 * @typedef {(src: string) => string | undefined} ImageResolver
 */

/**
 * A single-file build makes no requests, so an image shows only as the copy
 * Structurizr embeds. `fallback` holds the workspace's images.
 *
 * @param {{ name: string, type: string, content: string }[] | undefined} images
 * @param {{ name: string, type: string, content: string }[]} [fallback]
 * @returns {ImageResolver}
 */
export function createImageResolver(images, fallback = []) {
    const sources = new Map(
        [...fallback, ...(images ?? [])].map(({ name, type, content }) => [
            name,
            content.startsWith("data:")
                ? content
                : `data:${type};base64,${content}`,
        ]),
    );

    return (src) => {
        if (!src || src.startsWith("/") || HAS_SCHEME.test(src)) return;
        // A fragment (`#gh-dark-mode-only`) stays on the embedded copy.
        const hash = src.indexOf("#");
        const path = hash < 0 ? src : src.slice(0, hash);
        const source = sources.get(decodeAddress(path).replace(/^(\.\/)+/, ""));
        if (source === undefined) return;
        return hash < 0 ? source : `${source}${src.slice(hash)}`;
    };
}
