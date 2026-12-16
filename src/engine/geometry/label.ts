/**
 * The element label template (spec 9.1 to 9.3): how much of it fits a content
 * area that never grows. The island measures; nothing here touches the DOM.
 */

import {
    INDICATOR_INSET,
    INDICATOR_MARGIN,
    INDICATOR_SIZE,
} from "./indicators";

export type IconPosition = "Top" | "Bottom" | "Left";

/** A multiple of the font size. */
export const LINE_HEIGHT = 1.2;

/** Multiples of the element's `fontSize`. */
export const NAME_SCALE = 1.4;

export const METADATA_SCALE = 0.7;

/**
 * Chrome on Linux floors text sizes to a 64th of a pixel; a quarter pixel
 * measures the same there, on macOS and in the CLI's fontkit.
 */
export const textSize = (size: number): number => Math.round(size * 4) / 4;

export const NAME_GAP = 8;

export const DESCRIPTION_GAP = 15;

export const SIDE_PADDING = 30;

/** Height when Top or Bottom, width when Left. */
export const ICON_SIZE = 60;

export const ICON_TOP_GAP = 10;

export const ICON_BOTTOM_GAP = 15;

/** The icon and its gap. */
export const ICON_LEFT_INSET = 75;

/** Spec 9.2. */
export type IconLayout = {
    beside: boolean;
    after: boolean;
    height: number;
    inset: number;
    margin: { top: number; bottom: number; right: number };
};

/** The one place the three positions are told apart. */
export const ICON_LAYOUTS: Record<IconPosition, IconLayout> = {
    Top: {
        beside: false,
        after: false,
        height: ICON_SIZE + ICON_TOP_GAP,
        inset: 0,
        margin: { top: 0, bottom: ICON_TOP_GAP, right: 0 },
    },
    Bottom: {
        beside: false,
        after: true,
        height: ICON_SIZE + ICON_BOTTOM_GAP,
        inset: 0,
        margin: { top: ICON_BOTTOM_GAP, bottom: 0, right: 0 },
    },
    Left: {
        beside: true,
        after: false,
        height: 0,
        inset: ICON_LEFT_INSET,
        margin: { top: 0, bottom: 0, right: ICON_LEFT_INSET - ICON_SIZE },
    },
};

const isIconPosition = (value: string): value is IconPosition =>
    Object.hasOwn(ICON_LAYOUTS, value);

/** Anything unrecognized draws as `Bottom`. */
export function iconPositionOf(value: string): IconPosition {
    return isIconPosition(value) ? value : "Bottom";
}

/** The literal `\n` breaks too (spec 9.3); stored names stay as written. */
export const breakLines = (text: string) => text.replace(/\\n/g, "\n");

/** For the accessible name and hover title, which carry what clamping hides. */
export function labelText(
    name: string,
    metadata: string,
    description: string,
): string {
    return [breakLines(name), metadata, breakLines(description)]
        .filter(Boolean)
        .join("\n");
}

export function textWidth(
    width: number,
    iconPosition: IconPosition,
    icon: boolean,
): number {
    const inset = icon ? ICON_LAYOUTS[iconPosition].inset : 0;
    return Math.max(0, width - 2 * SIDE_PADDING - inset);
}

export type FixedHeights = {
    name: number;
    metadata?: number;
};

export type LabelMeasure = FixedHeights & {
    height: number;
    fontSize: number;
    iconPosition: IconPosition;
    /** Measured with the icon even when it is dropped, so it can come back after a late web font (spec 9.5). */
    withIcon?: FixedHeights;
    description: boolean;
    /** The row sits at the bottom, above a Bottom icon (spec 9.2). */
    indicators?: boolean;
};

export type LabelFit = {
    icon: boolean;
    /** 0 leaves the description out. */
    descriptionLines: number;
    overflows: boolean;
};

const textHeight = ({ name, metadata }: FixedHeights) =>
    name + (metadata === undefined ? 0 : NAME_GAP + metadata);

export const INDICATOR_ROW_HEIGHT =
    INDICATOR_SIZE + INDICATOR_MARGIN + INDICATOR_INSET;

/**
 * The icon goes first when the fixed parts overflow (spec 9.1). A Left icon
 * changes the column width, so the caller remeasures when it flips.
 */
export function fitLabel(measure: LabelMeasure): LabelFit {
    const { fontSize, iconPosition, withIcon } = measure;
    const row = measure.indicators ? INDICATOR_ROW_HEIGHT : 0;
    const height = measure.height - row;
    const layout = ICON_LAYOUTS[iconPosition];
    const icon =
        withIcon !== undefined &&
        (layout.beside
            ? Math.max(ICON_SIZE, textHeight(withIcon))
            : textHeight(withIcon) + layout.height) <= height;
    const text = textHeight(measure);
    const fixed = text + (icon ? layout.height : 0);
    const room = height - fixed - DESCRIPTION_GAP;
    // Slack so floating-point noise doesn't cut a line that fits exactly.
    const lines = Math.floor((room + 1e-6) / (fontSize * LINE_HEIGHT));

    return {
        icon,
        descriptionLines: measure.description ? Math.max(0, lines) : 0,
        overflows: text > height,
    };
}
