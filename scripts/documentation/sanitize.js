/**
 * Sanitizes the author's raw HTML the way GitHub does (ADR 31). markdown-it hands
 * it over in pieces, so js-xss judges each tag alone and never balances them.
 */

import xss from "xss";

/** GitHub's allowlist, plus `video`. */
export const KEPT_TAGS = Object.freeze([
    "a",
    "abbr",
    "b",
    "bdo",
    "blockquote",
    "br",
    "caption",
    "cite",
    "code",
    "dd",
    "del",
    "details",
    "dfn",
    "div",
    "dl",
    "dt",
    "em",
    "figcaption",
    "figure",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "hr",
    "i",
    "img",
    "ins",
    "kbd",
    "li",
    "mark",
    "ol",
    "p",
    "picture",
    "pre",
    "q",
    "rp",
    "rt",
    "ruby",
    "s",
    "samp",
    "small",
    "source",
    "span",
    "strike",
    "strong",
    "sub",
    "summary",
    "sup",
    "table",
    "tbody",
    "td",
    "tfoot",
    "th",
    "thead",
    "time",
    "tr",
    "tt",
    "ul",
    "var",
    "video",
    "wbr",
]);

/** GitHub's, plus `id` and `class`. */
const GLOBAL_ATTRIBUTES = [
    "id",
    "class",
    "abbr",
    "align",
    "alt",
    "aria-describedby",
    "aria-hidden",
    "aria-label",
    "aria-labelledby",
    "border",
    "cellpadding",
    "cellspacing",
    "colspan",
    "datetime",
    "dir",
    "headers",
    "height",
    "hreflang",
    "itemprop",
    "lang",
    "media",
    "open",
    "rel",
    "reversed",
    "role",
    "rowspan",
    "scope",
    "span",
    "start",
    "summary",
    "tabindex",
    "target",
    "title",
    "type",
    "valign",
    "value",
    "width",
];

const TAG_ATTRIBUTES = {
    a: ["href"],
    blockquote: ["cite"],
    del: ["cite"],
    img: ["src", "srcset", "sizes", "loading"],
    ins: ["cite"],
    q: ["cite"],
    source: ["src", "srcset", "sizes"],
    video: [
        "src",
        "poster",
        "controls",
        "autoplay",
        "loop",
        "muted",
        "playsinline",
        "preload",
    ],
};

const LINK = ["http", "https", "mailto"];
const MEDIA = ["http", "https", "data:image/"];
const ADDRESS_SCHEMES = {
    href: LINK,
    cite: LINK,
    src: MEDIA,
    srcset: MEDIA,
    poster: MEDIA,
};

/** Browsers ignore control characters inside a scheme, so `java\tscript:` is `javascript:`. */
function safeAddress(address, schemes) {
    const plain = [...address]
        .filter((character) => {
            const code = character.charCodeAt(0);
            return code > 0x20 && (code < 0x7f || code > 0x9f);
        })
        .join("");
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(plain)?.[1].toLowerCase();
    if (!scheme) return true;
    return schemes.some((allowed) =>
        allowed.endsWith("/")
            ? plain.toLowerCase().startsWith(allowed)
            : scheme === allowed,
    );
}

/** `""` for an unsafe address; a `srcset` goes whole when any candidate is unsafe. */
function safeAttrValue(_tag, name, value) {
    const decoded = xss.friendlyAttrValue(value);
    const schemes = ADDRESS_SCHEMES[name];
    if (schemes) {
        const addresses =
            name === "srcset"
                ? decoded.split(/,\s+/).map((candidate) => candidate.trim())
                : [decoded];
        if (!addresses.every((address) => safeAddress(address, schemes)))
            return "";
    }
    return xss.escapeAttrValue(decoded);
}

/**
 * Tags GitHub drops with their body. A browser reads the body as raw text up
 * to the first closing tag, and so does the sanitizer.
 */
export const DROPPED_WITH_BODY = new Set([
    "script",
    "style",
    "iframe",
    "noscript",
    "noembed",
    "noframes",
    "xmp",
]);

/**
 * NUL-led marks for `dropBodies`, since `sanitizeHtml` replaces NULs in its input.
 * js-xss's `stripIgnoreTagBody` left a lone `<script>` reading "[removed]".
 */
const BODY_OPENS = "\u0000[";
const BODY_CLOSES = "\u0000]";

const filter = new xss.FilterXSS({
    whiteList: Object.fromEntries(
        KEPT_TAGS.map((tag) => [
            tag,
            [...GLOBAL_ATTRIBUTES, ...(TAG_ATTRIBUTES[tag] ?? [])],
        ]),
    ),
    onIgnoreTag: (tag, _html, { isClosing }) => {
        if (!DROPPED_WITH_BODY.has(tag)) return "";
        return isClosing ? BODY_CLOSES : BODY_OPENS;
    },
    css: false,
    onTagAttr: (tag, name, value, isWhiteAttr) => {
        if (!isWhiteAttr) return undefined;
        // A bare kept attribute stays bare; an unsafe address goes rather than
        // staying as an empty `href` that points at the page itself.
        if (value === "" && !ADDRESS_SCHEMES[name]) return name;
        const safe = safeAttrValue(tag, name, value);
        return safe ? `${name}="${safe}"` : "";
    },
});

/**
 * An opening mark with no closing one drops the rest, as a browser reads a
 * `<script>` that never closes.
 *
 * @param {string} html
 */
function dropBodies(html) {
    let kept = "";
    let from = 0;
    for (;;) {
        const opens = html.indexOf(BODY_OPENS, from);
        const closes = html.indexOf(BODY_CLOSES, from);
        if (opens === -1 && closes === -1) return kept + html.slice(from);
        if (opens === -1 || (closes !== -1 && closes < opens)) {
            kept += html.slice(from, closes);
            from = closes + BODY_CLOSES.length;
            continue;
        }
        kept += html.slice(from, opens);
        const end = html.indexOf(BODY_CLOSES, opens);
        if (end === -1) return kept;
        from = end + BODY_CLOSES.length;
    }
}

/**
 * Keeps each tag on its own: an opening tag with no closing one stays unclosed.
 *
 * @param {string} html
 * @returns {string}
 */
export const sanitizeHtml = (html) =>
    dropBodies(filter.process(html.replaceAll("\u0000", "\ufffd")));

/**
 * Sanitizes only the raw HTML markdown-it's own rules read, so Renderizr's
 * markup (alert icons, math, diagram cards) stays as it renders.
 *
 * @param {import("markdown-it").default} md
 * @param {import("markdown-it").default} md
 */
export function sanitizeRawHtml(md) {
    wrap(md.block.ruler, "html_block");
    wrap(md.inline.ruler, "html_inline");
}

const tagName = (html) =>
    /^<\/?([a-z][a-z0-9-]*)/i.exec(html)?.[1].toLowerCase();

/**
 * markdown-it hands an inline `<script>`, its body and `</script>` over as three
 * tokens, which left the body on the page. A tag that never closes skips nothing.
 *
 * @param {import("markdown-it/lib/rules_inline/state_inline.mjs").default} state
 * @param {(state: any, silent: boolean) => boolean} parse
 * @param {string} name
 */
function skipBody(state, parse, name) {
    const from = state.pos;
    for (let at = from; at < state.posMax; at++) {
        if (state.src[at] !== "<") continue;
        state.pos = at;
        const tag = parse(state, true) ? state.src.slice(at, state.pos) : "";
        if (tag.startsWith("</") && tagName(tag) === name) return;
    }
    state.pos = from;
}

/**
 * @param {import("markdown-it").default["block"]["ruler"] | import("markdown-it").default["inline"]["ruler"]} ruler
 * @param {"html_block" | "html_inline"} name
 */
function wrap(ruler, name) {
    const rule = ruler.__rules__[ruler.__find__(name)];
    if (!rule) return;
    const parse = rule.fn;

    ruler.at(
        name,
        (state, ...rest) => {
            const from = state.tokens.length;
            const start = state.pos;
            const matched = parse(state, ...rest);
            if (matched && name === "html_inline") {
                const tag = state.src.slice(start, state.pos);
                const opened = tag.startsWith("</") ? "" : tagName(tag);
                if (opened && DROPPED_WITH_BODY.has(opened))
                    skipBody(state, parse, opened);
            }
            for (const token of state.tokens.slice(from)) {
                if (token.type !== name) continue;
                // A block that held nothing but a script leaves nothing, not
                // even its line break.
                const html = sanitizeHtml(token.content);
                token.content = html.trim() ? html : "";
            }
            return matched;
        },
        { alt: rule.alt },
    );
}
