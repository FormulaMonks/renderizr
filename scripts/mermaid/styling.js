/**
 * The build's half of a Mermaid diagram's styling (spec: Styling), derived
 * with Mermaid's own theme code so the page carries none of it.
 */

import { themes } from "./parser.js";

export const NODE_CSS = new Set([
    "fill",
    "stroke",
    "stroke-width",
    "stroke-dasharray",
    "color",
    "font-size",
    "font-weight",
    "font-family",
]);

export const EDGE_CSS = new Set([
    "stroke",
    "stroke-width",
    "stroke-dasharray",
    "color",
]);

/** The attribute rows' colors are for ERDs, which share the palette. */
export const THEME_VARIABLES = new Set([
    "primaryColor",
    "primaryBorderColor",
    "primaryTextColor",
    "lineColor",
    "edgeLabelBackground",
    "clusterBkg",
    "clusterBorder",
    "attributeBackgroundColorOdd",
    "attributeBackgroundColorEven",
    "rowOdd",
    "rowEven",
    "fontSize",
    "fontFamily",
    // Mermaid's own switch between its light and dark derivations.
    "darkMode",
]);

const DARK_THEMES = new Set([
    "dark",
    "neo-dark",
    "redux-dark",
    "redux-dark-color",
]);

const DEFAULT_THEME = "default";

/**
 * Mermaid splits on commas and keeps the backslash of an escaped one
 * (`9\,5`). Mirrors `parseCss` in `src/model/mermaid-styles.ts`.
 */
function joinEscaped(declarations) {
    const joined = [];
    let pending;
    for (const declaration of declarations ?? []) {
        const piece = String(declaration);
        const whole = pending === undefined ? piece : `${pending},${piece}`;
        if (whole.endsWith("\\")) pending = whole.slice(0, -1);
        else {
            joined.push(whole);
            pending = undefined;
        }
    }
    if (pending !== undefined) joined.push(pending);
    return joined;
}

const propertiesOf = (declarations) =>
    joinEscaped(declarations)
        .filter((declaration) => declaration.includes(":"))
        .map((declaration) => declaration.split(":")[0].trim())
        .filter(Boolean);

export function checkCss(declarations, honored, ignored) {
    for (const property of propertiesOf(declarations))
        if (!honored.has(property)) ignored.add(property);
}

/** Structurizr's export writes `fill:none` on every link. */
export function checkEdgeCss(declarations, ignored) {
    checkCss(
        (declarations ?? []).filter(
            (d) => !/^\s*fill\s*:\s*(none|transparent)\s*$/i.test(d),
        ),
        EDGE_CSS,
        ignored,
    );
}

function pixels(value) {
    if (typeof value === "number") return value > 0 ? value : undefined;
    const match = /^\s*(\d+(?:\.\d+)?)\s*(px)?\s*$/.exec(String(value ?? ""));
    return match ? Number(match[1]) : undefined;
}

export const SEQUENCE_COLORS = [
    "actorBkg",
    "actorBorder",
    "actorTextColor",
    "actorLineColor",
    "signalColor",
    "signalTextColor",
    "noteBkgColor",
    "noteBorderColor",
    "noteTextColor",
    "labelBoxBkgColor",
    "labelBoxBorderColor",
    "labelTextColor",
    "loopTextColor",
    "activationBkgColor",
    "activationBorderColor",
    "sequenceNumberColor",
    "rectBkgColor",
];

const SEQUENCE_VARIABLES = new Set([
    ...SEQUENCE_COLORS,
    "primaryColor",
    "primaryBorderColor",
    "primaryTextColor",
    "fontSize",
    "fontFamily",
    "darkMode",
]);

const COLOR_THEMES = new Set(["redux-color", "redux-dark-color"]);

/** `undefined` for a source that sets no `theme` and no `themeVariables`. */
function readTheme(config, honoredList, ignored) {
    const { theme, themeVariables } = config;
    const named = typeof theme === "string" && Object.hasOwn(themes, theme);
    if (theme !== undefined && !named) ignored.add(`theme "${theme}"`);
    const set =
        themeVariables && typeof themeVariables === "object"
            ? themeVariables
            : {};
    const honored = {};
    for (const [name, value] of Object.entries(set)) {
        if (honoredList.has(name)) honored[name] = value;
        else ignored.add(name);
    }
    if (config.look !== undefined && config.look !== "classic")
        ignored.add("look");
    if (
        config.htmlLabels !== undefined ||
        config.flowchart?.htmlLabels !== undefined
    )
        ignored.add("htmlLabels");
    if (config.layout === "elk") ignored.add("layout: elk");
    if (config.elk && typeof config.elk === "object")
        for (const key of Object.keys(config.elk)) ignored.add(`elk.${key}`);

    if (theme === undefined && themeVariables === undefined) return undefined;
    const name = named ? theme : DEFAULT_THEME;
    let v;
    try {
        v = themes[name].getThemeVariables(honored);
    } catch {
        // An unreadable color is cosmetic: draw the silent look and warn.
        ignored.add("theme colors");
        return undefined;
    }
    const fontSize = pixels(honored.fontSize);
    const fontFamily =
        typeof honored.fontFamily === "string" && honored.fontFamily.trim()
            ? honored.fontFamily.trim()
            : undefined;
    return {
        name,
        honored,
        v,
        dark: DARK_THEMES.has(name) || v.darkMode === true,
        font: {
            ...(fontSize !== undefined && { fontSize }),
            ...(fontFamily !== undefined && { fontFamily }),
        },
    };
}

export function readPalette(config, ignored) {
    const theme = readTheme(config, THEME_VARIABLES, ignored);
    if (!theme) return undefined;
    const { honored, v } = theme;
    // An ERD's rows take a tint of the entity's fill unless the source sets
    // their colors: `rowOdd` and `rowEven`, or their older names.
    const odd = honored.rowOdd ?? honored.attributeBackgroundColorOdd;
    const even = honored.rowEven ?? honored.attributeBackgroundColorEven;
    return {
        dark: theme.dark,
        node: {
            background: v.mainBkg,
            stroke: v.nodeBorder,
            // A `primaryTextColor` the source sets is what it asks for.
            color: honored.primaryTextColor ?? v.nodeTextColor ?? v.textColor,
        },
        edge: {
            color: v.lineColor,
            labelColor: v.textColor,
            labelBackground: v.edgeLabelBackground,
        },
        group: {
            background: v.clusterBkg,
            stroke: v.clusterBorder,
            color: v.titleColor,
        },
        ...((odd !== undefined || even !== undefined) && {
            rows: {
                ...(odd !== undefined && { odd: String(odd) }),
                ...(even !== undefined && { even: String(even) }),
            },
        }),
        ...theme.font,
    };
}

const nth = (colors, index) =>
    Array.isArray(colors) && colors.length
        ? String(colors[index % colors.length]).trim()
        : undefined;

/**
 * The `redux-color` themes color each participant by its order (spec:
 * Sequence diagrams).
 */
export function readSequencePalette(config, count, ignored) {
    const theme = readTheme(config, SEQUENCE_VARIABLES, ignored);
    const sequence =
        config.sequence && typeof config.sequence === "object"
            ? config.sequence
            : {};
    if (config.curve !== undefined || sequence.curve !== undefined)
        ignored.add("curve");
    for (const key of Object.keys(sequence))
        if (/Font(Size|Family)$/.test(key)) ignored.add(`sequence.${key}`);
    if (sequence.messageMargin !== undefined) ignored.add("messageMargin");
    if (!theme) return undefined;
    const { v } = theme;
    const participants = COLOR_THEMES.has(theme.name)
        ? Array.from({ length: count }, (_, i) => {
              const background = nth(v.bkgColorArray, i);
              const stroke = nth(v.borderColorArray, i);
              return {
                  ...(background && { background }),
                  ...(stroke && { stroke }),
              };
          })
        : undefined;
    return {
        dark: theme.dark,
        colors: Object.fromEntries(
            SEQUENCE_COLORS.map((name) => [name, String(v[name])]),
        ),
        ...(participants && { participants }),
        ...theme.font,
    };
}
