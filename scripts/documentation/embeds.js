/**
 * Embedded views (spec #342) in every form Structurizr reads, shown as diagram
 * cards. Keys come from the workspace that holds the section.
 */

import { viewTitle } from "../../src/model/view-titles.js";
import { decodeAddress } from "./addresses.js";
import { CLASSES } from "../../src/model/documentation-classes.js";
import { diagramCard, diagramNote, viewAddress } from "./diagram-card.js";
import { escapeHtml } from "./html-entities.js";
import { unwrapLoneToken } from "./paragraphs.js";

/**
 * The card or note an image source embeds, as HTML, or `undefined` for an
 * ordinary image.
 *
 * @typedef {(src: string) => string | undefined} EmbedResolver
 */

/** The type `WorkspaceModel` gives each collection's views. */
const VIEW_COLLECTIONS = Object.freeze([
    ["customViews", "Custom"],
    ["systemLandscapeViews", "SystemLandscape"],
    ["systemContextViews", "SystemContext"],
    ["containerViews", "Container"],
    ["componentViews", "Component"],
    ["dynamicViews", "Dynamic"],
    ["deploymentViews", "Deployment"],
    ["filteredViews", "Filtered"],
    ["imageViews", "Image"],
]);

const TYPE_NAMES = Object.freeze({
    Custom: "Custom view",
    SystemLandscape: "System landscape view",
    SystemContext: "System context view",
    Container: "Container view",
    Component: "Component view",
    Dynamic: "Dynamic view",
    Deployment: "Deployment view",
    Filtered: "Filtered view",
    Image: "Image view",
    Mermaid: "Mermaid diagram",
});

const EMBED = "embed:";

const SCHEME_FRAGMENT = /#gh-(dark|light)-mode-only$/;

const SCHEME_CLASS = { light: CLASSES.schemeLight, dark: CLASSES.schemeDark };

const PUBLISHED_PNG =
    /^https?:\/\/[^?#]*\/(?:workspace|share)\/(\d+)(?:\/[0-9a-f-]+)?\/images\/([^/?#]+)\.png(?:[?#].*)?$/i;

/**
 * Structurizr reads `{type=…}` and `{perspective=…}` only when no view has the
 * whole string as its key, and a published PNG only from the same workspace.
 *
 * @param {string} src
 * @param {{ keys: ReadonlySet<string>, id: unknown }} workspace
 * @returns {{ key: string, perspective: string | null } | null}
 */
export function embedOf(src, { keys, id }) {
    if (src.startsWith(EMBED)) {
        const raw = decodeAddress(src.slice(EMBED.length));
        const braces = raw.match(/^(.*?)\{(.*)\}$/);
        if (keys.has(raw) || !braces) return { key: raw, perspective: null };
        const parameters = new Map(
            braces[2]
                .split(",")
                .map((pair) => pair.split("=").map((part) => part.trim())),
        );
        return {
            key: braces[1],
            perspective: parameters.get("perspective") || null,
        };
    }

    const png = src.match(PUBLISHED_PNG);
    if (png && id !== null && id !== undefined && String(id) === png[1]) {
        return { key: decodeAddress(png[2]), perspective: null };
    }
    return null;
}

/**
 * @param {object} workspace
 * @returns {EmbedResolver}
 */
export function createEmbedResolver(workspace) {
    /** @type {Map<string, any>} */
    const views = new Map();
    for (const [collection, type] of VIEW_COLLECTIONS) {
        for (const view of workspace.views?.[collection] ?? []) {
            views.set(view.key, {
                ...view,
                type: type === "Image" && view.mermaid ? "Mermaid" : type,
            });
        }
    }

    /** @type {Map<string, { name?: string, type: string, parentId?: string }>} */
    const elements = new Map();
    const model = workspace.model ?? {};
    const add = (element, type, parentId) =>
        elements.set(element.id, { name: element.name, type, parentId });
    for (const person of model.people ?? []) add(person, "Person");
    for (const element of model.customElements ?? []) add(element, "Custom");
    for (const system of model.softwareSystems ?? []) {
        add(system, "SoftwareSystem");
        for (const container of system.containers ?? []) {
            add(container, "Container", system.id);
            for (const component of container.components ?? [])
                add(component, "Component", container.id);
        }
    }

    const lookups = {
        element: (id) => elements.get(id),
        view: (key) => views.get(key),
        enterprise: model.enterprise,
    };
    const keys = new Set(views.keys());

    return (src) => {
        const scheme = SCHEME_FRAGMENT.exec(src);
        const embed = embedOf(scheme ? src.slice(0, scheme.index) : src, {
            keys,
            id: workspace.id,
        });
        if (!embed) return;
        const html = embedHtml(embed);
        return scheme ? inScheme(html, SCHEME_CLASS[scheme[1]]) : html;
    };

    function embedHtml(embed) {
        const view = views.get(embed.key);
        if (!view) {
            return diagramNote(
                `This workspace has no view with the key <code>${escapeHtml(embed.key)}</code>.`,
            );
        }

        const base =
            view.type === "Filtered" ? views.get(view.baseViewKey) : view;
        return diagramCard({
            type: TYPE_NAMES[base?.type ?? view.type] ?? "View",
            title: headerTitle(viewTitle(view, lookups)) || view.key,
            address: viewAddress(view.key, { perspective: embed.perspective }),
        });
    }
}

const inScheme = (html, className) =>
    html.replace(/^(<\w+ class="[^"]*)"/, `$1 ${className}"`);

/** `[System Context] Internet Banking` shows the rest, or the kind alone. */
function headerTitle(title) {
    const match = title.match(/^\[([^\]]+)\]\s*(.*)$/);
    return match ? match[2].trim() || match[1] : title;
}

/** @param {import("markdown-it").default} md */
export function embeddedViews(md) {
    md.core.ruler.push("doc_embeds", (state) => {
        /** @type {EmbedResolver | undefined} */
        const resolve = state.env?.resolveEmbed;
        if (resolve) standInForImages(state, (src) => resolve(src));
    });
}

/**
 * @param {any} state markdown-it's core state.
 * @param {(src: string, index: number) => string | undefined} resolve
 */
export function standInForImages(state, resolve) {
    state.tokens.forEach((block, index) => {
        const children = block.children;
        if (block.type !== "inline" || !children) return;

        let cards = 0;
        children.forEach((token, at) => {
            if (token.type !== "image") return;
            const html = resolve(String(token.attrGet("src") ?? ""), index);
            if (html === undefined) return;
            const card = new state.Token("html_inline", "", 0);
            card.content = html;
            card.meta = { diagramCard: true };
            children[at] = card;
            cards++;
        });
        if (cards)
            unwrapLoneToken(state, index, (token) => token.meta?.diagramCard);
    });
}

/** @param {import("./asciidoc.js").AsciiDoc} asciidoc */
export function embeddedViewsInAsciiDoc(asciidoc) {
    asciidoc.converter(
        (Base) =>
            class extends Base {
                async convert_image(node) {
                    const html = this.env.resolveEmbed?.(
                        String(node.getAttribute("target") ?? ""),
                    );
                    return html ?? super.convert_image(node);
                }

                async convert_inline_image(node) {
                    const html =
                        (node.type || "image") === "image"
                            ? this.env.resolveEmbed?.(String(node.target ?? ""))
                            : undefined;
                    return html ?? super.convert_inline_image(node);
                }
            },
    );
}
