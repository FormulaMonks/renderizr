/**
 * The selection in edit mode (spec 10.2, ADR 18). It lives in the engine and
 * is never saved or undone.
 */

import type { Bounds } from "../geometry/bounds";
import type { Point } from "../geometry/shapes/types";

/** Element ids in selection order, the reference element first. */
export type SelectionOrder = readonly string[];

export type SelectableBox = Bounds & { id: string };

/**
 * A click on a selected element keeps the selection, so a drag moves all of it.
 */
export function clickSelection(
    selection: SelectionOrder,
    id: string,
    modifier: boolean,
): SelectionOrder {
    const selected = selection.includes(id);
    if (modifier)
        return selected
            ? selection.filter((other) => other !== id)
            : [...selection, id];
    return selected ? selection : [id];
}

/**
 * A modifier-press leaves a selected element in until the release, so a
 * modifier-drag moves the whole selection (spec 10.1, 10.2).
 */
export function pressSelection(
    selection: SelectionOrder,
    id: string,
    modifier: boolean,
): { selection: SelectionOrder; toggleOnClick: boolean } {
    const toggleOnClick = modifier && selection.includes(id);
    return {
        selection: toggleOnClick
            ? selection
            : clickSelection(selection, id, modifier),
        toggleOnClick,
    };
}

export const insideMarquee = <Box extends Bounds>(
    boxes: readonly Box[],
    rect: Bounds,
): Box[] =>
    boxes.filter(
        (box) =>
            box.x >= rect.x &&
            box.y >= rect.y &&
            box.x + box.width <= rect.x + rect.width &&
            box.y + box.height <= rect.y + rect.height,
    );

const distanceTo = (box: Bounds, point: Point) =>
    Math.hypot(
        Math.max(box.x - point.x, 0, point.x - (box.x + box.width)),
        Math.max(box.y - point.y, 0, point.y - (box.y + box.height)),
    );

/**
 * Adds the elements inside nearest `corner` first, so it becomes the reference
 * element.
 */
export function marqueeSelection(
    kept: SelectionOrder,
    boxes: readonly SelectableBox[],
    rect: Bounds,
    corner: Point,
): SelectionOrder {
    const added = insideMarquee(boxes, rect)
        .filter((box) => !kept.includes(box.id))
        .map((box) => ({ id: box.id, distance: distanceTo(box, corner) }))
        .sort((a, b) => a.distance - b.distance)
        .map((box) => box.id);
    return [...kept, ...added];
}
