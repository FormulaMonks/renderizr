/**
 * Renders every section and decision of every documentation scope to HTML once,
 * in `prepareWorkspace` (ADR 31); the page only reads the HTML.
 */

import {
    documentationScopes,
    placeElements,
} from "../../src/model/documentation-scopes.js";
import { createAsciiDoc, isAsciiDoc, renderAsciiDoc } from "./asciidoc.js";
import { createEmbedResolver } from "./embeds.js";
import { createImageResolver } from "./images.js";
import { createLinkResolver } from "./links.js";
import { createMarkdown, renderMarkdown } from "./markdown.js";
import { mathWarnings } from "./math.js";
import { createMermaidBlocks } from "./mermaid-blocks.js";

export { createAsciiDoc, isAsciiDoc, renderAsciiDoc } from "./asciidoc.js";
export { CLASSES } from "../../src/model/documentation-classes.js";
export { diagramCard, diagramNote, viewAddress } from "./diagram-card.js";
export { createMarkdown, renderMarkdown } from "./markdown.js";

/** As the page's routes name them. */
export const DOCS_PAGE = "docs";
export const DECISIONS_PAGE = "adrs";

/** The keys of `DECISION_STATUS` in `src/model/decisions.ts`; a test pins the two. */
export const STATUS_WORDS = Object.freeze([
    "draft",
    "proposed",
    "accepted",
    "amended",
    "superseded",
    "rejected",
    "deprecated",
]);

const BARE_STATUS = new RegExp(`^(${STATUS_WORDS.join("|")})\\.?$`, "i");

/**
 * @param {{ title?: string, filename?: string, content?: string }} section
 * @returns {string}
 */
export function sectionTitle(section) {
    const content = section.content ?? "";
    return (
        section.title ||
        (isAsciiDoc(section)
            ? content.match(/^=\s+(.+)$/m)?.[1]
            : content.match(/^#\s+(.+)$/m)?.[1]
        )?.trim() ||
        (section.filename ?? "")
            .replace(/\.[a-z]+$/i, "")
            .replace(/^\d+[-_. ]*/, "")
            .replace(/[-_]/g, " ")
            .replace(/\b\w/g, (match) => match.toUpperCase())
    );
}

/**
 * Drops the number the page already shows: `# 3. Use Kafka` gives "Use Kafka".
 *
 * @param {{ title?: string, format?: string, content?: string }} decision
 * @returns {string}
 */
export function decisionTitle(decision) {
    if (decision.title) return decision.title;
    const heading = (decision.content ?? "").match(
        isAsciiDoc(decision) ? /^={1,6}\s+(.+)$/m : /^#{1,6}\s+(.+)$/m,
    )?.[1];
    return heading?.replace(/^\d+[.:]?\s+/, "").trim() ?? "";
}

const statusNotes = (block) =>
    block
        .replace(/[​-‍﻿]/g, "")
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && !BARE_STATUS.test(line));

/**
 * The title, the date and the bare status word go, since the page shows them
 * above the body.
 *
 * @param {string} content
 * @param {{ asciidoc?: boolean }} [options] Whether `content` is AsciiDoc.
 * @returns {string}
 */
export function formatDecision(content, { asciidoc = false } = {}) {
    if (asciidoc) {
        return content
            .replace(/^=[ \t].*$/m, "")
            .replace(/Date:.*/, "")
            .replace(/^== Status([\s\S]*?)^== Context/gim, (__, hit) => {
                const notes = statusNotes(hit);
                // A quote block, each note ending in a hard break ` +`.
                return notes.length
                    ? `____\n${notes.join(" +\n")}\n____\n\n== Context`
                    : "== Context";
            });
    }
    return content
        .replace(/#(.*)/, "")
        .replace(/Date:.*/, "")
        .replace(/## Status([\s\S]*?)## Context/gim, (__, hit) => {
            const notes = statusNotes(hit);
            // Markdown folds quoted lines into one paragraph, so each ends in
            // a hard break (a trailing backslash).
            return notes.length
                ? `${notes.map((line) => `> ${line}`).join("\\\n")}\n\n## Context`
                : "## Context";
        });
}

let shared = null;
const sharedMarkdown = () => {
    shared ??= createMarkdown();
    return shared;
};

let sharedAscii = null;
const sharedAsciiDoc = () => {
    sharedAscii ??= createAsciiDoc();
    return sharedAscii;
};

/**
 * @typedef {object} RenderContext
 * @property {import("markdown-it").default} [md]
 * @property {import("./asciidoc.js").AsciiDoc} [asciidoc]
 * @property {import("./links.js").LinkResolver | null} [resolveLink]
 * @property {import("./images.js").ImageResolver | null} [resolveImage]
 * @property {import("./embeds.js").EmbedResolver | null} [resolveEmbed]
 * @property {import("./mermaid-blocks.js").MermaidBlockHooks | null} [mermaid]
 * @property {import("./math.js").MathWarnings | null} [warnMath]
 */

/**
 * @param {{ format?: string, filename?: string }} document
 * @param {string} source
 * @param {RenderContext} context
 * @returns {Promise<string>}
 */
async function render(
    document,
    source,
    {
        md = sharedMarkdown(),
        asciidoc = sharedAsciiDoc(),
        resolveLink = null,
        resolveImage = null,
        resolveEmbed = null,
        mermaid = null,
        warnMath = null,
    },
) {
    const env = { resolveLink, resolveImage, resolveEmbed, mermaid, warnMath };
    return isAsciiDoc(document)
        ? renderAsciiDoc(asciidoc, source, env)
        : renderMarkdown(md, source, env);
}

/**
 * @param {{ format?: string, filename?: string, content?: string }} section
 * @param {RenderContext} [context]
 * @returns {Promise<string>}
 */
export async function renderSection(section, context = {}) {
    const content = section.content ?? "";
    if (!content.trim()) return "";
    return render(section, content, context);
}

/**
 * @param {{ format?: string, filename?: string, content?: string }} decision
 * @param {RenderContext} [context]
 * @returns {Promise<string>}
 */
export async function renderDecision(decision, context = {}) {
    const content = decision.content ?? "";
    if (!content.trim()) return "";
    const asciidoc = isAsciiDoc(decision);
    return render(decision, formatDecision(content, { asciidoc }), context);
}

/**
 * Renders in place, side by side since asciidoctor.js converts asynchronously.
 * The embedded images then leave the payload, since the HTML carries each one.
 *
 * @template {object} W
 * @param {W} workspace
 * @param {{ md?: import("markdown-it").default, asciidoc?: import("./asciidoc.js").AsciiDoc, warn?: (message: string) => void }} [options]
 * @returns {Promise<W>}
 */
export async function renderDocumentation(
    workspace,
    {
        md = sharedMarkdown(),
        asciidoc = sharedAsciiDoc(),
        warn = (message) => process.stderr.write(`warning: ${message}\n`),
    } = {},
) {
    const scopes = documentationScopes(workspace);
    if (!scopes.length) return workspace;

    const {
        sections = [],
        decisions = [],
        images = [],
    } = workspace.documentation ?? {};
    const resolveLink = createLinkResolver({
        docs: scopes.some((scope) => scope.sections.length)
            ? { page: DOCS_PAGE, sections, scopes }
            : null,
        decisions: scopes.some((scope) => scope.decisions.length)
            ? { page: DECISIONS_PAGE, decisions, scopes }
            : null,
    });
    const workspaceImages = createImageResolver(images);
    const resolveEmbed = createEmbedResolver(workspace);
    const mermaid = createMermaidBlocks(workspace, {
        pages: { docs: DOCS_PAGE, decisions: DECISIONS_PAGE },
        warn,
    });
    const warnMath = mathWarnings(warn);

    /** @type {Promise<void>[]} */
    const renders = [];
    /** @type {import("./mermaid-blocks.js").PlacedDocument[]} */
    const placed = [];
    for (const scope of scopes) {
        const resolveImage = scope.path
            ? createImageResolver(scope.images, images)
            : workspaceImages;

        for (const section of scope.sections) {
            const title = sectionTitle(section);
            placed.push({ document: section, kind: "section", scope, title });
            renders.push(
                renderSection(section, {
                    md,
                    asciidoc,
                    resolveLink: resolveLink("docs", scope.path),
                    resolveImage,
                    resolveEmbed,
                    mermaid: mermaid.hooks,
                    warnMath,
                }).then((html) => {
                    section.content = html;
                    section.title = title;
                }),
            );
        }
        for (const decision of scope.decisions) {
            const title = decisionTitle(decision);
            placed.push({ document: decision, kind: "decision", scope, title });
            renders.push(
                renderDecision(decision, {
                    md,
                    asciidoc,
                    resolveLink: resolveLink("decisions", scope.path),
                    resolveImage,
                    resolveEmbed,
                    mermaid: mermaid.hooks,
                    warnMath,
                }).then((html) => {
                    decision.content = html;
                    decision.title = title;
                }),
            );
        }
    }
    await Promise.all(renders);
    // In document order, once every document has rendered, so a block's key
    // and its place among the views never depend on which finished first.
    mermaid.place(placed);

    for (const documentation of [
        workspace.documentation,
        ...placeElements(workspace).placed.map(
            ({ element }) => element.documentation,
        ),
    ])
        if (documentation) delete documentation.images;

    return workspace;
}
