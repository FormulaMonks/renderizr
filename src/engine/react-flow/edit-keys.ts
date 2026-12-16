/**
 * The island's keys in editing (spec 13.3, 17.2), read by physical key so
 * Option's characters on macOS don't get in the way.
 */

import type { AlignEdge, DistributeAxis } from "../geometry/arrange";
import type { Point } from "../geometry/shapes/types";

/** Arrow-key nudge steps, plain and with Shift (spec 13.3). */
export const NUDGE_STEP = 5;

export const NUDGE_STEP_LARGE = 50;

export type EditKey =
    | { command: "align"; edge: AlignEdge }
    | { command: "distribute"; axis: DistributeAxis }
    | { command: "selectAll" }
    | { command: "nudge"; step: Point };

const ALIGN_KEYS: Partial<Record<string, AlignEdge>> = {
    KeyA: "left",
    KeyH: "center",
    KeyD: "right",
    KeyW: "top",
    KeyV: "middle",
    KeyS: "bottom",
};

const DISTRIBUTE_KEYS: Partial<Record<string, DistributeAxis>> = {
    KeyH: "horizontal",
    KeyV: "vertical",
};

const NUDGE_KEYS: Partial<Record<string, Point>> = {
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
};

export type KeyPress = Pick<
    KeyboardEvent,
    "code" | "altKey" | "shiftKey" | "ctrlKey" | "metaKey"
>;

export function editKey(event: KeyPress): EditKey | null {
    const mod = event.ctrlKey || event.metaKey;
    if (event.altKey) {
        if (mod) return null;
        if (event.shiftKey) {
            const axis = DISTRIBUTE_KEYS[event.code];
            return axis ? { command: "distribute", axis } : null;
        }
        const edge = ALIGN_KEYS[event.code];
        return edge ? { command: "align", edge } : null;
    }
    if (mod)
        return event.code === "KeyA" && !event.shiftKey
            ? { command: "selectAll" }
            : null;
    const way = NUDGE_KEYS[event.code];
    if (!way) return null;
    const by = event.shiftKey ? NUDGE_STEP_LARGE : NUDGE_STEP;
    return { command: "nudge", step: { x: way.x * by, y: way.y * by } };
}

export type EditKeyCommands = {
    align?(edge: AlignEdge): void;
    distribute?(axis: DistributeAxis): void;
    nudge?(step: Point): void;
    selectAll?(): void;
};
