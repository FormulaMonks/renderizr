/**
 * The diagram font and the font swap (spec 9.5): draw in the fallback at once,
 * then re-derive boundaries once the `--font` faces load.
 */

import { estimateText, type MeasureText } from "../geometry/boundary";

export const FALLBACK_FONT = "Helvetica, Arial, sans-serif";

const quoted = (family: string) => `"${family.replace(/"/g, "")}"`;

/** A Mermaid diagram's `source` family, then the `--font` family, then the fallback. */
export function diagramFontFamily(
    family: string | null,
    source?: string,
): string {
    const stack = family
        ? `${quoted(family)}, ${FALLBACK_FONT}`
        : FALLBACK_FONT;
    return source ? `${source}, ${stack}` : stack;
}

export type FontLoader = { load(font: string): Promise<unknown[]> };

/**
 * Never calls `loaded` for a family with no faces in the document (a system
 * font) or for a failed load. Returns a way to stop listening.
 */
export function whenFontLoads(
    fonts: FontLoader | undefined,
    family: string | null,
    loaded: () => void,
): () => void {
    if (!fonts || !family) return () => {};
    let listening = true;
    const name = quoted(family);
    Promise.all([fonts.load(`16px ${name}`), fonts.load(`bold 16px ${name}`)])
        .then((faces) => {
            if (listening && faces.some((found) => found.length > 0)) loaded();
        })
        .catch(() => {});
    return () => {
        listening = false;
    };
}

type CanvasMaker = {
    createElement(tag: "canvas"): {
        getContext(kind: "2d"): {
            font: string;
            measureText(text: string): { width: number };
        } | null;
    };
};

/** Measures in the font string CSS draws, so a measured line is the drawn line. */
export function canvasMeasure(
    document: CanvasMaker,
    family: string,
): MeasureText {
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return estimateText;
    return (text, fontSize, bold, ahead) => {
        context.font = `${bold ? "bold " : ""}${fontSize}px ${ahead ? `${ahead}, ${family}` : family}`;
        return context.measureText(text).width;
    };
}
