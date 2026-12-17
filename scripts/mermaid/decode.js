/**
 * Finds the Mermaid source in the Mermaid server URL Structurizr's `mermaid`
 * keyword writes (spec: Which image views draw).
 */

import { inflateSync } from "node:zlib";

/**
 * Matches `IMAGE_FIELDS` in `scripts/assets.js` and
 * `src/model/resolve-view.ts`.
 */
export const CONTENT_FIELDS = ["content", "contentLight", "contentDark"];

const TEMPLATE_START = '{ "code":"';
const TEMPLATE_END = '", "mermaid":{"theme":"default"}}';

function text(bytes) {
    const decoded = bytes.toString("utf8");
    return decoded.trim() && !decoded.includes("�") ? decoded : null;
}

/** Structurizr escapes only newlines and quotes: not always JSON. */
function fromTemplate(json) {
    if (json.startsWith(TEMPLATE_START) && json.endsWith(TEMPLATE_END)) {
        return json
            .slice(TEMPLATE_START.length, -TEMPLATE_END.length)
            .replace(/\\(n|")/g, (__, c) => (c === "n" ? "\n" : '"'));
    }
    try {
        const { code } = JSON.parse(json);
        return typeof code === "string" && code.trim() ? code : null;
    } catch {
        return null;
    }
}

/** `null` for a Mermaid URL with no source; `undefined` for a picture. */
export function decodeMermaid(value, mermaidUrl) {
    if (typeof value !== "string" || typeof mermaidUrl !== "string")
        return undefined;
    const base = mermaidUrl.trim().replace(/\/+$/, "");
    if (!base) return undefined;
    const prefix = [`${base}/svg/`, `${base}/img/`].find((p) =>
        value.startsWith(p),
    );
    if (!prefix) return undefined;
    const encoded = value.slice(prefix.length).split(/[?#]/)[0];
    if (!encoded) return null;
    if (!encoded.startsWith("pako:")) {
        return text(Buffer.from(encoded, "base64url"));
    }
    try {
        const json = text(
            inflateSync(
                Buffer.from(encoded.slice("pako:".length), "base64url"),
            ),
        );
        return json === null ? null : fromTemplate(json);
    } catch {
        return null;
    }
}
