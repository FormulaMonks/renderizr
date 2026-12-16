/**
 * How `renderizr export` measures and sets text in Node (ADR 32): fontkit
 * on the static faces `loadFont` writes, which also draw the PNG.
 */

import { BOLD, REGULAR } from "../fonts.js";

/** What Chrome's canvas shapes on its own, apart from the words around it. */
const WORD_DELIMITER = /( )/;

/** The fontkit font of each face `openFace` opened, by the face. */
const OPENED = new WeakMap();

/** `face`'s TTF as a fontkit font, opened once however often it is asked for. */
export async function openFace(face) {
    if (!OPENED.has(face)) {
        const fontkit = await import("fontkit");
        OPENED.set(face, fontkit.openSync(face.file));
    }
    return OPENED.get(face);
}

/**
 * `text`'s advance width in ems, each space shaped apart as Chrome shapes
 * it, so no kerning pair with a space (Arimo's " A") applies.
 */
const ems = (font, text) =>
    text
        .split(WORD_DELIMITER)
        .filter(Boolean)
        .reduce((sum, word) => sum + font.layout(word).advanceWidth, 0) /
    font.unitsPerEm;

/**
 * `text`'s advance width in ems in the face nearest `weight` that holds it
 * whole, else each run of characters in the first face that has them.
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
 * A `MeasureText` over the upright faces `loadFont` gives; a Mermaid
 * node's own family (`ahead`) is a system font, so it measures in the run's.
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

/**
 * The characters of a text no face has a glyph for, each once: resvg draws
 * them from a system font. Control characters draw nothing.
 */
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
 * The fallback stack's ascent and descent as Chrome on Linux's canvas reads
 * them at 100 px, rounded to whole pixels (Liberation Sans: 91 and 21).
 */
const canvasMetrics = (ascent, descent) => ({
    ascent: Math.round(ascent * 100) / 100,
    descent: Math.round(descent * 100) / 100,
});

/**
 * How the export sets its text in `loaded` (`ExportText`); with `standIn`,
 * the SVG names the fallback stack and embeds no font.
 */
export async function exportText(loaded, { standIn }) {
    const { ascent, descent } = loaded.metrics;
    return {
        measure: await fontkitMeasure(loaded.faces),
        ...(standIn ? canvasMetrics(ascent, descent) : { ascent, descent }),
        font: standIn ? null : loaded.family,
        // `loadFont`'s CSS ends with the page's font variable, which an
        // export has no use for.
        fontFaces: standIn ? "" : loaded.css.replace(/:root\{[^}]*\}$/, ""),
    };
}
