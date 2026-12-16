/**
 * Keeps every line a build writes short, so Claude can read a file a range of
 * lines at a time (spec 296). esbuild minifies, since Oxc has no `lineLimit`.
 */

import { transform } from "esbuild";
import { parseAst } from "vite";
import { isValuePosition, walk } from "./ast.js";

/** Costs about 0.25% more bytes than one line per chunk. */
export const LINE_LIMIT = 400;

const PIECE = LINE_LIMIT / 2;

/** Never splits a surrogate pair. */
function piecesOf(text) {
    const pieces = [];
    let at = 0;
    while (at < text.length) {
        let end = Math.min(at + PIECE, text.length);
        const code = text.charCodeAt(end - 1);
        if (end < text.length && code >= 0xd800 && code <= 0xdbff) end -= 1;
        pieces.push(text.slice(at, end));
        at = end;
    }
    return pieces;
}

/**
 * esbuild cannot break a regular expression literal, such as `uc.micro`'s
 * Unicode tables, so this writes a long one as `RegExp(…)` on short strings.
 */
export function breakLongPatterns(code) {
    const edits = [];
    walk(parseAst(code), null, (node, parent) => {
        if (!node.regex || node.end - node.start <= LINE_LIMIT) return;
        if (!isValuePosition(node, parent)) return;
        const { pattern, flags } = node.regex;
        const pieces = piecesOf(pattern).map((piece) => JSON.stringify(piece));
        edits.push({
            start: node.start,
            end: node.end,
            text: `RegExp(${pieces.join("+\n")}${flags ? `,${JSON.stringify(flags)}` : ""})`,
        });
    });

    let out = code;
    // Back to front, so an earlier edit cannot move a later one's offsets.
    for (const edit of edits.sort((a, b) => b.start - a.start)) {
        out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
    }
    return out;
}

/** The options Vite 7 gave its own esbuild minifier, and the line limit. */
const MINIFY = Object.freeze({
    minify: true,
    lineLimit: LINE_LIMIT,
    target: "esnext",
    charset: "utf8",
    legalComments: "none",
});

/**
 * Works in `generateBundle`, since Rolldown prints each chunk again after
 * `renderChunk`, and before `--single-file` or `--artifact` inline a chunk.
 */
export function shortLines() {
    return {
        name: "renderizr:short-lines",
        enforce: "post",
        async generateBundle(_options, bundle) {
            for (const output of Object.values(bundle)) {
                if (output.type === "chunk") {
                    const { code } = await transform(output.code, {
                        ...MINIFY,
                        loader: "js",
                        format: "esm",
                        sourcefile: output.fileName,
                    });
                    output.code = breakLongPatterns(code);
                } else if (output.fileName.endsWith(".css")) {
                    const { code } = await transform(String(output.source), {
                        ...MINIFY,
                        loader: "css",
                        sourcefile: output.fileName,
                    });
                    output.source = code;
                }
            }
        },
    };
}
