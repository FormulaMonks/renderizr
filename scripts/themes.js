/**
 * The hosted themes: the Structurizr themes Renderizr keeps in `themes/` and
 * publishes at each release tag on jsDelivr. A workspace names one by its
 * URL, so Structurizr opens the workspace too, and the build reads the copy
 * in the package for it, with no network. ADR 33 sets the rules.
 */

/** The hosted themes, by file name without `.json`. */
export const THEMES = [
    "default",
    "shapes",
    "status",
    "red",
    "yellow",
    "green",
    "purple",
    "orange",
    "magenta",
    "gray",
    "openshift",
    "self-hosted",
];

/** The folder in the package that holds the hosted themes. */
const THEMES_DIR = new URL("../themes/", import.meta.url);

/**
 * A hosted theme's URL: `themes/<name>.json` in this repository at a release
 * tag (`v3.5.0`), served by jsDelivr. A release tag never moves, and a branch
 * or a version range does, so only a release tag matches. GitHub ignores the
 * case of the owner and repository, so this does too.
 */
const HOSTED_THEME =
    /^https:\/\/cdn\.jsdelivr\.net\/gh\/formulamonks\/renderizr@v\d+\.\d+\.\d+\/themes\/([a-z0-9-]+)\.json$/i;

/**
 * The `file:` URL of the package's copy of the hosted theme at `url`;
 * `undefined` for any other theme, which the build downloads.
 *
 * Every release tag reads the copy in the package. A release only adds
 * element and relationship tags to a hosted theme, so the copy styles every
 * tag an earlier release's copy styles, the same way.
 */
export function packagedTheme(url) {
    const name = HOSTED_THEME.exec(url)?.[1];
    return name && THEMES.includes(name)
        ? new URL(`${name}.json`, THEMES_DIR).href
        : undefined;
}
