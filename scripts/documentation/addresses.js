/**
 * What the link, image and embed resolvers share about the addresses an author
 * writes in documentation (ADR 31).
 */

export const HAS_SCHEME = /^[a-z][a-z\d+.-]*:/i;

/**
 * A broken escape (`100%.png`) leaves the address as written rather than
 * failing the build.
 *
 * @param {string} value
 * @returns {string}
 */
export function decodeAddress(value) {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}
