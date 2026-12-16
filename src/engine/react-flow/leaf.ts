/**
 * Icon-only elements (ADR 34): in a deployment view with a provider style,
 * an element draws its box at zero opacity, its icon on top and its name
 * below in the provider style's foreground, with no description. Its box
 * keeps a fixed width and its icon a fixed place, so stored coordinates
 * line icons up (ADR 17); a fitted box inside it lets layout, boundaries
 * and edit mode's selection see the icon and its name, not a box nobody
 * sees. An element with no icon draws a fallback icon by its type
 * (`fallback-icons.ts`).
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
import type { ProviderStyle } from "./provider-style";

/**
 * The width an icon-only element's text wraps in, padding included: 240,
 * so a bold name in Inter keeps a word like "Application" on one line in
 * the 180-wide column left inside `SIDE_PADDING`.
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
 * Where a browser may break `word` after a hyphen: after a `-` that follows
 * a character of the word and comes before one that is neither a digit nor
 * another hyphen (Unicode line breaking keeps `db-0` and `-x` whole).
 */
const HYPHEN_BREAK = /(?<=[^-]-)(?=[^\d-])/;

/**
 * `text` broken into lines no wider than `width`, the way a browser breaks
 * an icon-only element's name or metadata: at every newline (real or the
 * literal `\n`), between words, and after a hyphen inside a word, so
 * `orders-api-gateway` wraps where a split at spaces sees one word. A piece
 * wider than `width` gets a line of its own.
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
            word.split(HYPHEN_BREAK).forEach((piece, index) => {
                const joint = line && index === 0 ? " " : "";
                const longer = `${line}${joint}${piece}`;
                if (line && measure(longer, fontSize, bold) > width) {
                    lines.push(line);
                    line = piece;
                } else {
                    line = longer;
                }
            });
        }
        lines.push(line);
    }
    return lines;
}

/** An icon-only element's text column, and the height of its lines. */
function leafText(
    text: { name: string; metadata: string },
    width: number,
    fontSize: number,
    measure: MeasureText,
) {
    const nameSize = textSize(fontSize * NAME_SCALE);
    const metadataSize = textSize(fontSize * METADATA_SCALE);
    const name = wrapLeafLines(text.name, width, nameSize, true, measure);
    const metadata = text.metadata
        ? wrapLeafLines(text.metadata, width, metadataSize, false, measure)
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
 * An icon-only element's box (ADR 17, ADR 34): `LEAF_WIDTH` wide, its icon
 * centered `ICON_TOP_GAP` below its top, its name and metadata below and as
 * much room again under them, so stored coordinates mean the same whatever
 * the name: equal `y` lines up icons and equal `x` lines up columns.
 * `fitted` is the box fitted to what it draws, relative to the box: as
 * wide as its icon or its widest line in a 180-wide column, and as tall as
 * its icon, name, metadata and indicator row. Layout, boundaries and edit
 * mode's selection go by the fitted box.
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
    const width = Math.ceil(
        Math.min(widest, column) + 2 * SIDE_PADDING + LEAF_SLACK,
    );
    const height = label + row + 2 * ICON_TOP_GAP;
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

/** An element drawn icon-only: its style, metadata line and fallback. */
export type Leaf = {
    style: ElementStyle;
    /** The line under its name: empty unless one is set for it. */
    metadata: string;
    /** Whether it draws a fallback icon, having none of its own. */
    fallback: boolean;
};

/**
 * `element` drawn icon-only under `provider`, from `style`, its theme and
 * workspace styles resolved (and its icon chosen): the box at zero
 * opacity in any shape as a `Box`, the icon on top, its own or a fallback,
 * the name in the first listed provider style's foreground unless the
 * workspace's own styles color it, no description, and `metadata` as its
 * metadata line.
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
        model.getAllTagsForElement(element),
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
 * Where an icon-only element's icon sits, relative to its box (`leafSize`):
 * centered across it, `ICON_TOP_GAP` below its top. Edges end on this
 * rect, so they touch the icon and not the box nobody sees.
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
 * anchor group-first layout lines neighbors up on (`provider-layout.ts`),
 * and edit mode's middle line. It follows `iconRect`.
 */
export function iconAnchor(box: Parameters<typeof iconRect>[0]): number {
    const icon = iconRect(box);
    return icon.y + icon.height / 2;
}

/**
 * How far below `box`'s top edit mode's middle line sits, when it is not
 * half its height: an icon-only element's icon center (ADR 34), which
 * middle align, middle snapping and vertical distribute line up.
 */
export const middleOf = (
    box: Parameters<typeof iconRect>[0] & { iconOnly?: true; icon?: string },
): number | undefined =>
    box.iconOnly && box.icon ? iconAnchor(box) : undefined;

/**
 * Where an icon-only element's name and metadata sit, relative to its box:
 * from just below the icon to the bottom of its fitted box, across the
 * text column and a little past it, since a browser's text runs slightly
 * wider than an estimate. The router keeps edges out of it.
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
