/**
 * Reads and writes start tags in rendered HTML. It runs after the sanitizer, so
 * every tag is well formed; a tag nothing changes stays byte for byte.
 */

import { escapeHtml, unescapeHtml } from "./html-entities.js";

const ATTRIBUTE =
    /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/**
 * `raw` is the text as written, which a tag keeps while the value stays the same.
 *
 * @typedef {{ name: string, value: string | null, raw?: string }} Attribute
 */

/**
 * @param {string} text
 * @returns {Attribute[]}
 */
function parse(text) {
    return [...text.matchAll(ATTRIBUTE)].map((match) => {
        const value = match[2] ?? match[3] ?? match[4];
        return {
            name: match[1].toLowerCase(),
            value: value === undefined ? null : unescapeHtml(value),
            raw: match[0],
        };
    });
}

/** @param {Attribute} attribute */
const write = ({ name, value, raw }) =>
    raw ?? (value === null ? name : `${name}="${escapeHtml(value)}"`);

export class Attributes {
    /** @param {Attribute[]} list */
    constructor(list) {
        this.list = list;
        this.changed = false;
    }

    /** @param {string} name */
    has(name) {
        return this.list.some((attribute) => attribute.name === name);
    }

    /**
     * @param {string} name
     * @returns {string | null | undefined} The value, `null` when bare,
     *   `undefined` when absent.
     */
    get(name) {
        return this.list.find((attribute) => attribute.name === name)?.value;
    }

    /**
     * @param {string} name
     * @param {string | null} value
     */
    set(name, value) {
        const attribute = this.list.find((each) => each.name === name);
        if (attribute?.value === value) return;
        if (attribute) {
            attribute.value = value;
            delete attribute.raw;
        } else {
            this.list.push({ name, value });
        }
        this.changed = true;
    }

    /** @param {string} name */
    remove(name) {
        const kept = this.list.filter((attribute) => attribute.name !== name);
        if (kept.length === this.list.length) return;
        this.list = kept;
        this.changed = true;
    }

    /** @param {string} name */
    addClass(name) {
        const classes = (this.get("class") ?? "").split(/\s+/).filter(Boolean);
        if (!classes.includes(name))
            this.set("class", [...classes, name].join(" "));
    }
}

/**
 * @param {string} text
 */
export const attributesOf = (text) => new Attributes(parse(text));

/**
 * @param {string} tag
 * @param {Attributes} attributes
 * @param {string} [end] What closed the original tag: `>` or `/>`.
 */
export const writeTag = (tag, attributes, end = ">") =>
    `<${tag}${attributes.list.map((attribute) => ` ${write(attribute)}`).join("")}${end}`;

/**
 * `rewrite` changes attributes in place, or returns a string to stand for the
 * tag (`""` drops it).
 *
 * @param {string} html
 * @param {string[]} tags
 * @param {(tag: string, attributes: Attributes) => string | void} rewrite
 * @returns {string}
 */
export function rewriteTags(html, tags, rewrite) {
    const pattern = new RegExp(`<(${tags.join("|")})\\b([^>]*?)(/?)>`, "gi");
    return html.replace(pattern, (whole, name, text, slash) => {
        const tag = name.toLowerCase();
        const attributes = attributesOf(text);
        const replaced = rewrite(tag, attributes);
        if (typeof replaced === "string") return replaced;
        return attributes.changed
            ? writeTag(name, attributes, `${slash}>`)
            : whole;
    });
}
