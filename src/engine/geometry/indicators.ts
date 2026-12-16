/**
 * Indicators (spec 9.2, 10.9): a row of one glyph per target kind. Labels
 * always keep room for the row, so glyphs never cover text.
 */

import type { TargetKind } from "../../model/index";
import { escapeXml } from "./xml";

/** In model units. */
export const INDICATOR_SIZE = 20;

export const INDICATOR_GAP = 5;

export const INDICATOR_MARGIN = 10;

/** Also applies to a Bottom icon under the row. */
export const INDICATOR_INSET = 20;

export const indicatorKinds = (
    targets: readonly TargetKind[],
): TargetKind[] => [...new Set(targets)];

export const indicatorRowWidth = (count: number) =>
    count > 0 ? count * INDICATOR_SIZE + (count - 1) * INDICATOR_GAP : 0;

export const GLYPH_BOX = 20;

/** In the glyph's own box units. */
export const GLYPH_STROKE = 1.6;

/** The island strokes these inline and an export draws them as images (ADR 21). */
export const GLYPHS: Readonly<Record<TargetKind, readonly string[]>> = {
    view: [
        "M8.5 3a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11z",
        "M12.6 12.6L17 17",
        "M6 8.5h5",
        "M8.5 6v5",
    ],
    documentation: [
        "M4.5 2.5h7.5l3.5 3.5v11.5h-11z",
        "M12 2.5v3.5h3.5",
        "M7.5 10h5",
        "M7.5 13h5",
    ],
    decisions: [
        "M10 2.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 1 0 0-15z",
        "M6.5 10.2l2.5 2.5l4.5-5",
    ],
    workspace: ["M3 7h10v10h-10z", "M7 3h10v10", "M3 10h10"],
    link: ["M11 3h6v6", "M17 3l-8 8", "M15 12v5h-12v-12h5"],
};

export function glyphSvg(kind: TargetKind, color: string): string {
    const paths = GLYPHS[kind].map((d) => `<path d="${d}"/>`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${GLYPH_BOX}" height="${GLYPH_BOX}" viewBox="0 0 ${GLYPH_BOX} ${GLYPH_BOX}" fill="none" stroke="${escapeXml(color)}" stroke-width="${GLYPH_STROKE}" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}

export const glyphDataUrl = (kind: TargetKind, color: string) =>
    `data:image/svg+xml,${encodeURIComponent(glyphSvg(kind, color))}`;
