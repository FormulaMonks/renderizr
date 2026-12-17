/**
 * How `renderizr export` sets text in Node with fontkit, where the page has a
 * canvas (ADR 32). The same faces draw the PNG.
 */

import { BOLD, REGULAR } from "../fonts.js";

/** What Chrome's canvas shapes on its own, apart from the words around it. */
const WORD_DELIMITER = /( )/;

const OPENED = new WeakMap();

export async function openFace(face) {
    if (!OPENED.has(face)) {
        const fontkit = await import("fontkit");
        OPENED.set(face, fontkit.openSync(face.file));
    }
    return OPENED.get(face);
}

/** Each space shaped apart, as Chrome's canvas does, so no space kerning applies. */
const ems = (font, text) =>
    text
        .split(WORD_DELIMITER)
        .filter(Boolean)
        .reduce((sum, word) => sum + font.layout(word).advanceWidth, 0) /
    font.unitsPerEm;

/**
 * The first face that holds all of `text`, so each label measures in its own
 * subset; failing that, each character in the first face that has it.
 */
function advance(faces, text, weight) {
    const distance = (face) => Math.abs(face.weight - weight);
    const nearest = Math.min(...faces.map(distance));
    const candidates = faces.filter((face) => distance(face) === nearest);
    const has = ({ font }, character) =>
        font.hasGlyphForCodePoint(character.codePointAt(0));
    const characters = [...text];
    const whole = candidates.find((face) =>
        characters.every((character) => has(face, character)),
    );
    if (whole) return ems(whole.font, text);
    const runs = [];
    for (const character of characters) {
        const { font } =
            candidates.find((face) => has(face, character)) ?? candidates[0];
        if (runs.at(-1)?.font === font) runs.at(-1).text += character;
        else runs.push({ font, text: character });
    }
    return runs.reduce((sum, run) => sum + ems(run.font, run.text), 0);
}

/**
 * A family a Mermaid node names (`ahead`) is a system font the CLI never
 * loads, so it measures in the run's font.
 */
export async function fontkitMeasure(faces) {
    const upright = faces.filter((face) => face.style !== "italic");
    const opened = await Promise.all(
        (upright.length ? upright : faces).map(async (face) => ({
            ...face,
            font: await openFace(face),
        })),
    );
    if (!opened.length) throw new Error("The font has no faces to measure");
    return (text, fontSize, bold) =>
        advance(opened, text, bold ? BOLD : REGULAR) * fontSize;
}

/** Control characters, such as the line breaks between labels, draw nothing. */
export async function glyphCoverage(faces) {
    const fonts = await Promise.all(faces.map(openFace));
    return (text) => [
        ...new Set(
            [...text].filter(
                (character) =>
                    !/\p{Cc}/u.test(character) &&
                    !fonts.some((font) =>
                        font.hasGlyphForCodePoint(character.codePointAt(0)),
                    ),
            ),
        ),
    ];
}

/**
 * The page measures the fallback stack on a canvas at 100 px, which Chrome on
 * Linux, CI's baseline, rounds to whole pixels.
 */
const canvasMetrics = (ascent, descent) => ({
    ascent: Math.round(ascent * 100) / 100,
    descent: Math.round(descent * 100) / 100,
});

/**
 * While Arimo stands in (`standIn`), the SVG names the fallback stack and
 * embeds no font.
 */
export async function exportText(loaded, { standIn }) {
    const { ascent, descent } = loaded.metrics;
    return {
        measure: await fontkitMeasure(loaded.faces),
        ...(standIn ? canvasMetrics(ascent, descent) : { ascent, descent }),
        font: standIn ? null : loaded.family,
        // Drops the page's font variable from the end of `loadFont`'s CSS.
        fontFaces: standIn ? "" : loaded.css.replace(/:root\{[^}]*\}$/, ""),
    };
}
