/**
 * GitHub's single-tilde strikethrough (`~one~`), which markdown-it lacks. A run
 * of two is markdown-it's own strikethrough; three or more stay text.
 */

const TILDE = 0x7e;

/**
 * The marker this rule's delimiters carry. It differs from the tilde's own
 * code, so markdown-it never pairs a lone tilde with half of a `~~`.
 */
const MARKER = -TILDE;

function tokenize(state, silent) {
    if (silent || state.src.charCodeAt(state.pos) !== TILDE) return false;

    const scanned = state.scanDelims(state.pos, true);
    if (scanned.length !== 1) return false;

    const token = state.push("text", "", 0);
    token.content = "~";
    state.delimiters.push({
        marker: MARKER,
        length: 0,
        token: state.tokens.length - 1,
        end: -1,
        open: scanned.can_open,
        close: scanned.can_close,
    });
    state.pos += 1;
    return true;
}

function pair(state, delimiters) {
    for (const start of delimiters) {
        if (start.marker !== MARKER || start.end === -1) continue;
        const end = delimiters[start.end];
        for (const [index, type, nesting] of [
            [start.token, "s_open", 1],
            [end.token, "s_close", -1],
        ]) {
            const token = state.tokens[index];
            token.type = type;
            token.tag = "s";
            token.nesting = nesting;
            token.markup = "~";
            token.content = "";
        }
    }
}

function postProcess(state) {
    pair(state, state.delimiters);
    for (const meta of state.tokens_meta) {
        if (meta?.delimiters) pair(state, meta.delimiters);
    }
}

/** @param {import("markdown-it").default} md */
export function singleTildeStrikethrough(md) {
    md.inline.ruler.after("strikethrough", "single_tilde", tokenize);
    md.inline.ruler2.after("strikethrough", "single_tilde", postProcess);
}
