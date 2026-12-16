/**
 * The End markers a Mermaid edge can draw (spec: End markers);
 * `engine/geometry/markers.ts` draws them.
 */

/** `none` first. */
export const END_MARKERS = [
    "none",
    "arrow",
    "openArrow",
    "circle",
    "cross",
    "zeroOrOne",
    "one",
    "zeroOrMore",
    "oneOrMore",
] as const;

export type EndMarker = (typeof END_MARKERS)[number];

export const isEndMarker = (name: string): name is EndMarker =>
    (END_MARKERS as readonly string[]).includes(name);
