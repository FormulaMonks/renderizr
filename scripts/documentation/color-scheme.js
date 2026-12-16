/**
 * Images that follow the site's color scheme the way GitHub's follow the system's:
 * `#gh-dark-mode-only` fragments and `<picture>` sources for `prefers-color-scheme`.
 */

import { CLASSES } from "../../src/model/documentation-classes.js";
import { attributesOf, rewriteTags, writeTag } from "./html-tags.js";

const FRAGMENT = /#gh-(dark|light)-mode-only$/;
const SCHEME_MEDIA =
    /^\s*\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)\s*$/i;
const PICTURE = /<picture\b([^>]*)>([\s\S]*?)<\/picture>/gi;
const SOURCE = /\s*<source\b([^>]*?)\/?>/gi;

const SCHEME_CLASS = {
    light: CLASSES.schemeLight,
    dark: CLASSES.schemeDark,
};

/** @param {string} text A `<source>`'s attributes. */
const schemeOf = (text) =>
    SCHEME_MEDIA.exec(
        attributesOf(text).get("media") ?? "",
    )?.[1]?.toLowerCase();

const pictureFor = (content, scheme) =>
    content.replace(SOURCE, (source, text) => {
        const asked = schemeOf(text);
        if (!asked) return source;
        if (asked !== scheme) return "";
        return rewriteTags(source, ["source"], (_tag, attributes) => {
            attributes.remove("media");
        });
    });

/**
 * A `media` query reads only the system's scheme, so a scheme `<picture>`
 * splits into one picture per scheme, which the theme toggle can switch.
 *
 * @param {string} html
 * @returns {string}
 */
export function followColorScheme(html) {
    const pictures = html.replace(PICTURE, (whole, text, content) => {
        const sources = [...content.matchAll(SOURCE)];
        if (!sources.some(([, source]) => schemeOf(source))) return whole;
        return ["light", "dark"]
            .map((scheme) => {
                const attributes = attributesOf(text);
                attributes.addClass(SCHEME_CLASS[scheme]);
                return `${writeTag("picture", attributes)}${pictureFor(content, scheme)}</picture>`;
            })
            .join("");
    });

    return rewriteTags(pictures, ["img"], (_tag, attributes) => {
        const src = attributes.get("src");
        const scheme = src ? FRAGMENT.exec(src) : null;
        if (!scheme || !src) return;
        attributes.set("src", src.slice(0, scheme.index));
        attributes.addClass(SCHEME_CLASS[scheme[1]]);
    });
}

/** @param {import("markdown-it").default} md */
export function colorSchemeImages(md) {
    const render = md.renderer.render;
    md.renderer.render = function (tokens, options, env) {
        return followColorScheme(render.call(this, tokens, options, env));
    };
}

/** @param {import("./asciidoc.js").AsciiDoc} asciidoc */
export function asciiDocColorSchemeImages(asciidoc) {
    asciidoc.converter(
        (Base) =>
            class extends Base {
                async convert_embedded(node) {
                    return followColorScheme(
                        await super.convert_embedded(node),
                    );
                }
            },
    );
}
