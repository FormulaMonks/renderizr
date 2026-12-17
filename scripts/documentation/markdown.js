/**
 * The markdown-it every Markdown section and decision renders through (ADR 31),
 * so Markdown reads the way GitHub renders it. Features extend it with `md.use()`.
 */

import markdownIt from "markdown-it";
import anchor from "markdown-it-anchor";
import shiftHeadings from "markdown-it-shift-headings";
import alerts from "./alerts.js";
import { CLASSES } from "../../src/model/documentation-classes.js";
import { collapsedSections } from "./collapsed-sections.js";
import { colorSchemeImages } from "./color-scheme.js";
import { emoji } from "./emoji.js";
import { markdownFootnotes } from "./footnotes.js";
import { embeddedViews } from "./embeds.js";
import { mermaidBlocks } from "./mermaid-blocks.js";
import { highlight } from "./highlight.js";
import { githubSlug } from "./links.js";
import { markdownMath } from "./math.js";
import { linkify } from "./linkify.js";
import { htmlMedia } from "./media.js";
import { sanitizeRawHtml } from "./sanitize.js";
import { singleTildeStrikethrough } from "./strikethrough.js";
import { taskLists } from "./task-lists.js";

/**
 * Plugin rules read the same `env`, so one markdown-it serves every render.
 *
 * @typedef {object} RenderEnv
 * @property {import("./links.js").LinkResolver | null} [resolveLink]
 * @property {import("./images.js").ImageResolver | null} [resolveImage]
 * @property {import("./embeds.js").EmbedResolver | null} [resolveEmbed]
 * @property {import("./mermaid-blocks.js").MermaidBlockHooks | null} [mermaid]
 * @property {import("./math.js").MathWarnings | null} [warnMath] Where a
 *   formula that fails to parse is reported.
 */

/**
 * The explicit tag list and backreference keep structural markup that looks
 * empty (table cells, alert wrappers, inline SVG icons).
 */
const EMPTY_ELEMENT_PATTERN =
    /<(p|h[1-6]|em|strong|b|i|s|small|span|a|ul|ol|li|blockquote)(?:\s[^>]*)?>[\s​-‍﻿]*<\/\1\s*>/gi;

/**
 * Runs before `replacements` and `smartquotes`, since GitHub slugs the text as
 * written, and numbers duplicates itself, since the anchor plugin refuses them.
 */
function headingIds(state) {
    const seen = new Set();

    state.tokens.forEach((token, index) => {
        if (token.type !== "heading_open") return;

        const text = (state.tokens[index + 1]?.children ?? [])
            .filter((child) =>
                ["text", "text_special", "code_inline", "math_inline"].includes(
                    child.type,
                ),
            )
            .map((child) => child.content)
            .join("");

        const slug = githubSlug(text);
        let id = slug;
        for (let n = 1; seen.has(id); n++) id = `${slug}-${n}`;
        seen.add(id);

        token.attrSet("id", id);
    });
}

function resolveImages(state) {
    const resolve = state.env?.resolveImage;
    if (!resolve) return;

    for (const block of state.tokens) {
        for (const token of block.children ?? []) {
            if (token.type !== "image") continue;
            const src = resolve(String(token.attrGet("src") ?? ""));
            if (src !== undefined) token.attrSet("src", src);
        }
    }
}

/** A link to a document the workspace lacks stays readable but stops being a link. */
function resolveLinks(state) {
    const resolve = state.env?.resolveLink;
    if (!resolve) return;

    for (const block of state.tokens) {
        const children = block.children ?? [];

        children.forEach((token, index) => {
            if (token.type !== "link_open") return;

            const href = String(token.attrGet("href") ?? "");
            const resolved = resolve(href);

            if (typeof resolved === "string") {
                token.attrSet("href", resolved);
                return;
            }

            if (resolved !== null) return;

            const close = children.findIndex(
                (other, at) => at > index && other.type === "link_close",
            );

            token.tag = "span";
            token.attrs = [
                ["class", CLASSES.unresolvedLink],
                ["title", `Not part of this workspace: ${href}`],
            ];
            if (close >= 0) children[close].tag = "span";
        });
    }
}

/**
 * Headings shift one level so the page title stays the `h1`.
 *
 * @returns {import("markdown-it").default}
 */
export function createMarkdown() {
    const md = markdownIt({
        html: true,
        typographer: true,
        highlight,
    })
        .use(sanitizeRawHtml)
        .use(shiftHeadings)
        .use((md) =>
            md.core.ruler.before("replacements", "heading_ids", headingIds),
        )
        .use(anchor)
        /*
         * Setext headings are off: a `---` separator that lost its blank line
         * would turn the paragraph above into a heading that takes over a page.
         */
        .disable("lheading")
        .use(alerts, {
            alert: CLASSES.alert,
            title: CLASSES.alertTitle,
            note: CLASSES.alertNote,
            tip: CLASSES.alertTip,
            important: CLASSES.alertImportant,
            warning: CLASSES.alertWarning,
            caution: CLASSES.alertCaution,
        })
        .use(markdownMath)
        .use(markdownFootnotes)
        .use(linkify)
        .use(emoji)
        .use(singleTildeStrikethrough)
        .use(taskLists)
        .use(htmlMedia)
        .use(colorSchemeImages);

    // Every table gets its own scroll container, so a wide table scrolls
    // inside the prose measure instead of the whole page.
    md.renderer.rules.table_open = (tokens, idx, options, _env, self) =>
        `<div class="${CLASSES.tableWrap}">${self.renderToken(tokens, idx, options)}`;
    md.renderer.rules.table_close = () => "</table></div>";

    md.use(collapsedSections);
    // Embeds read image tokens after linkify, so a bare published PNG stays a
    // link. They run before `doc_images`; media and color schemes run last.
    md.use(embeddedViews);
    md.use(mermaidBlocks);
    md.core.ruler.push("doc_links", resolveLinks);
    md.core.ruler.push("doc_images", resolveImages);

    return md;
}

/**
 * @param {import("markdown-it").default} md
 * @param {string} source
 * @param {RenderEnv} [env]
 * @returns {string}
 */
export const renderMarkdown = (md, source, env = {}) =>
    md.render(source, { ...env }).replace(EMPTY_ELEMENT_PATTERN, "");
