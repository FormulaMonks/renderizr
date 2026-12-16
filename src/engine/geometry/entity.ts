/**
 * ERD entity layout (spec: ERD entities), collapsed or expanded, with row
 * tints as literal colors the canvas and an export both paint.
 */

import type { MermaidAttribute } from "../../model/index";
import type { MeasureText } from "./boundary";
import type { Size } from "./bounds";
import { hslToRgb, type Rgb, toHex } from "./color";
import { LINE_HEIGHT, NAME_SCALE, textSize } from "./label";

export const CELL_PADDING = 12;
export const HEADER_PADDING = 15;
export const TOGGLE_ROOM = 40;
export const TOGGLE_SIZE = 20;
const ROW_SCALE = 1.1;
/** In multiples of the font size. */
const ROW_LEADING = 1.8;
const KEYS_GAP = 10;
/** In multiples of the font size. */
const KEY_LEADING = 1.4;
/** A collapsed entity keeps a C4 element's proportions. */
const ASPECT = 1.5;

/** Mermaid's order. */
export const ENTITY_COLUMNS = ["type", "name", "keys", "comment"] as const;
export type EntityColumn = (typeof ENTITY_COLUMNS)[number];

/** Relative to the box's top-left. */
export type EntityText = {
    text: string;
    x: number;
    width: number;
    /** The top of a line box `LINE_HEIGHT` times the size tall. */
    y: number;
    fontSize: number;
    bold: boolean;
    italic: boolean;
    color: string;
    opacity: number;
    align: "start" | "middle";
    part: "name" | "key" | EntityColumn;
};

/** Relative to the box's top-left. */
export type EntityRowBox = {
    x: number;
    y: number;
    width: number;
    height: number;
    fill: string;
    rule: string;
};

export type EntityLayout = {
    collapsed: boolean;
    toggles: boolean;
    columns: Record<EntityColumn, number>;
    rows: EntityRowBox[];
    texts: EntityText[];
    toggle?: { x: number; y: number; size: number };
};

export type EntityInput = {
    name: string;
    attributes: readonly MermaidAttribute[];
    collapsed: boolean;
    comments: boolean;
    fontSize: number;
    bold: boolean;
    family?: string;
    measure: MeasureText;
    /** Shared by every collapsed entity of the diagram. */
    collapsedSize?: Size;
    fill: string;
    color: string;
    /** The rows stay inside the border. */
    strokeWidth: number;
    rowColors?: { odd?: string; even?: string };
};

/** A `UK` alone does not count. */
export const isKey = (attribute: MermaidAttribute) =>
    attribute.keys.includes("PK") || attribute.keys.includes("FK");

const keyLine = (attribute: MermaidAttribute) =>
    `${attribute.name} [${attribute.keys.join(", ")}]`;

/** The diagram draws every collapsed entity at the largest of these. */
export function collapsedContent(
    input: Pick<
        EntityInput,
        "name" | "attributes" | "fontSize" | "bold" | "family" | "measure"
    >,
): Size {
    const { name, attributes, fontSize, bold, family, measure } = input;
    const nameSize = textSize(fontSize * NAME_SCALE);
    const rowSize = textSize(fontSize * ROW_SCALE);
    const keys = attributes.filter(isKey);
    const widest = Math.max(
        measure(name, nameSize, bold, family),
        ...keys.map((key) => measure(keyLine(key), rowSize, false, family)),
    );
    const content =
        nameSize * LINE_HEIGHT +
        (keys.length ? KEYS_GAP + keys.length * rowSize * KEY_LEADING : 0);
    const width = Math.ceil(widest) + 4 * HEADER_PADDING;
    const height = Math.ceil(content + 2 * HEADER_PADDING + 2 * TOGGLE_ROOM);
    return {
        width: Math.round(Math.max(width, height * ASPECT)),
        height: Math.round(Math.max(height, width / ASPECT)),
    };
}

const togglePlace = ({ width, height }: Size) => ({
    x: width / 2,
    y: height - TOGGLE_ROOM / 2,
    size: TOGGLE_SIZE,
});

/** An entity without attributes always lays out collapsed. */
export function layOutEntity(
    input: EntityInput,
): Size & { entity: EntityLayout } {
    const { name, attributes, fontSize, bold, family, measure, color } = input;
    const nameSize = textSize(fontSize * NAME_SCALE);
    const rowSize = textSize(fontSize * ROW_SCALE);
    const toggles = attributes.length > 0;
    const noColumns = { type: 0, name: 0, keys: 0, comment: 0 };
    const nameText = (y: number, width: number): EntityText => ({
        text: name,
        x: 0,
        width,
        y,
        fontSize: nameSize,
        bold,
        italic: false,
        color,
        opacity: 1,
        align: "middle",
        part: "name",
    });

    if (input.collapsed || !toggles) {
        const size = input.collapsedSize ?? collapsedContent(input);
        const keys = attributes.filter(isKey);
        const keyHeight = rowSize * KEY_LEADING;
        const content =
            nameSize * LINE_HEIGHT +
            (keys.length ? KEYS_GAP + keys.length * keyHeight : 0);
        const top = (size.height - content) / 2;
        const keysTop = top + nameSize * LINE_HEIGHT + KEYS_GAP;
        return {
            ...size,
            entity: {
                collapsed: true,
                toggles,
                columns: noColumns,
                rows: [],
                texts: [
                    nameText(top, size.width),
                    ...keys.map(
                        (key, index): EntityText => ({
                            text: keyLine(key),
                            x: 0,
                            width: size.width,
                            // Centered in its taller line, as CSS centers it.
                            y:
                                keysTop +
                                index * keyHeight +
                                (keyHeight - rowSize * LINE_HEIGHT) / 2,
                            fontSize: rowSize,
                            bold: false,
                            italic: false,
                            color,
                            opacity: 1,
                            align: "middle",
                            part: "key",
                        }),
                    ),
                ],
                ...(toggles && { toggle: togglePlace(size) }),
            },
        };
    }

    const cellText: Record<EntityColumn, (a: MermaidAttribute) => string> = {
        type: (a) => a.type,
        name: (a) => a.name,
        keys: (a) => a.keys.join(", "),
        comment: (a) => (input.comments ? a.comment : ""),
    };
    const column = (cell: EntityColumn) => {
        const widest = Math.max(
            0,
            ...attributes.map((a) => {
                const text = cellText[cell](a);
                return text
                    ? measure(text, rowSize, cell === "keys", family)
                    : 0;
            }),
        );
        return widest > 0 ? Math.ceil(widest) + 2 * CELL_PADDING : 0;
    };
    const columns = {
        type: column("type"),
        name: column("name"),
        keys: column("keys"),
        comment: column("comment"),
    };
    const headerHeight = Math.round(
        nameSize * LINE_HEIGHT + 2 * HEADER_PADDING,
    );
    const rowHeight = Math.round(rowSize * ROW_LEADING);
    const header =
        Math.ceil(measure(name, nameSize, bold, family)) + 4 * HEADER_PADDING;
    const rowsWidth =
        columns.type + columns.name + columns.keys + columns.comment;
    const width = Math.max(header, rowsWidth);
    // The last column takes the header's slack, so keys sit right after the name.
    const last = (["comment", "keys", "name", "type"] as const).find(
        (cell) => columns[cell] > 0,
    );
    if (last && width > rowsWidth) columns[last] += width - rowsWidth;
    const height = headerHeight + attributes.length * rowHeight + TOGGLE_ROOM;

    const tints = rowTints(input.fill, input.rowColors);
    const rows: EntityRowBox[] = [];
    const texts: EntityText[] = [
        nameText((headerHeight - nameSize * LINE_HEIGHT) / 2, width),
    ];
    for (const [index, attribute] of attributes.entries()) {
        const y = headerHeight + index * rowHeight;
        // Mermaid counts rows from one, so the first is odd.
        const fill = index % 2 === 0 ? tints.odd : tints.even;
        const inset = input.strokeWidth / 2;
        rows.push({
            x: inset,
            y,
            width: width - 2 * inset,
            height: rowHeight,
            fill,
            rule: tints.rule,
        });
        let x = 0;
        for (const cell of ENTITY_COLUMNS) {
            const cellWidth = columns[cell];
            const text = cellText[cell](attribute);
            if (cellWidth > 0 && text)
                texts.push({
                    text,
                    x: x + CELL_PADDING,
                    width: cellWidth - 2 * CELL_PADDING,
                    y: y + (rowHeight - rowSize * LINE_HEIGHT) / 2,
                    fontSize: rowSize,
                    bold: cell === "keys",
                    italic: cell === "comment",
                    color: tints.text,
                    opacity: cell === "type" || cell === "comment" ? 0.8 : 1,
                    align: "start",
                    part: cell,
                });
            x += cellWidth;
        }
    }
    return {
        width,
        height,
        entity: {
            collapsed: false,
            toggles,
            columns,
            rows,
            texts,
            toggle: togglePlace({ width, height }),
        },
    };
}

/* ---------------- colors */

export function parseColor(color: string): Rgb | undefined {
    const value = color.trim().toLowerCase();
    const hex = /^#([\da-f]{3,8})$/.exec(value)?.[1];
    if (hex && (hex.length === 3 || hex.length === 4))
        return [0, 1, 2].map((i) =>
            Number.parseInt(hex[i] + hex[i], 16),
        ) as Rgb;
    if (hex && (hex.length === 6 || hex.length === 8))
        return [0, 2, 4].map((i) =>
            Number.parseInt(hex.slice(i, i + 2), 16),
        ) as Rgb;
    const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(value);
    if (rgb) return [rgb[1], rgb[2], rgb[3]].map(Number) as Rgb;
    const hsl =
        /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/.exec(value);
    if (hsl)
        return hslToRgb(
            Number(hsl[1]),
            Number(hsl[2]) / 100,
            Number(hsl[3]) / 100,
        );
    if (value === "white") return [255, 255, 255];
    if (value === "black") return [0, 0, 0];
    return undefined;
}

/** As `color-mix(in srgb, …)` does. */
const mix = (color: Rgb, share: number, base: Rgb): string =>
    toHex(color.map((c, i) => c * share + base[i] * (1 - share)) as Rgb);

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const NEUTRAL: Rgb = [128, 128, 128];

/** The same tints in both color schemes, unless the source sets `rowOdd` or `rowEven`. */
export function rowTints(
    fill: string,
    own: { odd?: string; even?: string } = {},
): { odd: string; even: string; text: string; rule: string } {
    const rgb = parseColor(fill) ?? NEUTRAL;
    return {
        odd: own.odd ?? mix(rgb, 0.18, WHITE),
        even: own.even ?? mix(rgb, 0.26, WHITE),
        text: mix(rgb, 0.4, BLACK),
        rule: mix(rgb, 0.4, WHITE),
    };
}
