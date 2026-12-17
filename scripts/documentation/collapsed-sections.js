/**
 * Collapsed sections: GitHub's `<details>` in Markdown and AsciiDoc's
 * `[%collapsible]` block take the same classes, so the page styles them alike.
 */

import { CLASSES } from "../../src/model/documentation-classes.js";

const OPENING_TAG = /<(details|summary)\b([^>]*)>/gi;

const HEADING_TAG = /<(\/?)h([1-6])\b/gi;

const CLASS_ATTRIBUTE = /(\sclass=")([^"]*)"/i;

const withClass = (attributes, name) =>
    CLASS_ATTRIBUTE.test(attributes)
        ? attributes.replace(
              CLASS_ATTRIBUTE,
              (_, before, rest) => `${before}${name} ${rest}"`,
          )
        : ` class="${name}"${attributes}`;

/**
 * Shifts each heading one level deeper, the way markdown-it shifts `#`: GitHub
 * draws `<h3>` and `###` alike, so a heading summary keeps its Markdown size.
 *
 * @param {string} html
 * @returns {string}
 */
export const markCollapsedSections = (html) =>
    html
        .replace(
            OPENING_TAG,
            (_, tag, attributes) =>
                `<${tag}${withClass(
                    attributes,
                    tag.toLowerCase() === "details"
                        ? CLASSES.collapsed
                        : CLASSES.collapsedSummary,
                )}>`,
        )
        .replace(
            HEADING_TAG,
            (_, slash, level) => `<${slash}h${Math.min(Number(level) + 1, 6)}`,
        );

/**
 * Runs after parsing, so it marks only HTML the sanitizer already judged.
 *
 * @param {import("markdown-it").default} md
 */
export function collapsedSections(md) {
    md.core.ruler.push("collapsed_sections", (state) => {
        for (const token of state.tokens) {
            if (token.type === "html_block") {
                token.content = markCollapsedSections(token.content);
            }
            for (const child of token.children ?? []) {
                if (child.type === "html_inline") {
                    child.content = markCollapsedSections(child.content);
                }
            }
        }
    });
}

/**
 * @param {import("./asciidoc.js").AsciiDoc} asciidoc
 */
export function asciidocCollapsedSections(asciidoc) {
    asciidoc.converter(
        (Base) =>
            class extends Base {
                async convert_example(node) {
                    if (!node.hasOption("collapsible")) {
                        return super.convert_example(node);
                    }
                    const id = node.id != null ? ` id="${node.id}"` : "";
                    const classes = [CLASSES.collapsed, node.role]
                        .filter(Boolean)
                        .join(" ");
                    const open = node.hasOption("open") ? " open" : "";
                    const summary = node.hasTitle() ? node.title : "Details";
                    return [
                        `<details${id} class="${classes}"${open}>`,
                        `<summary class="${CLASSES.collapsedSummary}">${summary}</summary>`,
                        '<div class="content">',
                        await node.content(),
                        "</div>",
                        "</details>",
                    ].join("\n");
                }
            },
    );
}
