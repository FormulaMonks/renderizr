/**
 * Lists joined as prose for warnings and notices. Plain JavaScript, so the
 * page and the build scripts share this one copy; `prose.d.ts` types it.
 */

/**
 * `items` joined as prose: `A`, `A and B`, `A, B and C`.
 *
 * @param {readonly string[]} items
 * @returns {string}
 */
export const prose = (items) =>
    items.length < 2
        ? items.join("")
        : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
