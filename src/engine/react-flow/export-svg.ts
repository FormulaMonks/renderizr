/**
 * The export's serializer (ADR 21): one view as drawn, as a standalone SVG
 * built from the graph the island last drew, with the title block below the
 * canvas. Labels are `<text>` lines broken here, never `<foreignObject>`,
 * which makes Safari taint any canvas that draws the SVG. Icons and
 * indicator glyphs are `<image>`s from `data:` URLs, and the font comes
 * along as `@font-face` rules, so the file fetches nothing.
 *
 * Element labels are laid out here a second time, mirroring the island's
 * CSS (`ElementLabel` in `island.tsx`); `test/export-parity.test.js` draws a
 * fixture in Chrome and holds the two to the same line breaks. Boundary and
 * edge labels reuse the lines the geometry already broke.
 *
 * Pure: the caller hands in a text measure and the font's vertical metrics,
 * so it runs under `node --test`.
 */

import type { TargetKind } from "../../model";
import type { Bounds } from "../geometry/bounds";
import type { MeasureText, TextBlock } from "../geometry/boundary";
import { wrapLines } from "../geometry/boundary";
import { wrapLeafLines } from "./leaf";
import { rgbColors } from "../geometry/color";
import { EDGE_LABEL_PADDING, TECHNOLOGY_GAP } from "../geometry/edge-label";
import {
    glyphDataUrl,
    INDICATOR_GAP,
    INDICATOR_INSET,
    INDICATOR_MARGIN,
    INDICATOR_SIZE,
    indicatorKinds,
    indicatorRowWidth,
} from "../geometry/indicators";
import {
    breakLines,
    DESCRIPTION_GAP,
    fitLabel,
    ICON_LAYOUTS,
    ICON_SIZE,
    LINE_HEIGHT,
    METADATA_SCALE,
    NAME_GAP,
    NAME_SCALE,
    SIDE_PADDING,
    textWidth,
    textSize,
} from "../geometry/label";
import { lineDashes } from "../geometry/line";
import { nameIsBold } from "../geometry/mermaid";
import { borderDashes, paintPart } from "../geometry/paint";
import { escapeXml } from "../geometry/xml";
import { PRESENCE_OPACITY, type StepState } from "./animation";
import type { BoundaryBox, EdgeLine, ElementBox, Graph } from "./graph";
import { type SequenceShape, sequenceGroups } from "./sequence-graph";

/** What the serializer needs to set text the way CSS does. */
export type TextSetting = {
    measure: MeasureText;
    /** The font's ascent and descent, as multiples of the font size. */
    ascent: number;
    descent: number;
    /** The CSS `font-family` the diagram is drawn in. */
    family: string;
    /** `@font-face` rules to embed, with `data:` sources. */
    fontFaces: string;
};

/**
 * What the title block says, each line left out when it has no value: the
 * view's title, the view's description, the perspective the view draws
 * under, who last modified the workspace, the date it was last modified,
 * already formatted for the reader, and the credit to the Renderizr that
 * drew it. `titleBlockText` always gives the author, the date and the
 * credit a value, "Unknown" at worst.
 */
export type TitleBlockText = {
    view: string;
    description: string;
    /** The perspective the view draws under, while one is on. */
    perspective?: string;
    user: string;
    modified: string;
    credit?: string;
};

export type ExportInput = {
    graph: Graph;
    /** The step shown, or undefined for the full view. */
    step?: StepState;
    /** The canvas that frames the export, in model units. */
    frame: Bounds;
    titleBlock: TitleBlockText;
    text: TextSetting;
};

/** The SVG and its size, title block included, in model units. */
export type ExportedSvg = { svg: string; width: number; height: number };

/**
 * `value` as an SVG attribute writes it: rounded to two decimals, which is
 * finer than any screen or PNG pixel and keeps the file short.
 */
const svgNumber = (value: number) => String(Math.round(value * 100) / 100);

/** An attribute's text: a number as `svgNumber`, a color never as `hsl()`. */
const attrValue = (key: string, value: string | number) =>
    typeof value === "number"
        ? svgNumber(value)
        : // An `href` is an icon's `data:` URL, which stays as its author wrote it.
          key === "href"
          ? value
          : rgbColors(value);

/** SVG attributes from a record, dropping the undefined ones. */
const attrs = (record: Record<string, string | number | undefined>) =>
    Object.entries(record)
        .flatMap(([key, value]) =>
            value === undefined
                ? []
                : [`${key}="${escapeXml(attrValue(key, value))}"`],
        )
        .join(" ");

/* ---------------- text */

/** A block of lines set like CSS: each in a line box `LINE_HEIGHT` tall. */
type Lines = {
    lines: string[];
    fontSize: number;
    bold?: boolean;
    /** A weight other than bold or normal, as a Mermaid node's source writes it. */
    weight?: string;
    /** A family ahead of the diagram's, as a Mermaid node's source names it. */
    family?: string;
    /** An ERD attribute's comment. */
    italic?: boolean;
    /** Left edge and width of the column the lines align in. */
    x: number;
    width: number;
    /** Top of the first line box. */
    y: number;
    align: "start" | "middle";
    color: string;
    opacity?: number;
};

/** Where a line's baseline sits below the top of its line box. */
const baselineOf = (fontSize: number, text: TextSetting) =>
    // CSS centers the font's content area (ascent + descent) in the line box.
    (fontSize * LINE_HEIGHT - (text.ascent + text.descent) * fontSize) / 2 +
    text.ascent * fontSize;

function textLines(block: Lines, text: TextSetting): string {
    const { fontSize } = block;
    const box = fontSize * LINE_HEIGHT;
    const baseline = baselineOf(fontSize, text);
    const x = block.align === "middle" ? block.x + block.width / 2 : block.x;
    return block.lines
        .map((line, index) =>
            line === ""
                ? ""
                : `<text ${attrs({
                      x,
                      y: block.y + index * box + baseline,
                      "font-size": fontSize,
                      "font-weight":
                          block.weight ?? (block.bold ? "bold" : undefined),
                      "font-family": block.family
                          ? `${block.family}, ${text.family}`
                          : undefined,
                      "font-style": block.italic ? "italic" : undefined,
                      "text-anchor": block.align,
                      fill: block.color,
                      "fill-opacity": block.opacity,
                  })}>${escapeXml(line)}</text>`,
        )
        .join("");
}

/**
 * `text` wrapped at `width` the way CSS `overflow-wrap: break-word` does:
 * between words, and inside a word that is wider than the column. With
 * `hyphens`, also after a hyphen inside a word, as the page breaks an
 * icon-only element's text (`leaf.ts`).
 */
function wrap(
    text: string,
    width: number,
    fontSize: number,
    bold: boolean,
    measure: MeasureText,
    hyphens = false,
): string[] {
    const lines = (hyphens ? wrapLeafLines : wrapLines)(
        text,
        width,
        fontSize,
        bold,
        measure,
    );
    return lines.flatMap((line) => {
        if (measure(line, fontSize, bold) <= width) return [line];
        const pieces: string[] = [];
        let piece = "";
        for (const char of line) {
            if (piece && measure(piece + char, fontSize, bold) > width) {
                pieces.push(piece);
                piece = char.trimStart();
            } else piece += char;
        }
        return [...pieces, piece];
    });
}

/**
 * The first `count` lines, the last ending in an ellipsis if any were cut,
 * as `-webkit-line-clamp` draws them.
 */
function clamp(
    lines: string[],
    count: number,
    width: number,
    fontSize: number,
    measure: MeasureText,
): string[] {
    if (lines.length <= count) return lines;
    const kept = lines.slice(0, count);
    let last = kept[count - 1] ?? "";
    while (last && measure(`${last}…`, fontSize, false) > width)
        last = last.slice(0, -1);
    kept[count - 1] = `${last.trimEnd()}…`;
    return kept;
}

/* ---------------- images */

/**
 * An image fitted into `box`, as the island's `object-fit: contain` fits it.
 * The build, edit mode and `renderizr export` inline every `http(s)` icon
 * as a `data:` URL. An icon whose download failed keeps its URL and stays
 * blank: an SVG loaded as an image fetches nothing (ADR 21), and neither
 * does the CLI's raster.
 */
const image = (href: string, box: Bounds) =>
    `<image ${attrs({ href, x: box.x, y: box.y, width: box.width, height: box.height, preserveAspectRatio: "xMidYMid meet" })}/>`;

/**
 * An icon, on the light tile the island draws behind an
 * icon whose colors are all dark (`scheme-icon.ts`): a square as tall as
 * the icon, centered in `box`, with the icon inset.
 */
function iconImage(href: string, box: Bounds, tile?: boolean): string {
    if (!tile) return image(href, box);
    const side = Math.min(box.width, box.height);
    const square = {
        x: box.x + (box.width - side) / 2,
        y: box.y + (box.height - side) / 2,
        width: side,
        height: side,
    };
    const inset = 4;
    return `<rect ${attrs({ ...square, rx: 6, fill: "#E6E6E6" })}/>${image(
        href,
        {
            x: square.x + inset,
            y: square.y + inset,
            width: side - 2 * inset,
            height: side - 2 * inset,
        },
    )}`;
}

/** One glyph per kind of target, in a row from `x`, `y`, as `<image>`s. */
function indicatorRow(
    targets: TargetKind[],
    x: number,
    y: number,
    color: string,
): string {
    return indicatorKinds(targets)
        .map((kind, index) =>
            image(glyphDataUrl(kind, rgbColors(color)), {
                x: x + index * (INDICATOR_SIZE + INDICATOR_GAP),
                y,
                width: INDICATOR_SIZE,
                height: INDICATOR_SIZE,
            }),
        )
        .join("");
}

/* ---------------- elements */

/**
 * One part of an element's label, marked so a reader of the file (and the
 * parity test) can tell its lines from the others'.
 */
const labelPart = (part: string, lines: string) =>
    `<g data-label="${part}">${lines}</g>`;

/** One element's label template (spec 9.2), as the island lays it out. */
function elementLabel(element: ElementBox, text: TextSetting): string {
    const { fontSize, iconPosition, color, targets, fontFamily, fontWeight } =
        element;
    // A Mermaid node's own family and weight, which the island draws too.
    const measure: MeasureText = fontFamily
        ? (line, size, bold) => text.measure(line, size, bold, fontFamily)
        : text.measure;
    const nameBold = nameIsBold(fontWeight);
    const content = {
        x: element.x + element.content.x,
        y: element.y + element.content.y,
        width: element.content.width,
        height: element.content.height,
    };
    const layout = ICON_LAYOUTS[iconPosition];
    const indicators = targets.length > 0;
    const nameSize = textSize(fontSize * NAME_SCALE);
    const metadataSize = textSize(fontSize * METADATA_SCALE);
    // The island's metadata block collapses white space, as CSS does.
    const metadataText = element.metadata.replace(/\s+/g, " ");

    const fixedAt = (width: number) => {
        const name = wrap(
            breakLines(element.name),
            width,
            nameSize,
            nameBold,
            measure,
            element.iconOnly,
        );
        const metadata = metadataText
            ? wrap(
                  metadataText,
                  width,
                  metadataSize,
                  false,
                  measure,
                  element.iconOnly,
              )
            : [];
        return {
            name,
            metadata,
            heights: {
                name: name.length * nameSize * LINE_HEIGHT,
                metadata: metadataText
                    ? metadata.length * metadataSize * LINE_HEIGHT
                    : undefined,
            },
        };
    };
    const fitAt = (showIcon: boolean) => {
        const drawn = fixedAt(textWidth(content.width, iconPosition, showIcon));
        const withIcon = element.icon
            ? fixedAt(textWidth(content.width, iconPosition, true)).heights
            : undefined;
        return {
            drawn,
            fit: fitLabel({
                height: element.labelHeight,
                fontSize,
                iconPosition,
                ...drawn.heights,
                withIcon,
                description: Boolean(element.description),
                indicators,
            }),
        };
    };
    // The island draws the icon first and drops it if it doesn't fit; a Left
    // icon changes the text width, so it measures again without it.
    let { drawn, fit } = fitAt(Boolean(element.icon));
    if (fit.icon !== Boolean(element.icon)) ({ drawn, fit } = fitAt(fit.icon));

    const showIcon = fit.icon && Boolean(element.icon);
    const width = textWidth(content.width, iconPosition, showIcon);
    const description =
        element.description && fit.descriptionLines > 0
            ? clamp(
                  wrap(
                      breakLines(element.description),
                      width,
                      fontSize,
                      false,
                      measure,
                  ),
                  fit.descriptionLines,
                  width,
                  fontSize,
                  measure,
              )
            : [];

    const textHeight =
        drawn.heights.name +
        (drawn.heights.metadata === undefined
            ? 0
            : NAME_GAP + drawn.heights.metadata) +
        (description.length
            ? DESCRIPTION_GAP + description.length * fontSize * LINE_HEIGHT
            : 0);

    // The indicator row, and a Bottom icon below it, sit at the bottom of the
    // content area; the rest is centered in what is left.
    const iconLast = showIcon && layout.after;
    const bottomBlock = indicators
        ? INDICATOR_MARGIN +
          INDICATOR_SIZE +
          (iconLast ? layout.margin.top + ICON_SIZE : 0) +
          INDICATOR_INSET
        : 0;
    const main = {
        x: content.x + SIDE_PADDING,
        y: content.y,
        width: content.width - 2 * SIDE_PADDING,
        height: content.height - bottomBlock,
    };
    const parts: string[] = [];
    let columnX = main.x + (main.width - width) / 2;
    let top: number;

    if (showIcon && layout.beside) {
        const row = ICON_SIZE + layout.margin.right + width;
        const left = main.x + (main.width - row) / 2;
        parts.push(
            iconImage(
                element.icon as string,
                {
                    x: left,
                    y: main.y + (main.height - ICON_SIZE) / 2,
                    width: ICON_SIZE,
                    height: ICON_SIZE,
                },
                element.iconTile,
            ),
        );
        columnX = left + ICON_SIZE + layout.margin.right;
        top = main.y + (main.height - textHeight) / 2;
    } else {
        const before = showIcon && !layout.after ? layout.height : 0;
        const after = iconLast && !indicators ? layout.height : 0;
        const stack = before + textHeight + after;
        const stackTop = main.y + (main.height - stack) / 2;
        if (before)
            parts.push(
                iconImage(
                    element.icon as string,
                    {
                        x: main.x,
                        y: stackTop,
                        width: main.width,
                        height: ICON_SIZE,
                    },
                    element.iconTile,
                ),
            );
        if (after)
            parts.push(
                iconImage(
                    element.icon as string,
                    {
                        x: main.x,
                        y: stackTop + before + textHeight + layout.margin.top,
                        width: main.width,
                        height: ICON_SIZE,
                    },
                    element.iconTile,
                ),
            );
        top = stackTop + before;
    }

    const column = { x: columnX, width, align: "middle" as const, color };
    parts.push(
        labelPart(
            "name",
            textLines(
                {
                    ...column,
                    lines: drawn.name,
                    fontSize: nameSize,
                    bold: nameBold,
                    ...(fontWeight && { weight: fontWeight }),
                    ...(fontFamily && { family: fontFamily }),
                    y: top,
                },
                text,
            ),
        ),
    );
    top += drawn.heights.name;
    if (drawn.heights.metadata !== undefined) {
        top += NAME_GAP;
        parts.push(
            labelPart(
                "metadata",
                textLines(
                    {
                        ...column,
                        lines: drawn.metadata,
                        fontSize: metadataSize,
                        y: top,
                    },
                    text,
                ),
            ),
        );
        top += drawn.heights.metadata;
    }
    if (description.length) {
        top += DESCRIPTION_GAP;
        parts.push(
            labelPart(
                "description",
                textLines(
                    { ...column, lines: description, fontSize, y: top },
                    text,
                ),
            ),
        );
    }

    if (indicators) {
        const rowWidth = indicatorRowWidth(indicatorKinds(targets).length);
        const rowTop =
            content.y + content.height - bottomBlock + INDICATOR_MARGIN;
        parts.push(
            indicatorRow(
                targets,
                content.x + (content.width - rowWidth) / 2,
                rowTop,
                color,
            ),
        );
        if (iconLast)
            parts.push(
                iconImage(
                    element.icon as string,
                    {
                        x: main.x,
                        y: rowTop + INDICATOR_SIZE + layout.margin.top,
                        width: main.width,
                        height: ICON_SIZE,
                    },
                    element.iconTile,
                ),
            );
    }
    return parts.join("");
}

/** A geometry `TextBlock`, start-aligned, relative to `origin`. */
const block = (
    lines: TextBlock,
    origin: { x: number; y: number },
    color: string,
    text: TextSetting,
    bold = false,
) =>
    textLines(
        {
            lines: lines.lines,
            fontSize: lines.fontSize,
            bold,
            x: origin.x + lines.x,
            y: origin.y + lines.y,
            width: lines.width,
            align: "start",
            color,
        },
        text,
    );

/**
 * An ERD entity's rows and text in its current state, as `EntityBody`
 * draws them, without the toggle (spec: ERD entities).
 */
function entityBody(element: ElementBox, text: TextSetting): string {
    const { entity } = element;
    if (!entity) return "";
    const rows = entity.rows
        .map(
            (row) =>
                `<rect ${attrs({
                    x: element.x + row.x,
                    y: element.y + row.y,
                    width: row.width,
                    height: row.height,
                    fill: row.fill,
                })}/><rect ${attrs({
                    x: element.x + row.x,
                    y: element.y + row.y,
                    width: row.width,
                    height: 1,
                    fill: row.rule,
                })}/>`,
        )
        .join("");
    const texts = entity.texts
        .map((line) =>
            labelPart(
                line.part,
                textLines(
                    {
                        lines: [line.text],
                        fontSize: line.fontSize,
                        bold: line.bold,
                        family: element.fontFamily,
                        x: element.x + line.x,
                        width: line.width,
                        y: element.y + line.y,
                        align: line.align,
                        color: line.color,
                        italic: line.italic,
                        ...(line.opacity < 1 && { opacity: line.opacity }),
                    },
                    text,
                ),
            ),
        )
        .join("");
    return `<g data-entity="${entity.collapsed ? "collapsed" : "expanded"}">${rows}${texts}</g>`;
}

/**
 * An element: its parts painted by role under one opacity, which leaves the
 * label opaque as the island does (spec 9.4), then its label, or an ERD
 * entity's rows and text.
 */
function element(element: ElementBox, text: TextSetting): string {
    const parts = element.parts
        .map((part) => {
            const paint = paintPart(part.paint, element);
            return `<path ${attrs({
                d: part.d,
                fill: paint.fill,
                stroke: paint.stroke,
                "stroke-width": paint.strokeWidth || undefined,
                "stroke-dasharray": paint.strokeDasharray,
            })}/>`;
        })
        .join("");
    return [
        `<g ${attrs({ "data-element-id": element.id })}>`,
        `<g transform="translate(${svgNumber(element.x)} ${svgNumber(element.y)})" opacity="${svgNumber(element.opacity)}">${parts}</g>`,
        element.entity
            ? entityBody(element, text)
            : elementLabel(element, text),
        element.instances
            ? block(element.instances, element, element.color, text, true)
            : "",
        "</g>",
    ].join("");
}

/* ---------------- boundaries */

/** A boundary: its box, and the band's icon and text. */
function boundary(box: BoundaryBox, text: TextSetting): string {
    const origin = { x: box.x, y: box.y };
    return [
        `<rect ${attrs({
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            rx: box.radius || undefined,
            fill: box.background,
            stroke: box.stroke,
            "stroke-width": box.strokeWidth,
            "stroke-dasharray": borderDashes(box.border, box.strokeWidth),
            opacity: box.opacity,
        })}/>`,
        box.icon && box.iconBox
            ? iconImage(
                  box.icon,
                  {
                      ...box.iconBox,
                      x: box.x + box.iconBox.x,
                      y: box.y + box.iconBox.y,
                  },
                  box.iconTile,
              )
            : "",
        block(box.name, origin, box.color, text, true),
        box.metadata ? block(box.metadata, origin, box.color, text) : "",
        box.instances
            ? block(box.instances, origin, box.color, text, true)
            : "",
    ].join("");
}

/* ---------------- edges */

/**
 * An edge's line and arrowhead under the edge's opacity, a Mermaid edge's
 * stroked End markers as the canvas draws them, and a sequence message's
 * number and dots over them, so a step fades them as one.
 */
function edgeLine(edge: EdgeLine): string {
    const markers = edge.markerStroke
        ? `<path ${attrs({
              d: edge.markerStroke,
              fill: "none",
              stroke: edge.color,
              "stroke-width": edge.thickness,
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
          })}/>`
        : "";
    return `<g opacity="${svgNumber(edge.opacity)}"><path ${attrs({
        d: edge.path,
        fill: "none",
        stroke: edge.color,
        "stroke-width": edge.thickness,
        "stroke-dasharray": lineDashes(edge.style, edge.thickness),
        "stroke-linecap": edge.style === "Dotted" ? "round" : undefined,
    })}/><path ${attrs({ d: edge.arrowhead, fill: edge.color })}/>${markers}</g>${(edge.marks ?? []).map(sequenceShape).join("")}`;
}

/* ---------------- sequence diagrams */

/**
 * One shape of a sequence diagram as the island draws it, without the
 * `data-` hooks the page keeps for its tests.
 */
function sequenceShape({ tag, attrs: values, text }: SequenceShape): string {
    const kept = Object.fromEntries(
        Object.entries(values).filter(([key]) => !key.startsWith("data-")),
    );
    const open = `<${tag} ${attrs(kept)}`;
    return text === undefined
        ? `${open}/>`
        : `${open}>${escapeXml(text)}</${tag}>`;
}

/**
 * One of a sequence diagram's layers. Each unit the step fades draws inside
 * one group at its opacity, as on the canvas.
 */
function sequenceLayer(
    shapes: SequenceShape[] | undefined,
    step: StepState | undefined,
): string {
    return sequenceGroups(shapes ?? [])
        .map((group) =>
            present(
                group.shapes.map(sequenceShape).join(""),
                group.key === undefined
                    ? undefined
                    : step?.sequence?.[group.key],
            ),
        )
        .join("");
}

/**
 * An edge's label: a backing in the canvas color, the description and the
 * technology lines the geometry broke, and the indicators after them.
 */
function edgeLabel(edge: EdgeLine, background: string, text: TextSetting) {
    const { labelBox: box, labelLines: lines } = edge;
    if (!box || !lines) return "";
    const left = box.x + EDGE_LABEL_PADDING;
    const width = edge.labelIndicators
        ? edge.labelIndicators.x - EDGE_LABEL_PADDING - INDICATOR_GAP
        : box.width - 2 * EDGE_LABEL_PADDING;
    const column = {
        x: left,
        width,
        align: "middle" as const,
        color: edge.labelColor ?? edge.color,
        opacity: edge.opacity < 1 ? edge.opacity : undefined,
    };
    let top = box.y + EDGE_LABEL_PADDING;
    const parts = [
        `<rect ${attrs({ x: box.x, y: box.y, width: box.width, height: box.height, fill: edge.labelBackground ?? background })}/>`,
    ];
    if (lines.description.length) {
        parts.push(
            textLines(
                {
                    ...column,
                    lines: lines.description,
                    fontSize: edge.fontSize,
                    y: top,
                },
                text,
            ),
        );
        top +=
            lines.description.length * edge.fontSize * LINE_HEIGHT +
            TECHNOLOGY_GAP;
    }
    if (lines.technology.length)
        parts.push(
            textLines(
                {
                    ...column,
                    lines: lines.technology,
                    fontSize: textSize(edge.fontSize * METADATA_SCALE),
                    y: top,
                },
                text,
            ),
        );
    if (edge.labelIndicators)
        parts.push(
            indicatorRow(
                edge.targets,
                box.x + edge.labelIndicators.x,
                box.y + edge.labelIndicators.y,
                edge.color,
            ),
        );
    return parts.join("");
}

/* ---------------- title block */

/** The title block's font size, well under the default element's. */
export const TITLE_BLOCK_FONT_SIZE = 18;

/** Space between the title block's text and its edges, the canvas included. */
export const TITLE_BLOCK_PADDING = 40;

/** The credit's font size, under the rest of the title block's. */
export const CREDIT_FONT_SIZE = 14;

/** How strongly the credit draws: the text color, faded toward the canvas. */
export const CREDIT_OPACITY = 0.6;

/** The most lines of the view's description the title block shows. */
export const TITLE_BLOCK_DESCRIPTION_LINES = 4;

/**
 * The title block (glossary): a band `frame.width` wide under the canvas,
 * in the export's font and the scheme's text `color`, as its height and its
 * SVG. Line 1 is the view's title in bold, at an element name's size, scaled
 * from the band's. Under it come the view's description, wrapped to the band
 * and clamped after 4 lines, "Perspective:" with the perspective while one
 * is on, "Author:" with the user, and "Last updated:" with the date. The
 * credit closes it a line apart, smaller and lighter. A line with no value
 * is left out, and a band with no lines at all takes no room.
 */
export function titleBlock(
    content: TitleBlockText,
    frame: Bounds,
    color: string,
    text: TextSetting,
): { height: number; svg: string } {
    const { measure } = text;
    const fontSize = TITLE_BLOCK_FONT_SIZE;
    const titleSize = textSize(fontSize * NAME_SCALE);
    const x = frame.x + TITLE_BLOCK_PADDING;
    const width = Math.max(0, frame.width - 2 * TITLE_BLOCK_PADDING);
    const bottom = frame.y + frame.height;
    let top = bottom + TITLE_BLOCK_PADDING;
    const parts: string[] = [];

    const view = content.view.trim();
    if (view) {
        parts.push(
            `<text ${attrs({
                x,
                y: top + baselineOf(titleSize, text),
                "font-size": titleSize,
                "font-weight": "bold",
                fill: color,
            })}>${escapeXml(view)}</text>`,
        );
        top += titleSize * LINE_HEIGHT;
    }

    const wrapped = (line: string) =>
        line.trim() ? wrap(line.trim(), width, fontSize, false, measure) : [];
    const description = [
        ...clamp(
            wrapped(content.description),
            TITLE_BLOCK_DESCRIPTION_LINES,
            width,
            fontSize,
            measure,
        ),
        ...(content.perspective?.trim()
            ? wrapped(`Perspective: ${content.perspective.trim()}`)
            : []),
    ];
    const details = [
        ...(content.user.trim()
            ? wrapped(`Author: ${content.user.trim()}`)
            : []),
        ...(content.modified.trim()
            ? wrapped(`Last updated: ${content.modified.trim()}`)
            : []),
    ];
    // The author and date sit a line apart from what comes above them.
    const blocks = [
        { lines: description, gap: NAME_GAP },
        { lines: details, gap: fontSize * LINE_HEIGHT },
    ];
    for (const { lines, gap } of blocks) {
        if (!lines.length) continue;
        if (parts.length) top += gap;
        parts.push(
            textLines(
                { lines, fontSize, x, y: top, width, align: "start", color },
                text,
            ),
        );
        top += lines.length * fontSize * LINE_HEIGHT;
    }
    const credit = content.credit?.trim()
        ? wrap(content.credit.trim(), width, CREDIT_FONT_SIZE, false, measure)
        : [];
    if (credit.length) {
        if (parts.length) top += fontSize * LINE_HEIGHT;
        parts.push(
            `<g opacity="${CREDIT_OPACITY}">${textLines(
                {
                    lines: credit,
                    fontSize: CREDIT_FONT_SIZE,
                    x,
                    y: top,
                    width,
                    align: "start",
                    color,
                },
                text,
            )}</g>`,
        );
        top += credit.length * CREDIT_FONT_SIZE * LINE_HEIGHT;
    }
    if (!parts.length) return { height: 0, svg: "" };
    return {
        // Whole pixels, so fractional line heights leave no sliver of a row.
        height: Math.ceil(top + TITLE_BLOCK_PADDING - bottom),
        svg: `<g data-title-block="">${parts.join("")}</g>`,
    };
}

/* ---------------- the document */

/** Wrap `body` in the opacity a step gives it; nothing when it is hidden. */
function present(
    body: string,
    presence: keyof typeof PRESENCE_OPACITY | undefined,
) {
    if (!presence || presence === "shown" || !body) return body;
    if (presence === "hidden") return "";
    return `<g opacity="${PRESENCE_OPACITY[presence]}">${body}</g>`;
}

/**
 * The view as a standalone SVG document: the canvas `frame` with what the
 * graph draws in it at `step`, and the title block below. Items the step
 * fades draw at its opacity and items it hides are left out. The `<title>`
 * is the view's title, and every label is real `<text>`.
 */
export function exportSvg({
    graph,
    step,
    frame,
    titleBlock: content,
    text,
}: ExportInput): ExportedSvg {
    const boundaries = graph.boundaries.map((box) =>
        present(boundary(box, text), step?.boundaries[box.id]),
    );
    const lines = graph.edges.map((edge) =>
        present(edgeLine(edge), step?.edges[edge.key]),
    );
    const labels = graph.edges.map((edge) =>
        present(edgeLabel(edge, graph.background, text), step?.edges[edge.key]),
    );
    const elements = graph.elements.map((box) =>
        present(element(box, text), step?.elements[box.id]),
    );
    const band = titleBlock(content, frame, graph.color, text);
    const width = frame.width;
    const height = frame.height + band.height;
    const style = text.fontFaces ? `<style>${text.fontFaces}</style>` : "";
    const svg = [
        `<svg xmlns="http://www.w3.org/2000/svg" ${attrs({
            width,
            height,
            viewBox: `${svgNumber(frame.x)} ${svgNumber(frame.y)} ${svgNumber(width)} ${svgNumber(height)}`,
            "font-family": text.family,
        })}>`,
        `<title>${escapeXml(graph.title)}</title>`,
        style,
        // The canvas and the band under it, in the scheme's canvas color.
        `<rect ${attrs({ x: frame.x, y: frame.y, width, height, fill: graph.background })}/>`,
        // A sequence diagram's layers sit around its messages, as on the canvas.
        sequenceLayer(graph.sequence?.back, step),
        ...boundaries,
        ...lines,
        ...labels,
        sequenceLayer(graph.sequence?.front, step),
        ...elements,
        band.svg,
        "</svg>",
    ].join("");
    return { svg, width, height };
}
