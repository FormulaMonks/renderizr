/**
 * How documentation is addressed, and the documentation scopes that carry it.
 * Plain JavaScript, so the page and `scripts/documentation/` share one copy.
 */

import { carries } from "./carries.js";
import { siblingSlugs, slugOf } from "./slug.js";

/**
 * @param {{ id?: string, filename?: string }} section
 * @returns {string}
 */
export const sectionId = (section) =>
    section.id ?? (section.filename ?? "").replace(/\.md$/, "");

/**
 * The workspace scope (`""`) adds nothing (ADR 30).
 *
 * @param {string} path
 * @param {string} id
 * @returns {string}
 */
export const scopedId = (path, id) => (path ? `${path}/${id}` : id);

/**
 * Keeps a slug path's `/` unencoded, which a query allows and reads better.
 *
 * @param {URLSearchParams | Record<string, string>} params
 * @returns {string}
 */
export const searchOf = (params) =>
    new URLSearchParams(params).toString().replace(/%2F/gi, "/");

const CHILDREN = {
    "Software System": {
        type: "Container",
        of: (element) => element.containers,
    },
    Container: { type: "Component", of: (element) => element.components },
    Component: undefined,
};

/**
 * @param {object} workspace
 */
export function placeElements(workspace) {
    const placed = [];
    const collisions = [];

    const place = (elements, type, above) => {
        const slugs = siblingSlugs(elements.map((element) => element.name));
        const children = elements.map((element, index) => ({
            type,
            element,
            names: [...(above?.names ?? []), String(element.name ?? "")],
            path: above ? `${above.path}/${slugs[index]}` : slugs[index],
            ancestors: above ? [above.path, ...above.ancestors] : [],
        }));

        const bySlug = new Map();
        for (const child of children) {
            const slug = slugOf(child.element.name);
            bySlug.set(slug, [...(bySlug.get(slug) ?? []), child]);
        }
        for (const [slug, siblings] of bySlug)
            if (siblings.length > 1)
                collisions.push({
                    parent: above?.path ?? "",
                    slug,
                    names: siblings.map((sibling) => sibling.names.at(-1)),
                    paths: siblings.map((sibling) => sibling.path),
                });

        const next = CHILDREN[type];
        for (const child of children) {
            placed.push(child);
            const held = next?.of(child.element);
            if (next && Array.isArray(held)) place(held, next.type, child);
        }
    };

    place(workspace.model?.softwareSystems ?? [], "Software System", null);
    return { placed, collisions };
}

/**
 * Siblings that carry nothing still take part in slug suffixes (ADR 30).
 * Scopes hold the element's own lists, not copies, so the build renders them.
 *
 * @param {object} workspace
 */
export function documentationScopes(workspace) {
    const scopes = [];
    const own = workspace.documentation;
    if (carries(own))
        scopes.push({
            type: "Workspace",
            name: workspace.name ?? "",
            elementId: null,
            names: [],
            path: "",
            parent: null,
            depth: 0,
            sections: own?.sections ?? [],
            decisions: own?.decisions ?? [],
            images: own?.images ?? [],
        });

    const depthOf = new Map();
    for (const { type, element, names, path, ancestors } of placeElements(
        workspace,
    ).placed) {
        const documentation = element.documentation;
        if (!carries(documentation)) continue;
        const parent = ancestors.find((above) => depthOf.has(above)) ?? null;
        const depth = parent === null ? 0 : depthOf.get(parent) + 1;
        depthOf.set(path, depth);
        scopes.push({
            type,
            name: names.at(-1),
            elementId: element.id ?? null,
            names,
            path,
            parent,
            depth,
            sections: documentation?.sections ?? [],
            decisions: documentation?.decisions ?? [],
            images: documentation?.images ?? [],
        });
    }
    return scopes;
}
