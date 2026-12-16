/**
 * The one slug rule (ADR 30). Plain JavaScript, so the page and the set
 * loader (`scripts/workspace-set.js`) share one copy.
 */

/**
 * The letters of every script stay: `Straße` gives `straße`.
 *
 * @param {unknown} name
 * @returns {string}
 */
export const slugOf = (name) =>
    String(name)
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, "-")
        .replace(/^-+|-+$/g, "");

/**
 * A suffix never lands on a slug an earlier sibling holds.
 *
 * @param {readonly unknown[]} names
 * @returns {string[]}
 */
export function siblingSlugs(names) {
    const taken = new Set();
    return names.map((name) => {
        const slug = slugOf(name);
        let unique = slug;
        for (let n = 2; taken.has(unique); n++) unique = `${slug}-${n}`;
        taken.add(unique);
        return unique;
    });
}
