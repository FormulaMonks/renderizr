/**
 * GitHub's emoji shortcodes (`:+1:`) through markdown-it-emoji's full list.
 * Image emoji (`:shipit:`) and text smileys (`:)`) stay text, as on GitHub.
 */

import { full as emojiPlugin } from "markdown-it-emoji";

/** @param {import("markdown-it").default} md */
export function emoji(md) {
    md.use(emojiPlugin, { shortcuts: {} });
}
