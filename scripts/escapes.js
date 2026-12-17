/**
 * Respells the U+FFFD and lone surrogate escapes (from `mdurl`, `markdown-it`, `uc.micro`)
 * that a Claude artifact upload refuses, as expressions of the same value.
 */
import { parseAst } from "vite";
import { isValuePosition, walk } from "./ast.js";

const REPLACEMENT_CHARACTER = 0xfffd;

const isHighSurrogate = (code) => code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code) => code >= 0xdc00 && code <= 0xdfff;

/** A matched pair is an ordinary character above the BMP, such as an emoji. */
function isLoneSurrogate(text, at) {
    const code = text.charCodeAt(at);
    if (isHighSurrogate(code)) return !isLowSurrogate(text.charCodeAt(at + 1));
    if (isLowSurrogate(code)) return !isHighSurrogate(text.charCodeAt(at - 1));
    return false;
}

const isUnspellable = (text, at) =>
    text.charCodeAt(at) === REPLACEMENT_CHARACTER || isLoneSurrogate(text, at);

function hasUnspellable(text) {
    for (let at = 0; at < text.length; at++) {
        if (isUnspellable(text, at)) return true;
    }
    return false;
}

function hasLoneSurrogate(text) {
    for (let at = 0; at < text.length; at++) {
        if (isLoneSurrogate(text, at)) return true;
    }
    return false;
}

const SURROGATE_ESCAPE = /\\+u[dD][89abAB][0-9a-fA-F]{2}/g;

/** An even number of backslashes leaves the `u` as text, the form this module writes. */
function hasLiveSurrogateEscape(text) {
    for (const hit of text.matchAll(SURROGATE_ESCAPE)) {
        const backslashes = /^\\+/.exec(hit[0])[0].length;
        if (backslashes % 2 === 1) return true;
    }
    return false;
}

/** Parenthesized, so no operator beside the old literal can pull it apart. */
const concatenate = (parts) =>
    parts.length === 0
        ? '""'
        : parts.length === 1
          ? parts[0]
          : `(${parts.join("+")})`;

/** For text the build writes itself, with no source form to preserve. */
function quote(value) {
    const parts = [];
    let text = "";
    let codes = [];

    const flushText = () => {
        if (!text) return;
        parts.push(JSON.stringify(text));
        text = "";
    };

    const flushCodes = () => {
        if (!codes.length) return;
        parts.push(`String.fromCharCode(${codes.join(",")})`);
        codes = [];
    };

    for (let at = 0; at < value.length; at++) {
        if (isUnspellable(value, at)) {
            flushText();
            codes.push(value.charCodeAt(at));
        } else {
            flushCodes();
            text += value[at];
        }
    }

    flushText();
    flushCodes();

    return concatenate(parts);
}

/** Only `\uXXXX` and `\u{X}` can name a surrogate or U+FFFD; other escapes pass through. */
function unitsOf(body) {
    const units = [];

    for (let at = 0; at < body.length; ) {
        if (body[at] !== "\\") {
            units.push({ text: body[at], code: body.charCodeAt(at) });
            at += 1;
            continue;
        }

        if (body[at + 1] === "u" && body[at + 2] === "{") {
            const close = body.indexOf("}", at + 3);
            const text = body.slice(at, close + 1);
            const point = Number.parseInt(text.slice(3, -1), 16);
            // Anything above the BMP is a pair, so never a lone surrogate.
            units.push({
                text,
                code: point <= 0xffff ? point : undefined,
                escaped: true,
            });
            at += text.length;
            continue;
        }

        if (body[at + 1] === "u") {
            const text = body.slice(at, at + 6);
            units.push({
                text,
                code: Number.parseInt(text.slice(2), 16),
                escaped: true,
            });
            at += 6;
            continue;
        }

        // `\�` still spells U+FFFD (it once slipped through), and a backslash
        // takes a whole pair, so its low half never reads as lone.
        const pair =
            isHighSurrogate(body.charCodeAt(at + 1)) &&
            isLowSurrogate(body.charCodeAt(at + 2));
        const text = body.slice(at, at + (pair ? 3 : 2));
        units.push({
            text,
            code:
                body.charCodeAt(at + 1) === REPLACEMENT_CHARACTER
                    ? REPLACEMENT_CHARACTER
                    : undefined,
        });
        at += text.length;
    }

    return units;
}

/**
 * An escaped U+FFFD goes backslash and all: a backslash left behind escapes the
 * interpolation's `$`, which once turned `` `\�` `` into a different string.
 */
function quoteQuasi(raw) {
    const interpolation = (code) => `\${String.fromCharCode(${code})}`;
    let text = "";

    for (let at = 0; at < raw.length; ) {
        if (raw[at] !== "\\") {
            text += isUnspellable(raw, at)
                ? interpolation(raw.charCodeAt(at))
                : raw[at];
            at += 1;
            continue;
        }

        const surrogate = /^\\u([dD][89abAB][0-9a-fA-F]{2})/.exec(
            raw.slice(at, at + 6),
        );
        if (surrogate) {
            text += interpolation(Number.parseInt(surrogate[1], 16));
            at += 6;
            continue;
        }

        if (raw.charCodeAt(at + 1) === REPLACEMENT_CHARACTER) {
            text += interpolation(REPLACEMENT_CHARACTER);
            at += 2;
            continue;
        }

        const pair =
            isHighSurrogate(raw.charCodeAt(at + 1)) &&
            isLowSurrogate(raw.charCodeAt(at + 2));
        const width = pair ? 3 : 2;
        text += raw.slice(at, at + width);
        at += width;
    }

    return text;
}

/** Works on the literal's source: the parser's value went through UTF-8, which no lone surrogate survives. */
function quoteLiteral(raw) {
    const quoteCharacter = raw[0];
    const units = unitsOf(raw.slice(1, -1));

    const codeAt = (at) => units[at]?.code;
    // The upload rejects any surrogate escape, paired or not, but a surrogate
    // written as itself only when it has no partner.
    const mustGo = (unit, at) =>
        unit.code === REPLACEMENT_CHARACTER ||
        (unit.escaped &&
            (isHighSurrogate(unit.code) || isLowSurrogate(unit.code))) ||
        (isHighSurrogate(unit.code) && !isLowSurrogate(codeAt(at + 1))) ||
        (isLowSurrogate(unit.code) && !isHighSurrogate(codeAt(at - 1)));

    const parts = [];
    let text = "";
    let codes = [];

    const flushText = () => {
        if (!text) return;
        parts.push(`${quoteCharacter}${text}${quoteCharacter}`);
        text = "";
    };

    const flushCodes = () => {
        if (!codes.length) return;
        parts.push(`String.fromCharCode(${codes.join(",")})`);
        codes = [];
    };

    units.forEach((unit, at) => {
        if (mustGo(unit, at)) {
            flushText();
            codes.push(unit.code);
        } else {
            flushCodes();
            text += unit.text;
        }
    });

    flushText();
    flushCodes();

    return concatenate(parts);
}

/**
 * Fails closed: a bundle it cannot read, it cannot certify. The parser's first
 * line only counts its errors, so the refusal quotes the second too.
 */
function parse(code) {
    try {
        return parseAst(code);
    } catch (error) {
        throw new Error(
            `Cannot make this bundle artifact-safe: it could not be parsed (${error.message.split("\n").slice(0, 2).join(" ")}).`,
            { cause: error },
        );
    }
}

function collectEdits(code) {
    const edits = [];

    const refuse = (node, why) => {
        const snippet = code.slice(
            node.start,
            Math.min(node.end, node.start + 80),
        );
        throw new Error(
            `Cannot make this bundle artifact-safe: ${why}.\n  at offset ${node.start}: ${snippet}`,
        );
    };

    walk(parse(code), null, (node, parent, grandparent) => {
        if (node.type === "TemplateElement") {
            const raw = node.value.raw;
            if (!hasUnspellable(raw) && !hasLiveSurrogateEscape(raw)) return;
            if (grandparent?.type === "TaggedTemplateExpression") {
                refuse(node, "a tagged template holds an unspellable unit");
            }

            edits.push({
                start: node.start,
                end: node.end,
                text: quoteQuasi(raw),
            });
            return;
        }

        if (node.type !== "Literal") return;

        if (node.regex) {
            const { pattern, flags } = node.regex;
            if (!hasUnspellable(pattern) && !hasLiveSurrogateEscape(pattern))
                return;
            if (!isValuePosition(node, parent)) {
                refuse(node, "a regular expression sits where a call cannot");
            }

            edits.push({
                start: node.start,
                end: node.end,
                text: `RegExp(${quote(pattern)}${flags ? `,${JSON.stringify(flags)}` : ""})`,
            });
            return;
        }

        if (typeof node.value !== "string") return;
        if (!hasUnspellable(node.raw) && !hasLiveSurrogateEscape(node.raw))
            return;
        if (!isValuePosition(node, parent)) {
            refuse(node, "a string sits where an expression cannot");
        }

        edits.push({
            start: node.start,
            end: node.end,
            text: quoteLiteral(node.raw),
        });
    });

    return edits;
}

export function findUnspellable(text) {
    const found = [];
    const excerpt = (at) =>
        `${at}: …${text.slice(Math.max(0, at - 50), at + 50).replace(/\n/g, "⏎")}…`;

    for (let at = 0; at < text.length; at++) {
        if (isUnspellable(text, at)) found.push(excerpt(at));
    }

    for (const hit of text.matchAll(SURROGATE_ESCAPE)) {
        const backslashes = /^\\+/.exec(hit[0])[0].length;
        if (backslashes % 2 === 1) found.push(excerpt(hit.index));
    }

    return found;
}

export function makeArtifactSafe(code) {
    // UTF-8 turns a raw lone surrogate into U+FFFD. Minifiers escape them, so
    // one here means a tool upstream changed.
    if (hasLoneSurrogate(code)) {
        throw new Error(
            "Cannot make this bundle artifact-safe: it holds a lone surrogate as a character rather than an escape, which cannot survive being written to a file.",
        );
    }

    const edits = collectEdits(code);
    if (!edits.length) return code;

    let out = code;
    // Back to front, so an earlier edit cannot move a later one's offsets.
    for (const edit of edits.sort((a, b) => b.start - a.start)) {
        out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
    }

    return out;
}
