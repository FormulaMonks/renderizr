/**
 * Mermaid blocks (spec #342, ADR 31) become Mermaid diagrams on the diagrams
 * page, and the section shows a diagram card in their place.
 */

import { randomUUID } from "node:crypto";
import {
    scopedId,
    searchOf,
    sectionId,
} from "../../src/model/documentation-scopes.js";
import { slugOf } from "../../src/model/slug.js";
import { decodeMermaid } from "../mermaid/decode.js";
import { mermaidKeyword, parseErrorReason } from "../mermaid/index.js";
import { read } from "../mermaid/parser.js";
import { CLASSES } from "../../src/model/documentation-classes.js";
import { diagramCard, viewAddress } from "./diagram-card.js";
import { standInForImages } from "./embeds.js";
import { escapeHtml, unescapeHtml } from "./html-entities.js";

const DRAWN = Object.freeze({
    flowchart: "Flowchart",
    er: "Entity relationship diagram",
    sequence: "Sequence diagram",
});

/** For a source that fails to parse. */
const KIND_OF_KEYWORD = Object.freeze({
    flowchart: "flowchart",
    graph: "flowchart",
    erDiagram: "er",
    sequenceDiagram: "sequence",
});

const DRAWN_TYPES =
    "flowcharts, entity relationship diagrams and sequence diagrams";

const DEFAULT_MERMAID_URL = "https://mermaid.ink";

const PREVIEW_LINES = 4;

/** @typedef {{ text: string, id: string | null } | null} Heading */

/**
 * Each hook returns the marker for the block's place, or `undefined` for an
 * image that is no Mermaid block.
 *
 * @typedef {object} MermaidBlockHooks
 * @property {(source: string, heading: Heading) => string} block
 * @property {(src: string, heading: Heading) => string | undefined} image
 */

/**
 * @typedef {object} PlacedDocument
 * @property {{ id?: string, filename?: string, content?: string }} document
 * @property {"section" | "decision"} kind
 * @property {{ path: string, elementId: string | null }} scope
 * @property {string} title
 */

/**
 * Documents render side by side, so each block leaves a marker that `place()`
 * reads in document order, keeping keys stable.
 *
 * @param {any} workspace
 * @param {{ pages: { docs: string, decisions: string }, warn: (message: string) => void }} options
 */
export function createMermaidBlocks(workspace, { pages, warn }) {
    const nonce = randomUUID();
    const MARKER = new RegExp(`<!--rz-mermaid:${nonce}:(\\d+)-->\\n?`, "g");
    const configured =
        workspace.views?.configuration?.properties?.["mermaid.url"];
    const mermaidUrl = String(configured || DEFAULT_MERMAID_URL)
        .trim()
        .replace(/\/+$/, "");

    /** @type {{ source: string, heading: Heading }[]} */
    const recorded = [];
    const marker = (source, heading) => {
        recorded.push({ source: source.replace(/\r\n?/g, "\n"), heading });
        return `<!--rz-mermaid:${nonce}:${recorded.length - 1}-->`;
    };

    /** @type {MermaidBlockHooks} */
    const hooks = {
        block: (source, heading) => marker(source, heading),
        image(src, heading) {
            const png = `${mermaidUrl}/png/`;
            const read = src.startsWith(png)
                ? `${mermaidUrl}/img/${src.slice(png.length)}`
                : src;
            const source = decodeMermaid(read, mermaidUrl);
            return typeof source === "string"
                ? marker(source, heading)
                : undefined;
        },
    };

    /**
     * @param {PlacedDocument[]} documents
     */
    const place = (documents) => {
        if (!recorded.length) return;
        workspace.views ??= {};
        const views = workspace.views;
        const all = Object.values(views)
            .filter(Array.isArray)
            .flat()
            .filter((view) => view && typeof view === "object");
        const taken = new Set(all.map((view) => view.key));
        let order = Math.max(
            0,
            ...all.map((view) => Number(view.order)).filter(Number.isFinite),
        );

        for (const placed of documents) {
            const content = placed.document.content;
            if (typeof content !== "string" || !content.includes(nonce))
                continue;
            /** @type {Map<string, number>} */
            const repeats = new Map();
            placed.document.content = content.replace(MARKER, (_, at) => {
                const { source, heading } = recorded[Number(at)];
                const origin = originOf(placed, heading, pages);

                const keyword = mermaidKeyword(source);
                let parsed;
                try {
                    parsed = read(source);
                } catch (error) {
                    const reason = parseErrorReason(error, source);
                    warn(`Mermaid block under "${origin.title}": ${reason}.`);
                    const kind = KIND_OF_KEYWORD[keyword];
                    const type = kind ? DRAWN[kind].toLowerCase() : "diagram";
                    return sourceNote(
                        `Renderizr can't draw this Mermaid ${escapeHtml(type)}: ${escapeHtml(reason)}.`,
                        source,
                    );
                }
                const type = DRAWN[parsed.kind];
                if (!type) {
                    const named = keyword
                        ? `Mermaid <code>${escapeHtml(keyword)}</code> diagrams`
                        : "this type of Mermaid diagram";
                    return sourceNote(
                        `Renderizr doesn't draw ${named}. It draws ${DRAWN_TYPES}.`,
                        source,
                    );
                }

                let title =
                    parsed.title?.trim() ||
                    heading?.text ||
                    placed.title ||
                    "Mermaid diagram";
                const repeat = (repeats.get(title) ?? 0) + 1;
                repeats.set(title, repeat);
                if (repeat > 1) title = `${title} (${repeat})`;

                const base = `${scopedId(placed.scope.path, documentSlug(placed))}/${slugOf(title) || "diagram"}`;
                let key = base;
                for (let n = 2; taken.has(key); n++) key = `${base}-${n}`;
                taken.add(key);

                views.imageViews ??= [];
                views.imageViews.push({
                    key,
                    title,
                    ...(placed.scope.elementId
                        ? { elementId: placed.scope.elementId }
                        : {}),
                    content: `${mermaidUrl}/svg/${Buffer.from(source).toString("base64url")}`,
                    properties: { "mermaid.url": mermaidUrl },
                    order: ++order,
                    origin,
                });
                return diagramCard({ type, title, address: viewAddress(key) });
            });
        }
    };

    return { hooks, place };
}

const documentSlug = ({ document, kind }) =>
    kind === "decision"
        ? `decision-${document.id ?? ""}`
        : sectionId(/** @type {any} */ (document)).replace(
              /\.(md|markdown|adoc|asciidoc)$/i,
              "",
          );

/**
 * @param {PlacedDocument} placed
 * @param {Heading} heading
 * @param {{ docs: string, decisions: string }} pages
 * @returns {{ title: string, address: string }}
 */
function originOf({ document, kind, scope, title }, heading, pages) {
    const under = heading?.text && heading.text !== title ? heading.text : "";
    const search =
        kind === "decision"
            ? {
                  page: pages.decisions,
                  adr: scopedId(scope.path, String(document.id ?? "")),
              }
            : {
                  page: pages.docs,
                  section: scopedId(
                      scope.path,
                      sectionId(/** @type {any} */ (document)),
                  ),
                  ...(heading?.id ? { subsection: heading.id } : {}),
              };
    return {
        title: under ? `${title} › ${under}` : title,
        address: `#/?${searchOf(search)}`,
    };
}

/**
 * A long source shows its first lines fading out, which a click opens.
 *
 * @param {string} message
 * @param {string} source
 * @returns {string}
 */
function sourceNote(message, source) {
    const lines = source.replace(/\s+$/, "").split("\n");
    const code = `<code>${escapeHtml(lines.join("\n"))}</code>`;
    const shown =
        lines.length > PREVIEW_LINES
            ? `<details class="${CLASSES.diagramNoteSource}"><summary title="Show the whole source">${code}</summary></details>`
            : `<pre>${code}</pre>`;
    return `<div class="${CLASSES.diagramNote}" role="note"><p>${message}</p>${shown}</div>\n`;
}

const inlineText = (inline) =>
    (inline?.children ?? [])
        .filter((child) =>
            ["text", "text_special", "code_inline"].includes(child.type),
        )
        .map((child) => child.content)
        .join("")
        .trim();

/** @param {import("markdown-it").default} md */
export function mermaidBlocks(md) {
    md.core.ruler.push("doc_mermaid", (state) => {
        /** @type {MermaidBlockHooks | undefined} */
        const hooks = state.env?.mermaid;
        if (!hooks) return;

        /** @type {Heading[]} */
        const headings = [];
        /** @type {Heading} */
        let heading = null;
        state.tokens.forEach((token, index) => {
            if (token.type === "heading_open") {
                heading = {
                    text: inlineText(state.tokens[index + 1]),
                    id: token.attrGet("id"),
                };
            }
            headings[index] = heading;
            if (
                token.type === "fence" &&
                token.info.trim().split(/\s+/)[0].toLowerCase() === "mermaid"
            ) {
                token.type = "html_block";
                token.tag = "";
                token.info = "";
                token.content = `${hooks.block(token.content, heading)}\n`;
            }
        });
        standInForImages(state, (src, index) =>
            hooks.image(src, headings[index] ?? null),
        );
    });
}

/** Repeats until no tag is left, so a tag split by another (`<scr<b>ipt>`) goes too. */
function withoutTags(html) {
    let text = String(html ?? "");
    for (let previous; previous !== text; ) {
        previous = text;
        text = text.replace(/<[^>]*>/g, "");
    }
    return text;
}

/** Plain text: whoever writes it into HTML escapes it. */
const plainText = (html) => unescapeHtml(withoutTags(html)).trim();

function sectionOf(node) {
    let at = node?.parent;
    while (at && at.context !== "section" && at.context !== "document")
        at = at.parent;
    return at?.context === "section"
        ? { text: plainText(at.title), id: at.id ?? null }
        : null;
}

const isMermaid = (node) =>
    node.style === "mermaid" ||
    (node.style === "source" && node.getAttribute("language") === "mermaid");

/** @param {import("./asciidoc.js").AsciiDoc} asciidoc */
export function mermaidBlocksInAsciiDoc(asciidoc) {
    asciidoc.converter(
        (Base) =>
            class extends Base {
                async convert_literal(node) {
                    const hooks = this.env.mermaid;
                    return hooks && isMermaid(node)
                        ? hooks.block(node.getSource(), sectionOf(node))
                        : super.convert_literal(node);
                }

                async convert_listing(node) {
                    const hooks = this.env.mermaid;
                    return hooks && isMermaid(node)
                        ? hooks.block(node.getSource(), sectionOf(node))
                        : super.convert_listing(node);
                }

                async convert_image(node) {
                    const html = this.env.mermaid?.image(
                        String(node.getAttribute("target") ?? ""),
                        sectionOf(node),
                    );
                    return html ?? super.convert_image(node);
                }

                async convert_inline_image(node) {
                    const html =
                        (node.type || "image") === "image"
                            ? this.env.mermaid?.image(
                                  String(node.target ?? ""),
                                  sectionOf(node),
                              )
                            : undefined;
                    return html ?? super.convert_inline_image(node);
                }
            },
    );
}
