/**
 * Whether documentation scopes carry documents. Plain JavaScript, so the page
 * and the build scripts share one copy.
 */

const DOCUMENT_LISTS = Object.freeze(["sections", "decisions"]);

/**
 * @param {{ sections?: unknown[], decisions?: unknown[] } | undefined} documentation
 * @param {readonly ("sections" | "decisions")[]} [lists]
 * @returns {boolean}
 */
export const carries = (documentation, lists = DOCUMENT_LISTS) =>
    lists.some((list) => (documentation?.[list]?.length ?? 0) > 0);

/**
 * @param {object | undefined} workspace
 * @param {readonly ("sections" | "decisions")[]} [lists]
 * @returns {boolean}
 */
export function anyScopeCarries(workspace, lists = DOCUMENT_LISTS) {
    const elements = (workspace?.model?.softwareSystems ?? []).flatMap(
        (system) => [
            system,
            ...(system.containers ?? []).flatMap((container) => [
                container,
                ...(container.components ?? []),
            ]),
        ],
    );
    return [workspace, ...elements].some((documented) =>
        carries(documented?.documentation, lists),
    );
}
