/*
 * Portions derived from Structurizr
 * (https://github.com/structurizr/structurizr), file
 * structurizr-application/src/main/resources/static/static/js/structurizr-diagram.js
 * (reposition, createBoundary and createDeploymentNode's minimumWidth and
 * instance count, shapeHasRoundedCorners).
 *
 * Copyright Structurizr. Licensed under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 *
 * Modified by Renderizr: ported to pure functions over numbers and a text
 * measure instead of JointJS cells; 50 padding with no padding view
 * properties; the label band wraps to the box's width, reserving room for an
 * icon on the left and the instance count on the right.
 */

/**
 * Boundary boxes, derived from their children before React renders (spec 8,
 * ADR 9). The caller's `MeasureText` keeps this module free of the DOM.
 */

import { type Bounds, boundsOf } from "./bounds";
import {
    breakLines,
    LINE_HEIGHT,
    METADATA_SCALE,
    NAME_GAP,
    NAME_SCALE,
    textSize,
} from "./label";
import type { Shape } from "./shapes/types";

/**
 * Width in model units. Only a Mermaid node's own `font-family` sets
 * `family`, which goes ahead of the diagram's font.
 */
export type MeasureText = (
    text: string,
    fontSize: number,
    bold: boolean,
    family?: string,
) => number;

/** No canvas here, as in `node --test`: an average sans-serif glyph. */
export const estimateText: MeasureText = (text, fontSize, bold) =>
    text.length * fontSize * (bold ? 0.6 : 0.55);

export const BOUNDARY_PADDING = 50;

/** Between the band's text and the left, right and bottom edges. */
export const BAND_MARGIN = 15;

export const BAND_GAP = 10;

export const INSTANCE_SCALE = 2;

export const BOUNDARY_RADIUS = 20;

/** Upstream's `shapeHasRoundedCorners`. */
const ROUNDED_BOUNDARY_SHAPES: readonly Shape[] = [
    "RoundedBox",
    "Folder",
    "WebBrowser",
    "Window",
    "Terminal",
    "Shell",
    "MobileDevicePortrait",
    "MobileDeviceLandscape",
    "Component",
];

/** A boundary is a rectangle whatever shape its style names (spec 8). */
export const boundaryRadius = (shape: string | undefined) =>
    ROUNDED_BOUNDARY_SHAPES.some((rounded) => rounded === shape)
        ? BOUNDARY_RADIUS
        : 0;

export type BoundaryLabel = {
    name: string;
    /** Empty when the style hides it (`metadata: false`) or there is none. */
    metadata: string;
    fontSize: number;
    icon: boolean;
    instances?: string;
    /** True for a deployment node, as upstream sizes one. */
    metadataSetsWidth?: boolean;
};

export type BoundaryInput = {
    id: string;
    /** `BOUNDARY_PADDING` unless a Mermaid subgraph keeps Mermaid's own. */
    padding?: number;
    children: string[];
    label: BoundaryLabel;
    /** The band runs along the top, as a provider boundary's (ADR 34). */
    bandAtTop?: boolean;
    /**
     * The icon, name and metadata sit centered across the band, as a
     * boundary style that says `centered` puts them, not at its left.
     */
    centerName?: boolean;
};

/** `x` and `y` are the first line's top-left. */
export type TextBlock = Bounds & { lines: string[]; fontSize: number };

/** Band parts are relative to the box. */
export type DerivedBoundary = Bounds & {
    id: string;
    children: string[];
    band: Bounds;
    name: TextBlock;
    metadata?: TextBlock;
    iconBox?: Bounds;
    instances?: TextBlock;
};

/** `x` and the count as written, ranges included; nothing for a single one. */
export function formatInstanceCount(
    instances: string | number | undefined,
): string | undefined {
    const written = instances === undefined ? "" : String(instances).trim();
    return written === "" || written === "1" ? undefined : `x${written}`;
}

/**
 * Breaks at every newline, real or the literal `\n` (spec 9.3), then between
 * words. A word wider than `width` gets a line of its own.
 */
export function wrapLines(
    text: string,
    width: number,
    fontSize: number,
    bold: boolean,
    measure: MeasureText,
): string[] {
    const lines: string[] = [];
    for (const paragraph of breakLines(text).split("\n")) {
        let line = "";
        for (const word of paragraph.split(" ").filter(Boolean)) {
            const longer = line ? `${line} ${word}` : word;
            if (line && measure(longer, fontSize, bold) > width) {
                lines.push(line);
                line = word;
            } else {
                line = longer;
            }
        }
        lines.push(line);
    }
    return lines;
}

function bandParts(label: BoundaryLabel, measure: MeasureText) {
    const nameSize = textSize(label.fontSize * NAME_SCALE);
    const metadataSize = textSize(label.fontSize * METADATA_SCALE);
    // Upstream sizes the icon to the name's first line and the metadata.
    const iconSize =
        nameSize * LINE_HEIGHT +
        (label.metadata ? NAME_GAP + metadataSize * LINE_HEIGHT : 0);
    const countSize = nameSize * INSTANCE_SCALE;
    const countWidth = label.instances
        ? measure(label.instances, countSize, true)
        : 0;
    const left = label.icon ? iconSize + BAND_GAP : 0;
    const right = label.instances ? countWidth + BAND_GAP : 0;
    return {
        nameSize,
        metadataSize,
        iconSize,
        countSize,
        countWidth,
        left,
        right,
    };
}

const widestLine = (
    text: string,
    fontSize: number,
    bold: boolean,
    measure: MeasureText,
) =>
    Math.max(
        0,
        ...breakLines(text)
            .split("\n")
            .map((line) => measure(line, fontSize, bold)),
    );

/**
 * Spec 8's `minimumWidth`: the name never wraps, nor does a deployment node's
 * metadata.
 */
export function minimumWidth(label: BoundaryLabel, measure: MeasureText) {
    const parts = bandParts(label, measure);
    const text = Math.max(
        widestLine(label.name, parts.nameSize, true, measure),
        label.metadataSetsWidth
            ? widestLine(label.metadata, parts.metadataSize, false, measure)
            : 0,
    );
    return 2 * BAND_MARGIN + parts.left + text;
}

/** `bandTop` is relative to the box; text sits on the band's bottom margin. */
function layoutBand(
    label: BoundaryLabel,
    width: number,
    bandTop: number,
    measure: MeasureText,
) {
    const parts = bandParts(label, measure);
    const textWidth = Math.max(
        0,
        width - 2 * BAND_MARGIN - parts.left - parts.right,
    );
    const nameLines = wrapLines(
        label.name,
        textWidth,
        parts.nameSize,
        true,
        measure,
    );
    // Metadata never breaks at a newline (spec 9.3), only between words.
    const metadataLines = label.metadata
        ? wrapLines(
              label.metadata.replace(/\n/g, " "),
              textWidth,
              parts.metadataSize,
              false,
              measure,
          )
        : [];
    const nameHeight = nameLines.length * parts.nameSize * LINE_HEIGHT;
    const metadataHeight = metadataLines.length
        ? NAME_GAP + metadataLines.length * parts.metadataSize * LINE_HEIGHT
        : 0;
    const textHeight = nameHeight + metadataHeight;
    const countHeight = label.instances ? parts.countSize * LINE_HEIGHT : 0;
    const content = Math.max(
        textHeight,
        label.icon ? parts.iconSize : 0,
        countHeight,
    );
    const bottom = bandTop + content;
    const textX = BAND_MARGIN + parts.left;
    const textY = bottom - textHeight;

    const name: TextBlock = {
        x: textX,
        y: textY,
        width: textWidth,
        height: nameHeight,
        lines: nameLines,
        fontSize: parts.nameSize,
    };
    const metadata: TextBlock | undefined = metadataLines.length
        ? {
              x: textX,
              y: textY + nameHeight + NAME_GAP,
              width: textWidth,
              height: metadataHeight - NAME_GAP,
              lines: metadataLines,
              fontSize: parts.metadataSize,
          }
        : undefined;
    const icon: Bounds | undefined = label.icon
        ? {
              x: BAND_MARGIN,
              y: bottom - parts.iconSize,
              width: parts.iconSize,
              height: parts.iconSize,
          }
        : undefined;
    const instances: TextBlock | undefined = label.instances
        ? {
              x: width - BAND_MARGIN - parts.countWidth,
              y: bottom - countHeight,
              width: parts.countWidth,
              height: countHeight,
              lines: [label.instances],
              fontSize: parts.countSize,
          }
        : undefined;

    return {
        band: { x: 0, y: bandTop, width, height: content + BAND_MARGIN },
        name,
        ...(metadata && { metadata }),
        ...(icon && { iconBox: icon }),
        ...(instances && { instances }),
    };
}

/**
 * A band's icon, name and metadata centered as one block in a band `width`
 * wide, lines start-aligned; unchanged without a width.
 */
function centered(
    band: ReturnType<typeof layoutBand>,
    width: number | undefined,
    measure: MeasureText,
): ReturnType<typeof layoutBand> {
    if (width === undefined) return band;
    const widest = (block: TextBlock | undefined, bold: boolean) =>
        block
            ? Math.max(
                  0,
                  ...block.lines.map((line) =>
                      measure(line, block.fontSize, bold),
                  ),
              )
            : 0;
    const text = Math.min(
        band.name.width,
        Math.max(widest(band.name, true), widest(band.metadata, false)),
    );
    const start = band.iconBox?.x ?? band.name.x;
    const block = band.name.x - start + text;
    const shift = Math.max(0, (width - block) / 2 - start);
    const move = <T extends Bounds>(box: T): T => ({
        ...box,
        x: box.x + shift,
    });
    return {
        ...band,
        name: { ...move(band.name), width: text },
        ...(band.metadata && {
            metadata: { ...move(band.metadata), width: text },
        }),
        ...(band.iconBox && { iconBox: move(band.iconBox) }),
    };
}

/**
 * Deepest first, so an inner boundary's box counts as a child of the outer
 * one. A boundary with no drawn children is left out; children never move.
 */
export function deriveBoundaries(
    boundaries: BoundaryInput[],
    elements: ReadonlyMap<string, Bounds>,
    measure: MeasureText,
): DerivedBoundary[] {
    const inputs = new Map(boundaries.map((b) => [b.id, b]));
    const derived = new Map<string, DerivedBoundary | null>();

    const derive = (input: BoundaryInput): DerivedBoundary | null => {
        const known = derived.get(input.id);
        if (known !== undefined) return known;
        derived.set(input.id, null);
        const boxes: Bounds[] = [];
        for (const id of input.children) {
            const inner = inputs.get(id);
            const box = inner ? derive(inner) : elements.get(id);
            if (box) boxes.push(box);
        }
        const around = boundsOf(boxes);
        if (!around) return null;

        const padding = input.padding ?? BOUNDARY_PADDING;
        const width = Math.max(
            around.width + 2 * padding,
            minimumWidth(input.label, measure),
        );
        const bandTop = input.bandAtTop
            ? BAND_MARGIN
            : around.height + 2 * padding;
        const band = centered(
            layoutBand(input.label, width, bandTop, measure),
            input.centerName ? width : undefined,
            measure,
        );
        // On top, the band takes a margin above as well as below its text,
        // and the children keep their padding under it.
        const above = input.bandAtTop ? BAND_MARGIN + band.band.height : 0;
        const boundary: DerivedBoundary = {
            id: input.id,
            children: input.children,
            x: around.x - padding,
            y: around.y - padding - above,
            width,
            height: input.bandAtTop
                ? above + around.height + 2 * padding
                : bandTop + band.band.height,
            ...band,
            ...(input.bandAtTop && {
                band: { x: 0, y: 0, width, height: above },
            }),
        };
        derived.set(input.id, boundary);
        return boundary;
    };

    const result: DerivedBoundary[] = [];
    for (const input of boundaries) {
        const boundary = derive(input);
        if (boundary) result.push(boundary);
    }
    return result;
}

export function placeInstanceCount(
    content: Bounds,
    fontSize: number,
    text: string,
    measure: MeasureText,
): TextBlock {
    const size = textSize(fontSize * NAME_SCALE) * INSTANCE_SCALE;
    const width = measure(text, size, true);
    const height = size * LINE_HEIGHT;
    return {
        x: content.x + content.width - BAND_MARGIN - width,
        y: content.y + content.height - BAND_MARGIN - height,
        width,
        height,
        lines: [text],
        fontSize: size,
    };
}

/**
 * How tall a label centered in `content` may grow and still end above
 * `count`; a taller one loses description lines (spec 8).
 */
export function labelHeightClearOf(content: Bounds, count: TextBlock) {
    const reserved = content.y + content.height - count.y;
    return Math.max(0, content.height - 2 * reserved);
}
