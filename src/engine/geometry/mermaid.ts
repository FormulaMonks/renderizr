/**
 * Mermaid node sizes (spec: Flowchart and ERD layout), scaled from Mermaid's
 * 16 px to Renderizr's 24 px, then grown until the label template fits.
 */

import { MERMAID_SCALE, type MermaidShape } from "../../model/index";
import type { MeasureText } from "./boundary";
import type { Bounds, Size } from "./bounds";
import { INDICATOR_INSET, indicatorRowWidth } from "./indicators";
import {
    INDICATOR_ROW_HEIGHT,
    LINE_HEIGHT,
    NAME_SCALE,
    SIDE_PADDING,
    textSize,
} from "./label";
import { shapeGeometry } from "./shapes/index";

export const MERMAID_GROUP_PADDING = 12;

/** Mermaid adds this inside a subgraph laid out on its own. */
export const MERMAID_RANK_BONUS = 25 * MERMAID_SCALE;

/** Above and below; Mermaid pads twice that at each side. */
const PADDING = 15 * MERMAID_SCALE;

const SQUARE: ReadonlySet<MermaidShape> = new Set(["Diamond", "Circle"]);

export type MermaidFont = { bold: boolean; family?: string };

const NAME_FONT: MermaidFont = { bold: true };

export const nameIsBold = (weight: string | undefined) =>
    weight === undefined || /^(bold|bolder|[6-9]00)$/i.test(weight.trim());

export function mermaidLabelSize(
    label: string,
    fontSize: number,
    measure: MeasureText,
    font: MermaidFont = NAME_FONT,
): Size {
    const size = textSize(fontSize * NAME_SCALE);
    const lines = label.split("\n");
    return {
        width: Math.max(
            0,
            ...lines.map((line) => measure(line, size, font.bold, font.family)),
        ),
        height: lines.length * size * LINE_HEIGHT,
    };
}

/**
 * On a cylinder with indicators the template ends short of the bottom lid,
 * so the row sits above the curve (spec: Activation targets).
 */
export function mermaidLabelHeight(
    shape: MermaidShape,
    content: Bounds,
    indicators: boolean,
): number {
    if (!indicators || shape !== "Cylinder") return content.height;
    return content.height - Math.max(0, content.y - INDICATOR_INSET);
}

/**
 * Mermaid's rule for the shape (`question.ts`, `circle.ts`), then grown to fit
 * the label. The indicator row counts as label height in every rule.
 */
export function mermaidNodeSize(
    shape: MermaidShape,
    label: string,
    fontSize: number,
    measure: MeasureText,
    indicators = 0,
    font: MermaidFont = NAME_FONT,
): Size {
    const text = mermaidLabelSize(label, fontSize, measure, font);
    const row = indicators > 0 ? INDICATOR_ROW_HEIGHT : 0;
    const needed = row
        ? {
              width: Math.max(
                  text.width + 2 * SIDE_PADDING,
                  indicatorRowWidth(indicators),
              ),
              height: text.height + 2 * PADDING + row,
          }
        : { width: text.width + 2 * SIDE_PADDING, height: text.height };
    let width = text.width + 4 * PADDING;
    let height = text.height + row + 2 * PADDING;
    if (shape === "Diamond")
        width = height = text.width + text.height + row + 2 * PADDING;
    // The row moves a circle's label up, so it needs room at its sides.
    if (shape === "Circle") width = height = text.width + row + 2 * PADDING;
    if (shape === "Hexagon") width = text.width + 2 * PADDING + height / 2;
    if (shape === "Cylinder") height += 2 * PADDING;

    for (let pass = 0; pass < 3; pass++) {
        const { content } = shapeGeometry(shape, width, height);
        const wide = needed.width / content.width;
        const tall =
            needed.height / mermaidLabelHeight(shape, content, row > 0);
        const grow = Math.max(wide, tall);
        if (grow <= 1) break;
        width *= wide > 1 ? wide : 1;
        height *= tall > 1 ? tall : 1;
        if (SQUARE.has(shape)) width = height = Math.max(width, height);
    }
    return { width: Math.ceil(width), height: Math.ceil(height) };
}
