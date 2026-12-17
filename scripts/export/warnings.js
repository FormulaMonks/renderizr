/**
 * What `renderizr export` could not draw as asked (ADR 32), read from the SVG
 * so it sees what the PNG draws. Only a failed font fetch fails the run.
 */

// `escapeXml` writes HTML's own entities, so the build's decoder reads them.
import { unescapeHtml } from "../documentation/html-entities.js";

/* -------------------------------------------------------------- drawn text */

/** Only `<text>` draws: the `<title>` and the `<style>` draw nothing. */
export const drawnText = (svg) =>
    [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)]
        .map(([, content]) => unescapeHtml(withoutTags(content)))
        .join("\n");

/** Repeats, so a tag nested in a broken one (`<sc<b>ript>`) goes too. */
function withoutTags(markup) {
    let text = markup;
    for (;;) {
        const stripped = text.replace(/<[^<>]*>/g, "");
        if (stripped === text) return text;
        text = stripped;
    }
}

/* ---------------------------------------------------------------- families */

const familyNames = (list) =>
    list
        .split(",")
        .map((name) => name.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);

const STAND_IN_FOR = ["helvetica", "arial", "sans-serif"];

/** While Arimo stands in, the fallback stack's families load too. */
export function unloadableFamilies(svg, { family, standIn }) {
    const loadable = new Set([
        family.toLowerCase(),
        ...(standIn ? STAND_IN_FOR : []),
    ]);
    const named = [...svg.matchAll(/\sfont-family="([^"]*)"/g)]
        .map(([, list]) => familyNames(unescapeHtml(list))[0])
        .filter((name) => name && !loadable.has(name.toLowerCase()));
    return [...new Set(named)];
}

/* ----------------------------------------------------------------- subsets */

const rangePairs = (range) =>
    range.split(",").map((part) => {
        const [low, high] = part.trim().replace(/^U\+/i, "").split("-");
        return high
            ? [Number.parseInt(low, 16), Number.parseInt(high, 16)]
            : [
                  Number.parseInt(low.replace(/\?/g, "0"), 16),
                  Number.parseInt(low.replace(/\?/g, "F"), 16),
              ];
    });

/**
 * Skips the run's own `subsets`, whose faces lack the characters already.
 * `ranges` holds null for a subset that declares no `unicode-range`.
 */
export function subsetsCovering(characters, ranges, subsets) {
    const others = Object.entries(ranges)
        .filter(([subset, range]) => range && !subsets.includes(subset))
        .map(([subset, range]) => ({ subset, pairs: rangePairs(range) }));
    const found = new Set();
    const uncovered = [];
    for (const character of characters) {
        const point = character.codePointAt(0);
        const holding = others.filter(({ pairs }) =>
            pairs.some(([low, high]) => point >= low && point <= high),
        );
        if (holding.length) found.add(holding[0].subset);
        else uncovered.push(character);
    }
    return {
        subsets: others.map(({ subset }) => subset).filter((s) => found.has(s)),
        uncovered,
    };
}

/* ---------------------------------------------------------------- messages */

const shown = (character) =>
    /^[\p{M}\p{C}\p{Z}]$/u.test(character)
        ? `U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`
        : character;

const listed = (characters) => characters.map(shown).join(" ");

export const prose = (items) =>
    items.length < 2
        ? items.join("")
        : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const viewOf = ({ view, workspace }) =>
    `warning: view ${view}${workspace ? ` of ${workspace}` : ""}:`;

export function glyphWarning({
    view,
    workspace,
    family,
    missing,
    ranges,
    subsets,
}) {
    const covering = subsetsCovering(missing, ranges, subsets);
    const flag = `--font-subsets ${[...subsets, ...covering.subsets].join(",")}`;
    const head = `${viewOf({ view, workspace })} ${family} has no glyph for ${listed(missing)}, which draw in a system font.`;
    if (!covering.subsets.length)
        return `${head} Choose a family that has them with --font <family>.`;
    if (!covering.uncovered.length) return `${head} Add ${flag} to fetch them.`;
    const fetched = missing.filter((c) => !covering.uncovered.includes(c));
    return `${head} Add ${flag} to fetch ${listed(fetched)}, and choose a family that has ${listed(covering.uncovered)} with --font <family>.`;
}

export const familyWarning = ({ view, workspace, family, families }) =>
    `${viewOf({ view, workspace })} the export cannot load ${prose(families)}, so the text measures and draws in ${family}.`;

/* ----------------------------------------------------------------- offline */

/** Null for any error but an unreachable Google Fonts. */
export function offlineError(font, error, { standIn }) {
    if (!(error instanceof TypeError) || error.message !== "fetch failed")
        return null;
    const reason = error.cause?.code ?? error.cause?.message ?? error.message;
    const what = standIn
        ? `measures the text in ${font.family} when no font is set, and fetches it from Google Fonts`
        : `fetches the font ${font.family} from Google Fonts`;
    return new Error(
        `renderizr export ${what}, and could not reach it (${reason}). Connect to the network and run it again.`,
        { cause: error },
    );
}
