/**
 * Lets a block of Renderizr's own (a display expression, a diagram card) on a
 * line of its own stand alone, with no `<p>` around it.
 */

/**
 * @param {any} state markdown-it's core state.
 * @param {number} index
 * @param {(token: any) => boolean} accepts
 * @returns {any} The token that stands alone, or `null`.
 */
export function unwrapLoneToken(state, index, accepts) {
    const block = state.tokens[index];
    const open = state.tokens[index - 1];
    const close = state.tokens[index + 1];
    if (open?.type !== "paragraph_open" || close?.type !== "paragraph_close")
        return null;

    const content = (block.children ?? []).filter(
        (token) =>
            token.type !== "softbreak" &&
            token.type !== "hardbreak" &&
            !(token.type === "text" && !token.content.trim()),
    );
    if (content.length !== 1 || !accepts(content[0])) return null;

    open.hidden = true;
    close.hidden = true;
    block.children = content;
    return content[0];
}
