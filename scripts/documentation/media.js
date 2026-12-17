/**
 * Images and video in the author's raw HTML, the way GitHub shows them: paths
 * resolve to the embedded copy, and every `<video>` gets `controls`.
 */

import { escapeHtml } from "./html-entities.js";
import { rewriteTags } from "./html-tags.js";
/**
 * @param {string} srcset
 * @param {import("./images.js").ImageResolver} resolve
 */
const resolveSrcset = (srcset, resolve) =>
    srcset
        .split(/,\s+/)
        .map((candidate) => {
            const [address, ...descriptors] = candidate.trim().split(/\s+/);
            return [resolve(address) ?? address, ...descriptors].join(" ");
        })
        .join(", ");

/**
 * @param {string} html
 * @param {import("./images.js").ImageResolver | null | undefined} resolveImage
 * @returns {string}
 */
export function resolveMedia(html, resolveImage) {
    return rewriteTags(html, ["img", "source", "video"], (tag, attributes) => {
        if (resolveImage) {
            for (const name of ["src", "poster"]) {
                const value = attributes.get(name);
                const resolved = value ? resolveImage(value) : undefined;
                if (resolved !== undefined) attributes.set(name, resolved);
            }
            const srcset = attributes.get("srcset");
            if (srcset)
                attributes.set("srcset", resolveSrcset(srcset, resolveImage));
        }
        if (tag === "video" && !attributes.has("controls"))
            attributes.set("controls", null);
    });
}

/** @param {import("markdown-it").default} md */
export function htmlMedia(md) {
    const render = md.renderer.render;
    md.renderer.render = function (tokens, options, env) {
        return resolveMedia(
            render.call(this, tokens, options, env),
            env?.resolveImage,
        );
    };
}

/** A YouTube or Vimeo video becomes a link, since the page loads no frame. */
const VIDEO_SITES = {
    youtube: (target) =>
        `https://www.youtube.com/watch?v=${encodeURIComponent(target.split("/")[0])}`,
    vimeo: (target) => `https://vimeo.com/${target}`,
};

/** @param {import("./asciidoc.js").AsciiDoc} asciidoc */
export function asciiDocMedia(asciidoc) {
    asciidoc.converter(
        (Base) =>
            class extends Base {
                async convert_embedded(node) {
                    return resolveMedia(
                        await super.convert_embedded(node),
                        this.env.resolveImage,
                    );
                }

                async convert_video(node) {
                    const poster = String(node.getAttribute("poster") ?? "");
                    const site = VIDEO_SITES[poster];
                    if (site) {
                        const url = escapeHtml(
                            site(String(node.getAttribute("target") ?? "")),
                        );
                        const title = node.hasTitle()
                            ? `<div class="title">${node.title}</div>\n`
                            : "";
                        const id = node.id != null ? ` id="${node.id}"` : "";
                        return `${title}<p${id}><a href="${url}">${url}</a></p>`;
                    }
                    const resolved = poster
                        ? this.env.resolveImage?.(poster)
                        : undefined;
                    if (resolved !== undefined)
                        node.setAttribute("poster", resolved);
                    return super.convert_video(node);
                }
            },
    );
}
