/**
 * The registry of the 19 Structurizr shapes (spec 9.4). Each shape's
 * proportions live in its own module; the shared ray math in `outline.ts`.
 */

import { box, roundedBox } from "./box";
import { bucket, cylinder, cylinderWithLid, pipe } from "./cylinder";
import { circle, ellipse } from "./ellipse";
import { person, robot } from "./figure";
import { component, folder } from "./folder";
import { mobileDeviceLandscape, mobileDevicePortrait } from "./mobile";
import {
    finish,
    type ShapeBuilder,
    type SizeRule,
    squareFromWidth,
} from "./outline";
import { diamond, hexagon, regularHexagon } from "./polygon";
import type { Shape, ShapeGeometry } from "./types";
import { shell, terminal, webBrowser, window } from "./window";

/** `size` is set when upstream derives the box whatever the style says. */
type ShapeEntry = { build: ShapeBuilder; size?: SizeRule };

const SHAPE_REGISTRY: Record<Shape, ShapeEntry> = {
    Box: { build: box },
    RoundedBox: { build: roundedBox },
    Circle: { build: circle, size: squareFromWidth },
    Ellipse: { build: ellipse },
    Hexagon: { build: hexagon, size: regularHexagon },
    Diamond: { build: diamond, size: squareFromWidth },
    Cylinder: { build: cylinder },
    Bucket: { build: bucket },
    Pipe: { build: pipe },
    Person: { build: person, size: squareFromWidth },
    Robot: { build: robot, size: squareFromWidth },
    Folder: { build: folder },
    WebBrowser: { build: webBrowser },
    Window: { build: window },
    MobileDevicePortrait: { build: mobileDevicePortrait },
    MobileDeviceLandscape: { build: mobileDeviceLandscape },
    Component: { build: component },
    Shell: { build: shell },
    Terminal: { build: terminal },
};

export const SHAPES = Object.keys(SHAPE_REGISTRY) as readonly Shape[];

export function isShape(name: string): name is Shape {
    return Object.hasOwn(SHAPE_REGISTRY, name);
}

/**
 * An unknown name draws as a Box, as upstream does. `strokeWidth` only moves
 * the panel of WebBrowser, Window and Terminal, which upstream insets by it.
 */
export function shapeGeometry(
    shape: string,
    width: number,
    height: number,
    strokeWidth = 2,
): ShapeGeometry {
    const name = isShape(shape) ? shape : "Box";
    return finish(
        name,
        width,
        height,
        SHAPE_REGISTRY[name].build(width, height, strokeWidth),
    );
}

export function shallowCylinder(
    width: number,
    height: number,
    lid: number,
    strokeWidth = 2,
): ShapeGeometry {
    return finish(
        "Cylinder",
        width,
        height,
        cylinderWithLid(lid)(width, height, strokeWidth),
    );
}

/**
 * Breaks spec 9.1's "exactly its style's width × height" for Structurizr
 * parity: stored layouts were made against upstream's derived box.
 */
export function shapeSize(
    shape: string,
    width: number,
    height: number,
): { width: number; height: number } {
    const size = isShape(shape) ? SHAPE_REGISTRY[shape].size : undefined;
    return size ? size(width, height) : { width, height };
}
