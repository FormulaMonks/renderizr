/**
 * Canvas geometry for edit mode with Structurizr Local's numbers (spec 14,
 * 15), and the frame of an export (ADR 21).
 */
import { MIN_CANVAS_SIDE } from "../../model/canvas";
import type { CanvasCommand } from "../contract";
import type { Bounds, Size } from "./bounds";
import type { Point } from "./shapes/types";

export type { CanvasCommand };

export const CANVAS_STEP = 100;

/** Half of it goes on each side. */
export const AUTO_MARGIN = 400;

/** Decrease stops at the minimum, below which a canvas shows as 2000 again. */
export function resizedCanvas(
    command: CanvasCommand,
    canvas: Size,
    content: Bounds,
): Size {
    switch (command) {
        case "decrease":
            return {
                width: Math.max(MIN_CANVAS_SIDE, canvas.width - CANVAS_STEP),
                height: Math.max(MIN_CANVAS_SIDE, canvas.height - CANVAS_STEP),
            };
        case "increase":
            return {
                width: canvas.width + CANVAS_STEP,
                height: canvas.height + CANVAS_STEP,
            };
        case "auto":
            return {
                width: Math.ceil(content.width) + AUTO_MARGIN,
                height: Math.ceil(content.height) + AUTO_MARGIN,
            };
    }
}

export const centeringShift = (canvas: Size, content: Bounds): Point => ({
    x: Math.round((canvas.width - content.width) / 2 - content.x) || 0,
    y: Math.round((canvas.height - content.height) / 2 - content.y) || 0,
});

const clamp = (value: number, low: number, high: number) =>
    Math.min(Math.max(value, low), Math.max(low, high));

/** A box larger than the canvas goes to its top-left corner. */
export const clampBox = (point: Point, size: Size, canvas: Size): Point => ({
    x: clamp(point.x, 0, canvas.width - size.width),
    y: clamp(point.y, 0, canvas.height - size.height),
});

export const clampPoint = (point: Point, canvas: Size): Point => ({
    x: clamp(point.x, 0, canvas.width),
    y: clamp(point.y, 0, canvas.height),
});

/** Without a stored canvas, the one Auto would set, centered on `content`. */
export function exportFrame(stored: Size | undefined, content: Bounds): Bounds {
    if (stored) return { x: 0, y: 0, ...stored };
    const size = resizedCanvas("auto", content, content);
    return {
        x: content.x - (size.width - content.width) / 2,
        y: content.y - (size.height - content.height) / 2,
        ...size,
    };
}
