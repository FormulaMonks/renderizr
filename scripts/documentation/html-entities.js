/**
 * Text into HTML and back, shared so every piece of markup the build writes
 * escapes the same characters (ADR 31).
 */

const ESCAPES = Object.freeze({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
});

const NAMED = Object.freeze({
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
});

const MAX_CODE_POINT = 0x10ffff;

/**
 * Safe inside a double-quoted attribute too, the way markdown-it escapes.
 *
 * @param {unknown} value
 * @returns {string}
 */
export const escapeHtml = (value) =>
    String(value).replace(/[&<>"]/g, (character) => ESCAPES[character]);

/**
 * One pass reads each entity once, so `&amp;lt;` reads as `&lt;`, never `<`.
 *
 * @param {unknown} html
 * @returns {string}
 */
export const unescapeHtml = (html) =>
    String(html).replace(
        /&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi,
        (entity, decimal, hex, name) => {
            if (name) return NAMED[name.toLowerCase()] ?? entity;
            const code = Number.parseInt(decimal ?? hex, decimal ? 10 : 16);
            return code <= MAX_CODE_POINT ? String.fromCodePoint(code) : entity;
        },
    );
