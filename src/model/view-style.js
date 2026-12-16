/**
 * The view property a deployment view opts into a provider style with
 * (ADR 34), and the warnings it earns. Plain JavaScript, so the page's
 * engine and `prepareWorkspace` (`scripts/assets.js`), which the build,
 * `pnpm dev`, edit mode and `renderizr export` all load workspaces through,
 * read the property with this one copy; `view-style.d.ts` types it for the
 * page.
 */

/** The view property a deployment view asks for a provider style with. */
export const STYLE_PROPERTY = "renderizr.style";

/** Every provider style's name, in the order the warnings list them. */
export const PROVIDER_STYLES = Object.freeze([
    "aws",
    "google-cloud",
    "azure",
    "oracle-cloud",
    "kubernetes",
    "openshift",
    "self-hosted",
]);

/** The view collections of a workspace, with the ones that take the property. */
const VIEW_COLLECTIONS = [
    "customViews",
    "systemLandscapeViews",
    "systemContextViews",
    "containerViews",
    "componentViews",
    "dynamicViews",
    "deploymentViews",
    "filteredViews",
    "imageViews",
];

/**
 * The provider styles `value` names, in its order and each once, and the
 * names it gives that no provider style has. `value` is one name or a
 * comma-separated list, with spaces around commas allowed.
 *
 * @param {string | undefined} value
 * @returns {{ names: string[], unknown: string[] }}
 */
export function parseViewStyle(value) {
    const names = [];
    const unknown = [];
    for (const entry of (value ?? "").split(",")) {
        const name = entry.trim();
        if (!name) continue;
        const list = PROVIDER_STYLES.includes(name) ? names : unknown;
        if (!list.includes(name)) list.push(name);
    }
    return { names, unknown };
}

/** `items` joined as prose: `A`, `A and B`, `A, B and C`. */
const prose = (items) =>
    items.length < 2
        ? items.join("")
        : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/**
 * What `renderizr.style` does wrong on each view of `workspace`, one warning
 * per view at most: a name no provider style has, or the property on a view
 * that is not a deployment view. Neither fails the build.
 *
 * @param {{ views?: Record<string, unknown> }} workspace
 * @returns {string[]}
 */
export function viewStyleWarnings(workspace) {
    const warnings = [];
    for (const collection of VIEW_COLLECTIONS) {
        for (const view of workspace.views?.[collection] ?? []) {
            const value = view?.properties?.[STYLE_PROPERTY];
            if (value === undefined) continue;
            const start = `View "${view.key}": ${STYLE_PROPERTY}`;
            if (collection !== "deploymentViews") {
                warnings.push(
                    `${start} applies to deployment views only, so this view ignores it.`,
                );
                continue;
            }
            const { names, unknown } = parseViewStyle(value);
            if (!unknown.length) continue;
            const styles = unknown.length > 1 ? "styles" : "style";
            const quoted = prose(unknown.map((name) => `"${name}"`));
            const draws = names.length
                ? `in ${prose(names)}`
                : "as it would with no provider style";
            warnings.push(
                `${start} names unknown provider ${styles} ${quoted} (valid names: ${prose([...PROVIDER_STYLES])}), so the view draws ${draws}.`,
            );
        }
    }
    return warnings;
}
