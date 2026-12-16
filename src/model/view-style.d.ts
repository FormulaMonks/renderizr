/**
 * The types of `view-style.js`, the view property a deployment view opts
 * into a provider style with. The parsing stays plain JavaScript so the
 * build scripts in `scripts/` run the same copy as the page; this file lets
 * the page's TypeScript import it.
 */

/** The view property a deployment view asks for a provider style with. */
export declare const STYLE_PROPERTY: "renderizr.style";

/** Every provider style's name. */
export declare const PROVIDER_STYLES: readonly string[];

/** The provider styles `value` names, in order, and the names no style has. */
export declare function parseViewStyle(value: string | undefined): {
    names: string[];
    unknown: string[];
};

/** What `renderizr.style` does wrong on each view of `workspace`. */
export declare function viewStyleWarnings(workspace: {
    views?: Record<string, unknown>;
}): string[];
