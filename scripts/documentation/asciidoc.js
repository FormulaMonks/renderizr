/**
 * The asciidoctor.js every AsciiDoc section and decision renders through (ADR 31),
 * writing the markup the Markdown path writes. Features extend it like `md.use()`.
 */

import {
    AbstractNode,
    Extensions,
    load,
    SyntaxHighlighterBase,
} from "@asciidoctor/core";
import { AsciiDocConverter } from "./asciidoc-converter.js";
import { asciidocCollapsedSections } from "./collapsed-sections.js";
import { asciiDocColorSchemeImages } from "./color-scheme.js";
import { asciidocFootnotes } from "./footnotes.js";
import { embeddedViewsInAsciiDoc } from "./embeds.js";
import { highlight } from "./highlight.js";
import { escapeHtml } from "./html-entities.js";
import { asciidocMath } from "./math.js";
import { asciiDocKeys } from "./keys.js";
import { asciiDocMedia } from "./media.js";
import { mermaidBlocksInAsciiDoc } from "./mermaid-blocks.js";
import { sanitizeHtml } from "./sanitize.js";
import { asciiDocTaskLists } from "./task-lists.js";

/**
 * @param {{ format?: string, filename?: string }} [document]
 * @returns {boolean}
 */
export const isAsciiDoc = ({ format, filename = "" } = {}) =>
    format === "AsciiDoc" || /\.adoc$/i.test(filename);

class HighlightJs extends SyntaxHighlighterBase {
    handlesHighlighting() {
        return true;
    }

    highlight(_node, source, language) {
        return highlight(source, language) || escapeHtml(source);
    }
}

/**
 * asciidoctor.js restores inline passthroughs where no converter sees them, so
 * this patches its node class to sanitize them first, once, on first use.
 */
let passthroughsSanitized = false;
function sanitizePassthroughs() {
    if (passthroughsSanitized) return;
    passthroughsSanitized = true;

    const sanitized = new WeakSet();
    const restorePassthroughs = AbstractNode.prototype.restorePassthroughs;
    AbstractNode.prototype.restorePassthroughs = function (text) {
        if (this.document?.converter instanceof AsciiDocConverter) {
            for (const pass of this.passthroughs ?? []) {
                if (sanitized.has(pass)) continue;
                sanitized.add(pass);
                if (!pass.subs?.includes("specialcharacters")) {
                    pass.text = sanitizeHtml(pass.text);
                }
            }
        }
        return restorePassthroughs.call(this, text);
    };
}

/**
 * Ids follow GitHub's AsciiDoc ids so links written for GitHub land, and `xref:`
 * keeps its `.adoc` for the link resolver. The `@` lets a document override each.
 */
const ATTRIBUTES = Object.freeze({
    experimental: "@",
    idprefix: "@",
    showtitle: "@",
    idseparator: "-@",
    relfilesuffix: ".adoc@",
    "source-highlighter": "renderizr",
});

/**
 * @typedef {typeof AsciiDocConverter} ConverterClass
 * @typedef {(Base: ConverterClass) => ConverterClass} ConverterMixin
 *   Overrides `convert_<name>` methods, calling `super` for the rest.
 * @typedef {(this: import("@asciidoctor/core").Registry) => void} ExtensionGroup
 */

export function createAsciiDoc() {
    sanitizePassthroughs();
    /** @type {ConverterClass} */
    let Converter = AsciiDocConverter;
    /** @type {ExtensionGroup[]} */
    const groups = [];

    const asciidoc = {
        /**
         * @template {unknown[]} O
         * @param {(asciidoc: AsciiDoc, ...options: O) => void} plugin
         * @param {O} options
         */
        use(plugin, ...options) {
            plugin(asciidoc, ...options);
            return asciidoc;
        },
        /** @param {ConverterMixin} mixin */
        converter(mixin) {
            Converter = mixin(Converter);
            return asciidoc;
        },
        /** @param {ExtensionGroup} group */
        extensions(group) {
            groups.push(group);
            return asciidoc;
        },
        /**
         * @param {string} source
         * @param {import("./markdown.js").RenderEnv} [env]
         * @returns {Promise<string>}
         */
        async render(source, env = {}) {
            // A registry and converter per render, since renders run side by
            // side and each resolves against its own documentation scope.
            const document = await load(source, {
                safe: "secure",
                standalone: false,
                attributes: { ...ATTRIBUTES },
                converter: new Converter("html5", {}, env),
                syntax_highlighters: { renderizr: HighlightJs },
                ...(groups.length
                    ? {
                          extension_registry: Extensions.create(
                              "renderizr",
                              function () {
                                  for (const group of groups) group.call(this);
                              },
                          ),
                      }
                    : {}),
            });
            return document.convert();
        },
    };

    asciidoc.use(asciidocMath);
    // Media and color-scheme images rewrite the whole document, so they come
    // last, after the diagram cards and resolved images they read.
    return asciidoc
        .use(asciidocFootnotes)
        .use(asciidocCollapsedSections)
        .use(embeddedViewsInAsciiDoc)
        .use(mermaidBlocksInAsciiDoc)
        .use(asciiDocTaskLists)
        .use(asciiDocKeys)
        .use(asciiDocMedia)
        .use(asciiDocColorSchemeImages);
}

/** @typedef {ReturnType<typeof createAsciiDoc>} AsciiDoc */

/**
 * @param {AsciiDoc} asciidoc
 * @param {string} source
 * @param {import("./markdown.js").RenderEnv} [env]
 * @returns {Promise<string>}
 */
export const renderAsciiDoc = async (asciidoc, source, env = {}) => {
    const html = await asciidoc.render(source, env);
    const trimmed = html.trim();
    return trimmed ? `${trimmed}\n` : "";
};
