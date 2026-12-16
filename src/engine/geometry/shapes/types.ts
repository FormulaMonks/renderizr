/**
 * The data a shape's geometry is made of (spec 9.4): plain JSON, in
 * coordinates local to the element with (0, 0) at its top-left and y down.
 */

export type Point = { x: number; y: number };

export type Rect = { x: number; y: number; width: number; height: number };

export type Side = "top" | "right" | "bottom" | "left";

/** On the side's own axis: x for top and bottom, y for left and right. */
export type Span = { from: number; to: number };

export type Shape =
    | "Box"
    | "RoundedBox"
    | "Circle"
    | "Ellipse"
    | "Hexagon"
    | "Diamond"
    | "Cylinder"
    | "Bucket"
    | "Pipe"
    | "Person"
    | "Robot"
    | "Folder"
    | "WebBrowser"
    | "Window"
    | "MobileDevicePortrait"
    | "MobileDeviceLandscape"
    | "Component"
    | "Shell"
    | "Terminal";

/**
 * Arc points are `center + (rx·cos θ, ry·sin θ)` for θ in radians from `start`
 * up to `end`; rising θ runs clockwise on screen, as every outline is walked.
 */
export type Segment =
    | { kind: "line"; from: Point; to: Point }
    | {
          kind: "arc";
          center: Point;
          rx: number;
          ry: number;
          start: number;
          end: number;
      };

/** Named after what each takes from the style; `paint.ts` maps them. */
export type Paint = "body" | "frame" | "screen" | "ink" | "rule" | "grille";

export type ShapePart = { d: string; paint: Paint };

export type ShapeGeometry = {
    shape: Shape;
    width: number;
    height: number;
    /** Back to front. */
    parts: ShapePart[];
    /** The focus ring and hit area. */
    outline: string;
    /** Walked clockwise. */
    segments: Segment[];
    /** The label template adds its 30 side padding inside it (spec 9.2). */
    content: Rect;
    spans: Record<Side, Span>;
};
