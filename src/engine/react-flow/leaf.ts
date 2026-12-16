/**
 * Icon-only elements (ADR 34): a fixed-width box with its icon in a fixed
 * place (ADR 17), and a fitted box for layout and selection.
 */
import type {
    ColorScheme,
    ElementStyle,
    ModelElement,
    WorkspaceModel,
} from "../../model/index";
import { ownElementStyle } from "../../model/index";
import type { MeasureText } from "../geometry/boundary";
import {
    breakLines,
    ICON_SIZE,
    ICON_TOP_GAP,
    INDICATOR_ROW_HEIGHT,
    LINE_HEIGHT,
    METADATA_SCALE,
    NAME_GAP,
    NAME_SCALE,
    SIDE_PADDING,
    textSize,
} from "../geometry/label";
import { fallbackIcon } from "./fallback-icons";
import { authorTags, type ProviderStyle } from "./provider-style";

/**
 * The width an icon-only element's text wraps in, padding included: wide
 * enough that a bold "Application" in Inter keeps to one line.
 */
export const LEAF_WIDTH = 240;

/** The font size an icon-only element's name and metadata scale from. */
const LEAF_FONT_SIZE = 18;

/**
 * Room left around an icon-only element's icon and text, past the text
 * column's padding: a browser's text runs slightly wider than an estimate.
 */
const LEAF_SLACK = 6;

/**
 * Where a browser breaks a word after a hyphen; Unicode line breaking keeps
 * `db-0` and `-x` whole.
 */
const HYPHEN_BREAK = /(?<=[^-]-)(?=[^\d-])/;

/**
 * `text` broken into lines no wider than `width` the way a browser breaks
 * them: at newlines, between words and after a hyphen inside a word.
 */
export function wrapLeafLines(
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
            for (const [index, piece] of word.split(HYPHEN_BREAK).entries()) {
                const joint = line && index === 0 ? " " : "";
                const longer = `${line}${joint}${piece}`;
                if (line && measure(longer, fontSize, bold) > width) {
                    lines.push(line);
                    line = piece;
                } else {
                    line = longer;
                }
            }
        }
        lines.push(line);
    }
    return lines;
}

/**
 * `lines` with each line wider than `width` broken between characters, as
 * CSS `overflow-wrap: break-word` breaks a word too long for its column.
 */
export function breakOverlong(
    lines: string[],
    width: number,
    fontSize: number,
    bold: boolean,
    measure: MeasureText,
): string[] {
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

/** The lines the page breaks an icon-only element's name or description into. */
const leafLines = (
    text: string,
    width: number,
    fontSize: number,
    bold: boolean,
    measure: MeasureText,
) =>
    breakOverlong(
        wrapLeafLines(text, width, fontSize, bold, measure),
        width,
        fontSize,
        bold,
        measure,
    );

/** An icon-only element's text column, and the height of its lines. */
function leafText(
    text: { name: string; metadata: string },
    width: number,
    fontSize: number,
    measure: MeasureText,
) {
    const nameSize = textSize(fontSize * NAME_SCALE);
    const metadataSize = textSize(fontSize * METADATA_SCALE);
    const name = leafLines(text.name, width, nameSize, true, measure);
    const metadata = text.metadata
        ? leafLines(text.metadata, width, metadataSize, false, measure)
        : [];
    const height =
        name.length * nameSize * LINE_HEIGHT +
        (metadata.length
            ? NAME_GAP + metadata.length * metadataSize * LINE_HEIGHT
            : 0);
    const widest = Math.max(
        ...name.map((line) => measure(line, nameSize, true)),
        ...metadata.map((line) => measure(line, metadataSize, false)),
    );
    return { height, widest };
}

/** A rect relative to an element's top-left. */
type Rect = { x: number; y: number; width: number; height: number };

/**
 * An icon-only element's box (ADR 17, ADR 34), the same whatever its name
 * so equal `y` lines up icons, and the `fitted` box of what it draws.
 */
export function leafSize(
    leaf: {
        name: string;
        metadata: string;
        icon: boolean;
        /** Whether it draws an indicator row below its label. */
        indicators?: boolean;
    },
    measure: MeasureText,
): { width: number; height: number; fitted: Rect } {
    const column = LEAF_WIDTH - 2 * SIDE_PADDING;
    const text = leafText(leaf, column, LEAF_FONT_SIZE, measure);
    const widest = Math.max(leaf.icon ? ICON_SIZE : 0, text.widest);
    const label = (leaf.icon ? ICON_SIZE + ICON_TOP_GAP : 0) + text.height;
    const row = leaf.indicators ? INDICATOR_ROW_HEIGHT : 0;
    // Unrounded: rounding up turns the hundredths a browser and the CLI
    // measure apart by into a whole unit of layout.
    const width = Math.min(widest, column) + 2 * SIDE_PADDING + LEAF_SLACK;
    const height = Math.ceil(label + row + 2 * ICON_TOP_GAP);
    const top = ICON_TOP_GAP - LEAF_SLACK;
    return {
        width: LEAF_WIDTH,
        height,
        fitted: {
            x: (LEAF_WIDTH - width) / 2,
            y: top,
            width,
            height: height - 2 * top,
        },
    };
}

/**
 * `box`'s fitted box in model units (`leafSize`): what an icon-only element
 * draws, and the whole box for any other element.
 */
export function fittedBox(box: {
    x: number;
    y: number;
    width: number;
    height: number;
    fitted?: Rect;
}): Rect {
    const { x, y, fitted } = box;
    return fitted
        ? {
              x: x + fitted.x,
              y: y + fitted.y,
              width: fitted.width,
              height: fitted.height,
          }
        : { x, y, width: box.width, height: box.height };
}

/** An element drawn icon-only: its style, description line and fallback. */
export type Leaf = {
    style: ElementStyle;
    /** The line under its name: empty unless one is set for it. */
    metadata: string;
    /** Whether it draws a fallback icon, having none of its own. */
    fallback: boolean;
};

/**
 * `element` drawn icon-only under `provider` from its resolved `style`:
 * an invisible `Box`, its icon on top, its name in the foreground.
 */
export function leafOf(
    model: WorkspaceModel,
    element: ModelElement,
    style: ElementStyle,
    scheme: ColorScheme,
    provider: ProviderStyle,
    metadata = "",
): Leaf {
    const [first] = provider.catalogs;
    const own = ownElementStyle(
        model,
        authorTags(model.getAllTagsForElement(element)),
        scheme,
    );
    const icon = style.icon || fallbackIcon(element.type);
    return {
        style: {
            ...style,
            width: LEAF_WIDTH,
            fontSize: LEAF_FONT_SIZE,
            ...(icon && { icon }),
            shape: "Box",
            iconPosition: "Top",
            opacity: 0,
            color: own.color ?? first.foreground[scheme],
            metadata: Boolean(metadata),
            description: false,
        },
        metadata,
        fallback: !style.icon && Boolean(icon),
    };
}

/**
 * Where an icon-only element's icon sits, relative to its box (`leafSize`);
 * edges end on it, not on the invisible box.
 */
export function iconRect(box: { content: Rect }): Rect {
    return {
        x: box.content.x + (box.content.width - ICON_SIZE) / 2,
        y: box.content.y + ICON_TOP_GAP,
        width: ICON_SIZE,
        height: ICON_SIZE,
    };
}

/**
 * How far below an icon-only element's top its icon's center sits: the
 * line group-first layout and edit mode's middle line up on.
 */
export function iconAnchor(box: Parameters<typeof iconRect>[0]): number {
    const icon = iconRect(box);
    return icon.y + icon.height / 2;
}

/** Whether `box` draws icon-only with an icon to line up and end edges on. */
export const isIconOnly = (box: { iconOnly?: true; icon?: string }) =>
    Boolean(box.iconOnly && box.icon);

/**
 * How far below `box`'s top edit mode's middle line sits, when it is not
 * half its height: an icon-only element's icon center (ADR 34).
 */
export const middleOf = (
    box: Parameters<typeof iconRect>[0] & { iconOnly?: true; icon?: string },
): number | undefined => (isIconOnly(box) ? iconAnchor(box) : undefined);

/**
 * Where an icon-only element's name and description line sit, a little
 * wider than the estimate; the router keeps edges out of it.
 */
export function nameRect(box: { content: Rect; fitted?: Rect }): Rect {
    const icon = iconRect(box);
    const fitted = box.fitted ?? box.content;
    const inset = SIDE_PADDING - LEAF_SLACK;
    const top = icon.y + icon.height + 2;
    return {
        x: fitted.x + inset,
        y: top,
        width: fitted.width - 2 * inset,
        height: fitted.y + fitted.height - top,
    };
}
