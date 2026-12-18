/**
 * The hosted themes, published at each release tag on jsDelivr; the build reads
 * the package's copy of one, with no network (ADR 33).
 */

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
    "aws-2026-07-31",
];

const THEMES_DIR = new URL("../themes/", import.meta.url);

/**
 * Only a release tag matches: a branch or a version range moves. GitHub ignores
 * the case of the owner and repository, so this does too.
 */
const HOSTED_THEME =
    /^https:\/\/cdn\.jsdelivr\.net\/gh\/formulamonks\/renderizr@v\d+\.\d+\.\d+\/themes\/([a-z0-9-]+)\.json$/i;

/**
 * Every release tag reads the package's copy: a release only adds tags to a
 * hosted theme, so the copy styles an earlier release's tags the same way.
 */
export function packagedTheme(url) {
    const name = HOSTED_THEME.exec(url)?.[1];
    return name && THEMES.includes(name)
        ? new URL(`${name}.json`, THEMES_DIR).href
        : undefined;
}
