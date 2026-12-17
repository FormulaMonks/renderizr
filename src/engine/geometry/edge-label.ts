/**
 * Edge label wrapping and placement (spec 10.8). The caller's `MeasureText`
 * keeps this module free of the DOM (ADR 8).
 */

import { type MeasureText, wrapLines } from "./boundary";
import type { Bounds, Size } from "./bounds";
import { INDICATOR_GAP, INDICATOR_SIZE, indicatorRowWidth } from "./indicators";
import { LINE_HEIGHT, METADATA_SCALE, textSize } from "./label";
import { pointAlong } from "./routing/path";
import type { Point } from "./shapes/types";

export const EDGE_LABEL_PADDING = 4;

/** Upstream's value. */
export const TECHNOLOGY_GAP = 10;

/** Percent along the route. */
const POSITION_STEP = 5;

const FIRST_POSITION = 10;

const LAST_POSITION = 90;

/** Each part is empty when hidden. */
export type EdgeLabelText = {
    description: string;
    /** Never breaks (spec 9.3). */
    technology: string;
};

/** The order shows alone when there is no description, so steps stay apart. */
export function edgeLabelText(parts: {
    description: string;
    technology: string;
    order?: string;
}): EdgeLabelText {
    const { description, technology, order } = parts;
    if (order === undefined) return { description, technology };
    return {
        description: description ? `${order}: ${description}` : order,
        technology,
    };
}

export type EdgeLabelLayout = {
    description: string[];
    technology: string[];
    size: Size;
    /** Relative to the backing's top-left (spec 10.9). */
    indicators?: Bounds;
};

/** Wraps between words only; a newline runs on as a space (spec 9.3). */
function wrapMetadata(
    text: string,
    width: number,
    fontSize: number,
    measure: MeasureText,
): string[] {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/).filter(Boolean)) {
        const longer = line ? `${line} ${word}` : word;
        if (line && measure(longer, fontSize, false) > width) {
            lines.push(line);
            line = word;
        } else {
            line = longer;
        }
    }
    return line ? [...lines, line] : lines;
}

/** The text wraps short of the indicator glyphs that follow it (spec 10.9). */
export function layoutEdgeLabel(
    text: EdgeLabelText,
    fontSize: number,
    labelWidth: number,
    measure: MeasureText,
    indicators = 0,
): EdgeLabelLayout | undefined {
    const row = indicatorRowWidth(indicators);
    const width =
        row > 0 ? Math.max(0, labelWidth - row - INDICATOR_GAP) : labelWidth;
    const metadataSize = textSize(fontSize * METADATA_SCALE);
    const description = text.description
        ? wrapLines(text.description, width, fontSize, false, measure)
        : [];
    const technology = wrapMetadata(
        text.technology,
        width,
        metadataSize,
        measure,
    );
    const says = description.length > 0 || technology.length > 0;
    if (!says && row === 0) return undefined;
    // Unclamped: a word wider than `width` is drawn whole on its own line.
    const widest = Math.max(
        0,
        ...description.map((line) => measure(line, fontSize, false)),
        ...technology.map((line) => measure(line, metadataSize, false)),
    );
    const textHeight =
        description.length * fontSize * LINE_HEIGHT +
        (description.length && technology.length ? TECHNOLOGY_GAP : 0) +
        technology.length * metadataSize * LINE_HEIGHT;
    const gap = says && row > 0 ? INDICATOR_GAP : 0;
    const height =
        Math.max(textHeight, row > 0 ? INDICATOR_SIZE : 0) +
        2 * EDGE_LABEL_PADDING;
    return {
        description,
        technology,
        size: {
            width: widest + gap + row + 2 * EDGE_LABEL_PADDING,
            height,
        },
        ...(row > 0 && {
            indicators: {
                x: EDGE_LABEL_PADDING + widest + gap,
                y: (height - INDICATOR_SIZE) / 2,
                width: row,
                height: INDICATOR_SIZE,
            },
        }),
    };
}

/** Upstream's widening of the wrap width in an automatic layout. */
const LAYOUT_WIDTH_SCALE = 1.2;

/** Upstream counts the first line at the font size, the rest at the line height. */
const upstreamHeight = (lines: number, fontSize: number) =>
    lines ? fontSize + (lines - 1) * fontSize * LINE_HEIGHT : 0;

/** Sized the way upstream sizes it for Dagre, without the backing's padding (spec 7.1). */
export function layoutLabelRoom(
    label: EdgeLabelLayout | undefined,
    fontSize: number,
    width: number,
): Size {
    const technology = label?.technology.length ?? 0;
    return {
        width: width * LAYOUT_WIDTH_SCALE,
        height:
            upstreamHeight(label?.description.length ?? 0, fontSize) +
            (technology
                ? TECHNOLOGY_GAP +
                  upstreamHeight(
                      technology,
                      textSize(fontSize * METADATA_SCALE),
                  )
                : 0),
    };
}

/** `start` first, then alternately later and earlier. */
export function labelPositions(start: number): number[] {
    const first = Math.min(LAST_POSITION, Math.max(FIRST_POSITION, start));
    const positions = [first];
    for (let step = POSITION_STEP; ; step += POSITION_STEP) {
        const later = first + step;
        const earlier = first - step;
        if (later > LAST_POSITION && earlier < FIRST_POSITION) break;
        if (later <= LAST_POSITION) positions.push(later);
        if (earlier >= FIRST_POSITION) positions.push(earlier);
    }
    return positions;
}

export type LabelPlacementInput = {
    route: Point[];
    size: Size | undefined;
    /** Percent along the route. */
    position: number;
    /** A stored position is never nudged. */
    stored: boolean;
};

export type PlacedLabel = { position: number; box: Bounds };

/** Touching edges do not count. */
const overlaps = (a: Bounds, b: Bounds) =>
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height;

function boxAt(route: Point[], size: Size, position: number): Bounds {
    const center = pointAlong(route, position / 100);
    return {
        x: center.x - size.width / 2,
        y: center.y - size.height / 2,
        width: size.width,
        height: size.height,
    };
}

/** The area two boxes share. */
const sharedArea = (a: Bounds, b: Bounds) =>
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/**
 * In view order, each label takes the first position clear of `obstacles`
 * and earlier labels, or its start if none is clear.
 */
export function placeEdgeLabels(
    labels: LabelPlacementInput[],
    obstacles: Bounds[],
    keepLabelsApart = false,
): (PlacedLabel | undefined)[] {
    const placed: Bounds[] = [];
    const covered = (box: Bounds) =>
        obstacles.reduce((sum, o) => sum + sharedArea(box, o), 0);
    // With `keepLabelsApart`, the position clear of placed labels that covers
    // the least of `obstacles` comes before the start.
    const nearest = (route: Point[], size: Size, start: number) => {
        let best: { position: number; covered: number } | undefined;
        for (const p of labelPositions(start)) {
            const box = boxAt(route, size, p);
            if (placed.some((o) => overlaps(box, o))) continue;
            const area = covered(box);
            if (!best || area < best.covered)
                best = { position: p, covered: area };
        }
        return best?.position;
    };
    return labels.map(({ route, size, position, stored }) => {
        if (!size) return undefined;
        const clear = (box: Bounds) =>
            !obstacles.some((o) => overlaps(box, o)) &&
            !placed.some((o) => overlaps(box, o));
        const found = stored
            ? position
            : (labelPositions(position).find((p) =>
                  clear(boxAt(route, size, p)),
              ) ??
              (keepLabelsApart ? nearest(route, size, position) : undefined) ??
              position);
        const box = boxAt(route, size, found);
        placed.push(box);
        return { position: found, box };
    });
}
