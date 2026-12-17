/**
 * Chooses branding from the flags, then the workspace's read-only `renderizr.*`
 * properties (ADR 16), then the landscape scoped workspace's (ADR 26).
 */
import { dirname, relative, resolve, sep } from "node:path";
import { isDataUri, isUrl, loadFont, loadLogo } from "./assets.js";

export const BRANDING_PROPERTIES = {
    logo: "renderizr.logo",
    logoAlt: "renderizr.logoAlt",
    logoHref: "renderizr.logoHref",
    font: "renderizr.font",
    primaryColor: "renderizr.primaryColor",
};

export const NO_BRANDING_FLAGS = Object.freeze({
    logo: null,
    logoAlt: null,
    logoHref: null,
    font: null,
    fontWeights: ["400", "700"],
    fontSubsets: ["latin"],
    fontItalic: false,
    primaryColor: null,
});

/* ------------------------------------------------------------- values */

/** Anything but one CSS color could close the rule the page sets it in. */
export function isCssColor(value) {
    return (
        /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value) ||
        /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\([\w\s.,%/+-]+\)$/i.test(
            value,
        ) ||
        /^[a-z]+$/i.test(value)
    );
}

export const colorError = (value, name = "--primary-color") =>
    value === undefined || value === null || isCssColor(value)
        ? null
        : `${name} takes a CSS color, such as "#e4572e" or "rgb(228 87 46)"; got "${value}".`;

export function brandingProperties(workspace) {
    const properties = workspace?.properties ?? {};
    return Object.fromEntries(
        Object.entries(BRANDING_PROPERTIES).map(([key, property]) => {
            const value = properties[property];
            return [key, typeof value === "string" && value ? value : null];
        }),
    );
}

const workspaceLogo = (value, source, cwd) => {
    if (isUrl(value) || isDataUri(value)) return value;
    if (isUrl(source)) return new URL(value, source).href;
    return resolve(dirname(resolve(cwd, source)), value);
};

const flagLogo = (value, cwd) =>
    isUrl(value) || isDataUri(value) ? value : resolve(cwd, value);

/* ------------------------------------------------------------ choosing */

/** A value from a workspace is checked, and its errors name the property and its file. */
const isFromWorkspace = (origin) =>
    origin === "workspace" || origin === "landscape";

/** @typedef {"flag" | "workspace" | "landscape" | null} BrandingOrigin */

/** `landscape`, `{ workspace, source }`, is set only for another workspace of a set (ADR 26). */
export function chooseBranding({
    flags,
    workspace,
    source,
    landscape = null,
    cwd = process.cwd(),
}) {
    const own = brandingProperties(workspace);
    const inherited = brandingProperties(landscape?.workspace);
    /** @returns {BrandingOrigin} */
    const from = (key) =>
        flags[key] !== null && flags[key] !== undefined
            ? "flag"
            : own[key] !== null
              ? "workspace"
              : landscape && inherited[key] !== null
                ? "landscape"
                : null;
    const values = { flag: flags, workspace: own, landscape: inherited };
    const pick = (key) => values[from(key)]?.[key] ?? null;
    const sourceOf = (key) =>
        from(key) === "landscape" ? landscape.source : source;
    if (isFromWorkspace(from("primaryColor"))) {
        const wrong = colorError(
            pick("primaryColor"),
            `${BRANDING_PROPERTIES.primaryColor} in ${sourceOf("primaryColor")}`,
        );
        if (wrong) throw new Error(wrong);
    }

    const origin = {
        logo: from("logo"),
        font: from("font"),
        primaryColor: from("primaryColor"),
    };
    const logoSource =
        origin.logo === "flag"
            ? flags.logo
            : origin.logo
              ? workspaceLogo(pick("logo"), sourceOf("logo"), cwd)
              : null;

    return {
        logo: logoSource
            ? {
                  source: logoSource,
                  alt: pick("logoAlt") ?? "",
                  href: pick("logoHref"),
              }
            : null,
        font: origin.font
            ? {
                  family: pick("font"),
                  weights: flags.fontWeights,
                  subsets: flags.fontSubsets,
                  italic: flags.fontItalic,
              }
            : null,
        primaryColor: pick("primaryColor"),
        origin,
        sources: { logo: sourceOf("logo"), font: sourceOf("font") },
    };
}

const naming = (loading, property, source) =>
    loading.catch((error) => {
        throw new Error(`${property} in ${source}: ${error.message}`);
    });

const namingWhenSet = (loading, key, { origin, sources }) =>
    isFromWorkspace(origin[key])
        ? naming(loading, BRANDING_PROPERTIES[key], sources[key])
        : loading;

const loadChosenLogo = (chosen) =>
    namingWhenSet(loadLogo(chosen.logo), "logo", chosen);

/** Loads a font once per run, however many workspaces of a set take it. */
const loadChosenFont = (chosen, fonts, cwd) => {
    const key = JSON.stringify(chosen.font);
    if (!fonts.has(key)) fonts.set(key, loadFont(chosen.font, { cwd }));
    return namingWhenSet(fonts.get(key), "font", chosen);
};

/** `brandsSet` marks a set's landscape scoped workspace, whose properties brand the whole set. */
export async function loadBranding({
    flags,
    workspace,
    source,
    landscape = null,
    brandsSet = false,
    cwd = process.cwd(),
    fonts = new Map(),
}) {
    const chosen = chooseBranding({ flags, workspace, source, landscape, cwd });
    const [logo, font] = await Promise.all([
        loadChosenLogo(chosen),
        loadChosenFont(chosen, fonts, cwd),
    ]);
    return {
        logo,
        font,
        primaryColor: chosen.primaryColor,
        notices: brandingNotices({
            flags,
            workspace,
            source,
            landscape,
            brandsSet,
            cwd,
        }),
    };
}

export async function loadSetBranding({ flags, set, cwd = process.cwd() }) {
    const fonts = new Map();
    const [landscape, ...workspaces] = await Promise.all([
        loadBranding({
            flags,
            workspace: set.landscape.workspace,
            source: set.landscape.source,
            brandsSet: set.workspaces.length > 0,
            cwd,
            fonts,
        }),
        ...set.workspaces.map((member) =>
            loadBranding({
                flags,
                workspace: member.workspace,
                source: member.source,
                landscape: set.landscape,
                cwd,
                fonts,
            }),
        ),
    ]);
    return { landscape, workspaces };
}

export function writeBrandingNotices(branding, output) {
    for (const { notices } of [branding.landscape, ...branding.workspaces])
        for (const notice of notices) output.write(`${notice}\n`);
}

/** Edit mode's check of a reloaded workspace: fails as `loadBranding` would, without fetching the font. */
export async function checkBranding({
    flags,
    workspace,
    source,
    cwd = process.cwd(),
}) {
    const chosen = chooseBranding({ flags, workspace, source, cwd });
    if (chosen.origin.logo === "workspace") await loadChosenLogo(chosen);
}

/* ------------------------------------------------------- edit reloads */

/** What a restart of edit mode would change. */
export function brandingChanges(start, workspace, flags) {
    const now = brandingProperties(workspace);
    return Object.keys(BRANDING_PROPERTIES)
        .filter(
            (key) =>
                (flags[key] === null || flags[key] === undefined) &&
                (start?.[key] ?? null) !== now[key],
        )
        .map((key) => BRANDING_PROPERTIES[key]);
}

/* ------------------------------------------------------------- notices */

const besideWorkspace = (path, source, cwd) =>
    relative(dirname(resolve(cwd, source)), path)
        .split(sep)
        .join("/");

/** A `properties` block for the flags that differ, for the author to paste in once. */
function brandingHint({ flags, workspace, source, brandsSet, cwd }) {
    const properties = brandingProperties(workspace);
    const lines = [];
    let localLogo = false;
    for (const key of Object.keys(BRANDING_PROPERTIES)) {
        const value = flags[key];
        if (value === null || value === undefined) continue;
        let printed = value;
        if (key === "logo") {
            const location = flagLogo(value, cwd);
            if (
                properties.logo !== null &&
                workspaceLogo(properties.logo, source, cwd) === location
            )
                continue;
            if (isUrl(location) || isDataUri(location)) printed = location;
            else if (isUrl(source)) {
                localLogo = true;
                continue;
            } else printed = besideWorkspace(location, source, cwd);
        } else if (properties[key] === value) continue;
        lines.push(
            `        ${JSON.stringify(BRANDING_PROPERTIES[key])} ${JSON.stringify(printed)}`,
        );
    }
    const hint = lines.length
        ? [
              "To keep these branding flags without passing them, add them to the workspace's properties:",
              "",
              "    properties {",
              ...lines,
              "    }",
          ]
        : [];
    if (lines.length && brandsSet)
        hint.push(
            "",
            `${source} is the landscape scoped workspace: set there, they brand every workspace of the set that sets no value of its own.`,
        );
    if (localLogo)
        hint.push(
            ...(lines.length ? [""] : []),
            `Renderizr can't keep --logo in the workspace: it names a local file, which a workspace read from a URL can't reach.`,
        );
    if (!hint.length) return null;
    return hint.join("\n");
}

/** A set prints the hint once, for its landscape scoped workspace. */
export function brandingNotices({
    flags,
    workspace,
    source,
    landscape = null,
    brandsSet = false,
    cwd = process.cwd(),
}) {
    const notices = [];
    const block = workspace?.views?.configuration?.branding ?? {};
    const properties = brandingProperties(workspace);
    if (
        (block.logo && properties.logo === null) ||
        (block.font && properties.font === null)
    )
        notices.push(
            `Renderizr skips the branding block in ${source}: it reads the ${BRANDING_PROPERTIES.logo} and ${BRANDING_PROPERTIES.font} workspace properties instead.`,
        );
    const hint = landscape
        ? null
        : brandingHint({ flags, workspace, source, brandsSet, cwd });
    if (hint) notices.push(hint);
    return notices;
}
