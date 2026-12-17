/**
 * highlight.js with every language plus Structurizr DSL. Every highlight.js theme
 * fixes one color scheme, so `markdown-renderer.module.css` holds the token colors.
 */

import hljs from "highlight.js";
import structurizr from "./structurizr.js";

let highlighter = null;

/**
 * Registers the languages on first use, so importing the module registers nothing.
 *
 * @returns {import("highlight.js").HLJSApi}
 */
function instance() {
    if (highlighter) return highlighter;
    highlighter = hljs.newInstance();
    for (const name of hljs.listLanguages()) {
        const language = hljs.getLanguage(name);
        if (language?.rawDefinition) {
            highlighter.registerLanguage(name, language.rawDefinition);
        }
    }
    highlighter.registerLanguage("structurizr", structurizr);
    return highlighter;
}

/**
 * `""` lets markdown-it escape the code itself, so a missing or unknown language
 * stays plain.
 *
 * @param {string} code
 * @param {string} [language]
 * @returns {string}
 */
export function highlight(code, language) {
    if (!language) return "";
    const highlighter = instance();
    if (highlighter.getLanguage(language)) {
        try {
            return highlighter.highlight(code, { language }).value;
        } catch {}
    }
    return "";
}
