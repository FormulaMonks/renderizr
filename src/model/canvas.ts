/**
 * The canvas (spec 14): the area that frames an export and that edit mode
 * draws behind the view, sized as Structurizr Local sizes it.
 */

import type { Dimensions, EditedLayout } from "./edited-layout";
import type { ModelView } from "./types";

/** In pixels, from `com.structurizr.view.PaperSize`. */
export const PAPER_SIZES: Readonly<Record<string, Dimensions>> = {
    A6_Portrait: { width: 1240, height: 1748 },
    A6_Landscape: { width: 1748, height: 1240 },
    A5_Portrait: { width: 1748, height: 2480 },
    A5_Landscape: { width: 2480, height: 1748 },
    A4_Portrait: { width: 2480, height: 3508 },
    A4_Landscape: { width: 3508, height: 2480 },
    A3_Portrait: { width: 3508, height: 4961 },
    A3_Landscape: { width: 4961, height: 3508 },
    A2_Portrait: { width: 4961, height: 7016 },
    A2_Landscape: { width: 7016, height: 4961 },
    A1_Portrait: { width: 7016, height: 9933 },
    A1_Landscape: { width: 9933, height: 7016 },
    A0_Portrait: { width: 9933, height: 14043 },
    A0_Landscape: { width: 14043, height: 9933 },
    Letter_Portrait: { width: 2550, height: 3300 },
    Letter_Landscape: { width: 3300, height: 2550 },
    Legal_Portrait: { width: 2550, height: 4200 },
    Legal_Landscape: { width: 4200, height: 2550 },
    Slide_4_3: { width: 3306, height: 2480 },
    Slide_16_9: { width: 3508, height: 1973 },
    Slide_16_10: { width: 3508, height: 2193 },
};

export const DEFAULT_CANVAS_SIDE = 2000;

/** A shorter side shows as `DEFAULT_CANVAS_SIDE`, as in Structurizr Local. */
export const MIN_CANVAS_SIDE = 500;

const isDimensions = (value: unknown): value is Dimensions =>
    typeof value === "object" &&
    value !== null &&
    Number.isFinite((value as Dimensions).width) &&
    Number.isFinite((value as Dimensions).height);

const side = (value: number) =>
    value < MIN_CANVAS_SIDE ? DEFAULT_CANVAS_SIDE : Math.trunc(value);

/** `undefined` without dimensions or a paper size: an export frames Auto. */
export function storedCanvasOf(
    view: ModelView,
    edited?: EditedLayout,
): Dimensions | undefined {
    const paperSize =
        edited?.paperSize !== undefined ? edited.paperSize : view.paperSize;
    const dimensions =
        edited?.dimensions ??
        (isDimensions(view.dimensions) ? view.dimensions : undefined) ??
        (typeof paperSize === "string" ? PAPER_SIZES[paperSize] : undefined);
    if (!dimensions) return undefined;
    return { width: side(dimensions.width), height: side(dimensions.height) };
}

export function canvasOf(view: ModelView, edited?: EditedLayout): Dimensions {
    return (
        storedCanvasOf(view, edited) ?? {
            width: DEFAULT_CANVAS_SIDE,
            height: DEFAULT_CANVAS_SIDE,
        }
    );
}
