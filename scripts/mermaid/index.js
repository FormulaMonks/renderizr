/**
 * Gives every image view with Mermaid source a `mermaid` model the page draws
 * (ADR 24). `loadWorkspace` runs it, so every entry point parses alike.
 */

import { CONTENT_FIELDS, decodeMermaid } from "./decode.js";
import { readErd } from "./erd.js";
import { readFlowchart } from "./flowchart.js";
import { read } from "./parser.js";
import { readSequence } from "./sequence.js";
import { readPalette, readSequencePalette } from "./styling.js";
import { diagramError, Ignored, NotDrawnYet } from "./warnings.js";

const DRAWN = /^\s*(flowchart|graph|erDiagram|sequenceDiagram)\b/;

const kindOf = (source) => {
    const keyword = opening(source);
    if (/^\s*erDiagram\b/.test(keyword)) return "er";
    if (/^\s*sequenceDiagram\b/.test(keyword)) return "sequence";
    return "flowchart";
};

const READERS = {
    flowchart: (db, _config, ignored) => readFlowchart(db, ignored),
    er: (db, _config, ignored) => readErd(db, ignored),
    sequence: readSequence,
};

/** The parser counts no lines of the frontmatter. */
const FRONTMATTER = /^\s*---\n[\s\S]*?\n---\s*\n/;

/** Parses nothing, so a source that fails to parse still says its type. */
function opening(source) {
    const lines = source
        .replace(FRONTMATTER, "")
        .replace(/%%\{[\s\S]*?\}%%/g, "")
        .split("\n")
        .filter((line) => line.trim() && !line.trim().startsWith("%%"));
    return lines[0] ?? "";
}

/**
 * @param {string} source
 * @returns {string}
 */
export const mermaidKeyword = (source) =>
    opening(source.replace(/\r\n?/g, "\n"))
        .trim()
        .split(/[\s;:]/)[0];

function sourceOf(view, mermaidUrl) {
    const filled = CONTENT_FIELDS.filter(
        (field) => typeof view[field] === "string" && view[field].trim(),
    );
    const decoded = filled.map((field) => {
        const value = decodeMermaid(view[field], mermaidUrl);
        return typeof value === "string"
            ? value.replace(/\r\n?/g, "\n")
            : value;
    });
    if (decoded.every((value) => value === undefined)) return undefined;
    const sources = decoded.filter((value) => typeof value === "string");
    // The fields' order never decides whether the view draws.
    const drawn = sources.find((source) => DRAWN.test(opening(source)));
    if (sources.length && !drawn) return undefined;
    const kind = drawn ? kindOf(drawn) : undefined;
    if (decoded.includes(undefined))
        return { kind, error: "the content fields disagree" };
    if (decoded.includes(null))
        return { kind, error: "the image view carries no Mermaid source" };
    if (sources.some((source) => source !== drawn))
        return { kind, error: "the content fields disagree" };
    return { kind, source: drawn };
}

/**
 * Drops Jison's noise. The line counts from the top of `source`; the parser
 * counts from below the frontmatter.
 */
export function parseErrorReason(error, source = "") {
    const message = String(error?.message ?? error);
    const offset = (FRONTMATTER.exec(source)?.[0].match(/\n/g) ?? []).length;
    const at =
        error?.hash?.loc?.first_line ??
        Number(/on line (\d+)/.exec(message)?.[1] ?? Number.NaN);
    const line = Number.isFinite(at) ? at + offset : undefined;
    const context = message
        .split("\n")
        .find((l) => l.startsWith("..."))
        ?.slice(3)
        .trim();
    const token = error?.hash?.token;
    let detail;
    if (token === "EOF" || /got 'EOF'/.test(message)) {
        detail = "the source ends too early";
    } else if (context) {
        detail = `unexpected text after "${context}"`;
    } else {
        detail = message
            .split("\n")[0]
            .replace(/^(Parse|Lexical) error on line \d+[.:]?\s*/, "")
            .replace(/\.$/, "");
    }
    return line
        ? `a parse error at line ${line}: ${detail || "the source isn't valid"}`
        : `a parse error: ${detail}`;
}

function readView(view, configuration, warnings) {
    const mermaidUrl =
        view.properties?.["mermaid.url"] ??
        configuration.properties?.["mermaid.url"];
    const found = sourceOf(view, mermaidUrl);
    if (!found) return undefined;
    // A source that disagrees with itself fails as the kind it opens as.
    const kind = found.kind ?? "flowchart";
    if (found.error) return { kind, error: found.error };
    let parsed;
    try {
        parsed = read(found.source);
    } catch (error) {
        return { kind, error: parseErrorReason(error, found.source) };
    }
    const ignored = new Ignored();
    const config = parsed.config ?? {};
    // The config opens the source, so its entries warn first (spec: Sequence
    // diagrams).
    const palette =
        kind === "sequence"
            ? readSequencePalette(config, parsed.db.getActors().size, ignored)
            : readPalette(config, ignored);
    let model;
    try {
        model = READERS[kind](parsed.db, config, ignored);
    } catch (error) {
        if (error instanceof NotDrawnYet) return { kind, error: error.message };
        throw error;
    }
    const warning = ignored.warning(view.key);
    if (warning) warnings.push(warning);
    return {
        ...model,
        ...(parsed.title && { title: parsed.title }),
        config,
        ...(palette && { palette }),
    };
}

/** Sets `mermaid` in place and returns at most one notice per diagram. */
export function readMermaidDiagrams(workspace) {
    const views = workspace.views ?? {};
    const configuration = views.configuration ?? {};
    const notices = [];
    for (const view of views.imageViews ?? []) {
        const mermaid = readView(view, configuration, notices);
        if (!mermaid) continue;
        view.mermaid = mermaid;
        if (mermaid.error) notices.push(diagramError(view.key, mermaid.error));
    }
    return notices;
}
