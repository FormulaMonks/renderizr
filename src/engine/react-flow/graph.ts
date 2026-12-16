/**
 * The geometry the React Flow island draws, as plain numbers (ADR 3): which
 * elements a view puts where, at what size and in what colors, and which
 * edges join them. Nothing here knows about React.
 *
 * Edge labels are measured first. Elements are then placed, leaving room
 * for those labels: where the view stores them, by Dagre when it stores
 * nowhere (spec 7.1, ADR 4), or around the stored ones when only some are
 * unplaced (spec 7.2, ADR 10). Boundaries are then derived from their
 * children, before React renders (spec 8, ADR 9). Every edge is then routed
 * by `routeView` (spec 10), through Dagre's vertices where the automatic
 * layout keeps them, then its label is placed along the route and its
 * arrowhead drawn at its target (spec 10.8, 10.10), or a Mermaid edge's End
 * markers at both ends (spec: End markers).
 */

import {
    collapsedIcon,
    collapsedMetadata,
    collapsedName,
    collapseNodes,
} from "./collapse";
import { schemeIcon } from "./scheme-icon";
import {
    animationOf,
    type BoundaryKind,
    canvasOf,
    carriesPerspective,
    type ColorScheme as ModelColorScheme,
    type EditedLayout,
    type ElementStyle,
    elementTargets,
    findBoundaryStyle,
    findElementStyle,
    findEnterpriseStyle,
    findGroupStyle,
    indicatorOf,
    findRelationshipStyle,
    findViewError,
    getMetadataForElement,
    getMetadataForRelationship,
    type ImageContent,
    type LayoutMode,
    type MermaidEdgeStyle,
    type MermaidNodeStyle,
    mermaidEdgeStyle,
    mermaidGroupStyle,
    mermaidNodeStyle,
    mermaidNodeTargets,
    type ModelElement,
    type PerspectiveItem,
    perspectiveNames,
    type ModelRelationship,
    type ModelView,
    relationshipKey,
    relationshipTargets,
    type ResolvedBoundary,
    type ResolvedRelationship,
    type ResolvedView,
    resolveView,
    SCHEME_DEFAULTS,
    storedCanvasOf,
    type TargetKind,
    type ViewAnimation,
    type WorkspaceModel,
} from "../../model/index";

import type { ColorScheme, Labels } from "../contract";
import {
    BOUNDARY_PADDING,
    type BoundaryInput,
    boundaryRadius,
    type DerivedBoundary,
    deriveBoundaries,
    estimateText,
    formatInstanceCount,
    labelHeightClearOf,
    type MeasureText,
    placeInstanceCount,
    type TextBlock,
} from "../geometry/boundary";
import { type Bounds, boundsOf, type Size } from "../geometry/bounds";
import {
    collapsedContent,
    type EntityLayout,
    layOutEntity,
} from "../geometry/entity";
import {
    type EdgeLabelLayout,
    edgeLabelText,
    layoutEdgeLabel,
    layoutLabelRoom,
    placeEdgeLabels,
} from "../geometry/edge-label";
import { indicatorKinds } from "../geometry/indicators";
import { type IconPosition, iconPositionOf } from "../geometry/label";
import { arrowheadPath, type LineStyle } from "../geometry/line";
import {
    type EndMarker,
    edgeMarkers,
    endFit,
    isEndMarker,
} from "../geometry/markers";
import {
    MERMAID_GROUP_PADDING,
    MERMAID_RANK_BONUS,
    mermaidLabelHeight,
    mermaidNodeSize,
    nameIsBold,
} from "../geometry/mermaid";
import {
    type RoutingEdge,
    type RoutingElement,
    type RoutingMode,
    routeView,
    routingModeOf,
} from "../geometry/routing/route-view";
import { shapeGeometry, shapeSize } from "../geometry/shapes/index";
import type {
    Point,
    Shape,
    ShapeGeometry,
    ShapePart,
} from "../geometry/shapes/types";
import { spaceBoundaries } from "../geometry/spacing";
import {
    type DeriveBoundaries,
    type Placement,
    placeUnplaced,
} from "../geometry/unplaced";
import {
    type CompoundGraph,
    type LayoutBoundary,
    type LayoutSettings,
    layOut,
    layOutClusters,
} from "../layout/automatic";
import { layOutGroupFirst, scaleSeparations } from "../layout/provider-layout";
import {
    drawSequence,
    type SequenceDrawing,
    type SequenceShape,
} from "./sequence-graph";
import { fallbackIcon, fallbackIconNotice } from "./fallback-icons";
import {
    fittedBox,
    iconAnchor,
    iconRect,
    leafOf,
    leafSize,
    nameRect,
} from "./leaf";
import {
    centersName,
    PROVIDER_BOUNDARY_PADDING,
    providerBoundaryStyle,
    providerEdgeStyle,
    providerStyleOf,
} from "./provider-style";

export type { Bounds, ColorScheme, Labels, TargetKind };

export type { Point };

/** What was activated: an element (or its boundary) or a relationship. */
export type ActivationType = "element" | "relationship";

/** The element or relationship an item activates. */
export type Activation = { type: ActivationType; id: string };

/**
 * What the reader can activate, by keyboard as by pointer (spec 6.2): an
 * element or an edge's label, by its node id or edge key, with what it
 * activates and the box focusing it brings on screen, in model units.
 */
export type FocusItem =
    | {
          type: "element" | "edge";
          id: string;
          activation: Activation;
          box: Bounds;
      }
    | {
          /**
           * An ERD entity's toggle, by its entity's element id, which flips
           * the entity rather than activating anything; `box` is the
           * entity's (spec: ERD entities).
           */
          type: "toggle";
          id: string;
          activation?: undefined;
          box: Bounds;
      };

export type ElementBox = {
    id: string;
    /** Top-left, in model units. */
    x: number;
    y: number;
    /** The box the shape is drawn in (`shapeSize`), not always the style's. */
    width: number;
    height: number;
    /** The shape drawn: the style's, or Box when it names none of the 19. */
    shape: Shape;
    /** What the outline is drawn as, back to front (spec 9.4). */
    parts: ShapePart[];
    name: string;
    metadata: string;
    description: string;
    background: string;
    stroke: string;
    strokeWidth: number;
    color: string;
    fontSize: number;
    /** A Mermaid node's own `font-family`, ahead of the diagram's. */
    fontFamily?: string;
    /** A Mermaid node's own `font-weight` for its name, bold otherwise. */
    fontWeight?: string;
    border: string;
    /** Real alpha on fill and stroke, 0 to 1; text and icon stay opaque. */
    opacity: number;
    /**
     * Set when the graph's perspective fades it, as a whole: it doesn't
     * carry the perspective. `stepStateOf` turns it into a faded presence.
     */
    faded?: true;
    /** A URL or, at runtime, a data URI. */
    icon?: string;
    /** Draw the icon on a light tile (`scheme-icon.ts`). */
    iconTile?: true;
    iconPosition: IconPosition;
    /**
     * Drawn icon-only in a provider style (ADR 34): the icon at a fixed
     * place in a 240-wide box, and edges ending on it (`leaf.ts`).
     */
    iconOnly?: true;
    /**
     * An icon-only element's box fitted to its icon and name, relative to
     * its top-left; layout and selection go by it (`leafSize`).
     */
    fitted?: Bounds;
    /**
     * The rect inside the box the label template fills, relative to the
     * box's top-left: the shape's content area (spec 9.4).
     */
    content: Bounds;
    /**
     * How tall the label may grow, centered in `content`: all of it, or less
     * on a deployment node so the label ends above its instance count, and
     * on a Mermaid cylinder so its indicator row clears the bottom lid.
     */
    labelHeight: number;
    /** A deployment node's `x<instances>`, bottom-right inside its box. */
    instances?: TextBlock;
    /** A Mermaid node's `click` tooltip, its hover title in place of its text. */
    tooltip?: string;
    /** An ERD entity's header, rows and toggle, drawn in place of the label. */
    entity?: EntityLayout;
    /**
     * The kind of each target activating it offers, in order (spec 6.1).
     * Empty: no indicators, no pointer cursor, not focusable.
     */
    targets: TargetKind[];
};

/** A boundary drawn around its children, with its label band (spec 8). */
export type BoundaryBox = DerivedBoundary & {
    kind: BoundaryKind;
    /** 0 for an outermost boundary; inner ones are drawn above outer ones. */
    depth: number;
    /** 20 for the RoundedBox family, square otherwise. */
    radius: number;
    background: string;
    stroke: string;
    strokeWidth: number;
    color: string;
    border: string;
    /** Real alpha on fill and stroke, 0 to 1; text and icon stay opaque. */
    opacity: number;
    icon?: string;
    /** Draw the icon on a light tile (`scheme-icon.ts`). */
    iconTile?: true;
};

/**
 * What the router ends `box`'s edges on: its outline, or, for an icon-only
 * element, its icon (ADR 34).
 */
function routingElement(
    box: ElementBox,
    geometry: ShapeGeometry,
): RoutingElement {
    if (!box.iconOnly || !box.icon)
        return { id: box.id, x: box.x, y: box.y, geometry };
    const icon = iconRect(box);
    return {
        id: box.id,
        x: box.x + icon.x,
        y: box.y + icon.y,
        // Never under the icon, where the name is.
        sides: ["top", "left", "right"],
        geometry: shapeGeometry(
            "Box",
            icon.width,
            icon.height,
            box.strokeWidth,
        ),
    };
}

/**
 * What the router keeps a provider view's edges out of but never ends one
 * on (ADR 34): icon-only names and boundary bands, ids under `obstacle:`.
 */
function providerObstacles(
    leaves: readonly ElementBox[],
    boundaries: readonly BoundaryBox[],
): RoutingElement[] {
    const obstacle = (id: string, r: Bounds): RoutingElement => ({
        id: `obstacle:${id}`,
        x: r.x,
        y: r.y,
        geometry: shapeGeometry("Box", r.width, r.height, 0),
    });
    const out: RoutingElement[] = leaves.map((box) => {
        const name = nameRect(box);
        return obstacle(`name:${box.id}`, {
            ...name,
            x: box.x + name.x,
            y: box.y + name.y,
        });
    });
    for (const b of boundaries) {
        const around = boundsOf(
            [b.name, b.iconBox].filter((p): p is Bounds => Boolean(p)),
        );
        if (!around) continue;
        out.push(
            obstacle(`band:${b.id}`, {
                x: b.x + around.x,
                y: b.y + around.y,
                width: around.width,
                height: around.height,
            }),
        );
    }
    return out;
}

/** An icon that reads in `scheme` beside text in `color`, and whether it needs a tile. */
function iconFor(
    icon: string | undefined,
    color: string,
    scheme: ModelColorScheme,
): { icon?: string; iconTile?: true } {
    if (!icon) return {};
    const { src, tile } = schemeIcon(
        icon,
        color,
        scheme === "Dark" ? "dark" : "light",
    );
    return { icon: src, ...(tile && { iconTile: true }) };
}

export type EdgeLine = {
    /** Unique within the graph: a dynamic view draws one relationship more than once. */
    key: string;
    /** The relationship's id, which a dynamic view may repeat. */
    id: string;
    sourceId: string;
    targetId: string;
    /** The source end, on the source's drawn outline: `route`'s first point. */
    source: Point;
    /** The target end, where the arrowhead's tip lands: `route`'s last point. */
    target: Point;
    /** The drawn route, as the points it passes through, source first. */
    route: Point[];
    /**
     * SVG path data for the line as drawn, curves and jump-overs included,
     * ending short of the arrowhead's tip by the thickness (`routeView`).
     */
    path: string;
    /**
     * SVG path data for what fills at the ends: the arrowhead, its tip on
     * `target`, or a Mermaid edge's filled End markers at either end.
     */
    arrowhead: string;
    /**
     * A Mermaid edge's stroked End markers at either end, drawn at the
     * line's thickness with no dashes; absent when it has none.
     */
    markerStroke?: string;
    /**
     * A sequence message's number and central connection dots, which draw
     * over its line and fade with it; absent when it has neither.
     */
    marks?: SequenceShape[];
    routing: RoutingMode;
    /** Whether it draws a jump-over where it crosses an edge (spec 10.11). */
    jump: boolean;
    /**
     * The relationship's stored vertices, or Dagre's in an automatic layout
     * that keeps them, which the route passes through.
     */
    vertices: Point[];
    /** In a dynamic view, the order the view gives this edge. */
    order?: string;
    /** The label's first part, prefixed with its order in a dynamic view. */
    description: string;
    /** The label's second part, at the metadata size; never breaks. */
    technology: string;
    /** Where the label sits, in percent along `route`. */
    labelPosition: number;
    /** The label's opaque backing; absent when the label says nothing. */
    labelBox?: Bounds;
    /**
     * The lines `labelBox` was measured from, which the island draws as
     * they are; absent when the label says nothing.
     */
    labelLines?: Pick<EdgeLabelLayout, "description" | "technology">;
    /** The indicator row inside `labelBox`, relative to its top-left. */
    labelIndicators?: Bounds;
    /** What activating it offers: its link and `http(s)` properties. */
    targets: TargetKind[];
    /** Its accessible name: "source → target: description" (spec 6.2). */
    name: string;
    fontSize: number;
    /** The label's wrap width: the style's `width`. */
    labelWidth: number;
    color: string;
    /** A Mermaid edge's label text color, when its source sets one; `color` otherwise. */
    labelColor?: string;
    /** A Mermaid edge's label backing, when its source sets one; the canvas otherwise. */
    labelBackground?: string;
    /** In model units, 1 to 10. */
    thickness: number;
    style: LineStyle;
    /** Real alpha on line, arrowhead and label text, 0 to 1. */
    opacity: number;
    /** As an element's: set when the graph's perspective fades it. */
    faded?: true;
    /** A Mermaid edge's: its ends spread evenly around their sides' middles. */
    centered?: boolean;
    /**
     * A provider view's: between facing sides it runs straight where a lone
     * end can move to face its partner, as a Mermaid edge does.
     */
    straight?: boolean;
};

/** What an image view draws: the variant for the scheme, if it has one. */
export type GraphImage = {
    /** A data URI once the build has inlined it; undefined with no content. */
    src?: string;
    /** The view's title, the picture's accessible name. */
    alt: string;
};

/** The extra tag a dynamic view's response step is styled with (spec 10.10). */
const RESPONSE_TAG = "Relationship/Response";

/** An edge before it is routed and its label placed. */
type EdgeDraft = Omit<
    EdgeLine,
    | "source"
    | "target"
    | "route"
    | "path"
    | "arrowhead"
    | "labelPosition"
    | "labelBox"
    | "labelLines"
    | "labelIndicators"
> & {
    /** The view's stored position, which placement never nudges. */
    storedPosition?: number;
    /** Where the label search starts: the view's position, then the style's. */
    startPosition: number;
    /** The label's lines and size; absent when it says nothing. */
    label?: EdgeLabelLayout;
    /** A Mermaid edge's End markers, which its `ends` fit the route to. */
    markers?: { start: EndMarker; end: EndMarker };
    ends?: RoutingEdge["ends"];
};

/**
 * The room along the rank direction a Mermaid edge keeps between its two
 * straight ends, so that the route can step across between ends that don't
 * line up without doubling back over them.
 */
const BEND_ROOM = 30;

/**
 * The room Dagre keeps for a Mermaid edge: its label's, grown along the
 * rank direction so that the ranks it joins sit far enough apart (Dagre
 * spaces them `rankSeparation` plus this room) to hold both straight ends,
 * the label and a bend between them.
 */
function markerRoom(
    label: Size,
    ends: RoutingEdge["ends"],
    {
        rankDirection,
        rankSeparation,
    }: { rankDirection: string; rankSeparation: number },
): Size {
    const straight = (ends?.source.room ?? 0) + (ends?.target.room ?? 0);
    if (straight === 0) return label;
    const across =
        rankDirection === "LeftRight" || rankDirection === "RightLeft";
    const along = across ? label.width : label.height;
    const extra = straight + BEND_ROOM - rankSeparation;
    if (extra <= 0) return label;
    // Dagre keeps a label's rank only for a label with both sides, so the
    // side across takes one unit at least.
    return across
        ? {
              width: along + extra,
              height: Math.max(label.height, 1),
          }
        : {
              width: Math.max(label.width, 1),
              height: along + extra,
          };
}

/** A Mermaid edge end as an End marker; the build fails any other. */
const markerOf = (name: string): EndMarker =>
    isEndMarker(name) ? name : "none";

export type Graph = {
    key: string;
    title: string;
    /**
     * Each perspective the elements and relationships the view draws carry,
     * sorted; none on a Mermaid diagram, an image view or a view that cannot
     * be drawn (spec: What a selected perspective draws).
     */
    perspectives: string[];
    /**
     * The perspective the view draws under: set only when one was asked for
     * and something the view draws carries it. What doesn't carry it is
     * `faded`.
     */
    perspective?: string;
    background: string;
    /** The scheme's default text color, for what the canvas itself says. */
    color: string;
    /** Set on an image view, which draws this and nothing else (spec 12). */
    image?: GraphImage;
    /**
     * Set on a Mermaid sequence diagram: what it draws behind and in front
     * of its messages besides its participants (`sequence-graph.ts`).
     */
    sequence?: SequenceDrawing;
    /**
     * Why the view cannot be drawn (spec 13); the canvas shows it in place
     * of the diagram, and the graph is otherwise empty.
     */
    error?: string;
    elements: ElementBox[];
    /** Outer before inner, the order they are drawn in. */
    boundaries: BoundaryBox[];
    edges: EdgeLine[];
    /** The box around every element, every route and every edge label. */
    bounds: Bounds;
    /**
     * The view's canvas (spec 14), with the edited layout's laid over it.
     * Edit mode draws it as a frame behind the view; builds, which never
     * edit, leave it empty (ADR 15).
     */
    canvas: Size;
    /**
     * The canvas the view stores, its `dimensions` or its paper size, as the
     * box the page fits and an export frames; none when it stores neither,
     * and the page fits the content instead.
     */
    frame?: Bounds;
    /** The paper size the view stores, which Decrease and Increase delete. */
    paperSize?: string;
    /**
     * Which layout the view got (spec 7). In an automatic one every edge's
     * `vertices` are Dagre's; otherwise they are the stored ones.
     */
    layout: LayoutMode;
    /**
     * Where each unplaced element of a stored layout was put, in view order,
     * for the console line that names it (spec 7.2).
     */
    placements: (Placement & { name: string })[];
    /** Authoring problems found while drawing, for the island to log once. */
    warnings: string[];
    /**
     * The one of `warnings` that names the elements drawing a fallback icon
     * (ADR 34), which the build prints too (`fallbackIconNotices`).
     */
    fallbackNotice?: string;
    /** Every item with targets, in reading order: the Tab order (spec 6.2). */
    focusOrder: FocusItem[];
    /** The steps the view plays, when it animates (spec 11). */
    animation?: ViewAnimation;
};

const SCHEME = { light: "Light", dark: "Dark" } as const;

/** The canvas of a build, which never draws one. */
const NO_CANVAS: Size = { width: 0, height: 0 };

/** The `frame` of a view that stores a canvas, at the origin; else nothing. */
function frameOf(view: ModelView, edited: EditedLayout | undefined) {
    const stored = storedCanvasOf(view, edited);
    return stored ? { frame: { x: 0, y: 0, ...stored } } : {};
}

/** The bounds of an empty view: nothing, at the origin. */
const NO_BOUNDS: Bounds = { x: 0, y: 0, width: 0, height: 0 };

/**
 * A route point as an empty box, so the view's bounds take in every route:
 * a self-relationship's loop reaches outside its element.
 */
const pointBox = ({ x, y }: Point): Bounds => ({ x, y, width: 0, height: 0 });

/**
 * The image variant an image view shows in `scheme` (spec 12): dark prefers
 * `contentDark`, then `content`, then `contentLight`; light mirrors it.
 */
export function imageVariant(
    image: ImageContent,
    scheme: ColorScheme,
): string | undefined {
    const preferred =
        scheme === "dark"
            ? [image.contentDark, image.content, image.contentLight]
            : [image.contentLight, image.content, image.contentDark];
    return preferred.find((src) => typeof src === "string" && src !== "");
}

/** Pixels per absolute CSS unit; a bare number is in pixels. */
const PIXELS_PER_UNIT: Record<string, number> = {
    "": 1,
    px: 1,
    in: 96,
    cm: 96 / 2.54,
    mm: 96 / 25.4,
    q: 96 / 101.6,
    pt: 96 / 72,
    pc: 16,
};

/** An SVG length: a number, signed or with an exponent, and its unit. */
const LENGTH = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z%]*)\s*$/i;

/** An SVG root tag, quoted attribute values and all (a `>` may be in one). */
const SVG_ROOT = /<svg\b(?:[^>"']|"[^"]*"|'[^']*')*>/i;

/** One attribute of a tag and its quoted value. */
const ATTRIBUTE = /([^\s=<>"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** The value of `name` on an SVG root tag, if it has one. */
function svgAttribute(root: string, name: string): string | undefined {
    for (const [, key, double, single] of root.matchAll(ATTRIBUTE)) {
        if (key === name) return double ?? single;
    }
    return undefined;
}

/**
 * A positive length in pixels from an SVG `width` or `height`, if it is in
 * an absolute unit; a relative one (`%`, `em`) is left to the `viewBox`.
 */
function absoluteLength(value: string | undefined): number | undefined {
    const match = value === undefined ? null : LENGTH.exec(value);
    const perUnit = match ? PIXELS_PER_UNIT[match[2].toLowerCase()] : undefined;
    const length = match && perUnit ? Number(match[1]) * perUnit : Number.NaN;
    return length > 0 ? length : undefined;
}

/**
 * The text of a `data:` URI, or undefined when it is not one. A browser
 * loads a `%` that starts no escape as itself, as in a minimally encoded
 * `width="100%"`, so it is escaped before decoding.
 */
function dataUriText(src: string): string | undefined {
    const comma = src.indexOf(",");
    if (!/^data:/i.test(src) || comma < 0) return undefined;
    const payload = src.slice(comma + 1);
    try {
        return /;base64$/i.test(src.slice(0, comma))
            ? atob(payload)
            : decodeURIComponent(payload.replace(/%(?![\da-f]{2})/gi, "%25"));
    } catch {
        return undefined;
    }
}

/**
 * The size an SVG picture was drawn at, when its root leaves the browser to
 * guess one: a missing or relative `width` or `height` is read from its
 * `viewBox`, keeping the other side's length when that one is absolute.
 * Mermaid exports `width="100%"` and no `height`, which a browser sizes at
 * its 150 px default. Undefined for anything else, whose natural size the
 * browser already knows: a raster picture, an SVG sized in absolute units,
 * one with no `viewBox` or a picture that is not a `data:` URI.
 */
export function svgSize(src: string): Size | undefined {
    if (!/^data:image\/svg\+xml[;,]/i.test(src)) return undefined;
    const root = SVG_ROOT.exec(dataUriText(src) ?? "")?.[0];
    if (!root) return undefined;
    const width = absoluteLength(svgAttribute(root, "width"));
    const height = absoluteLength(svgAttribute(root, "height"));
    if (width !== undefined && height !== undefined) return undefined;
    const box = (svgAttribute(root, "viewBox") ?? "")
        .trim()
        .split(/[\s,]+/)
        .map(Number);
    const [, , boxWidth = 0, boxHeight = 0] = box;
    if (box.length !== 4 || !(boxWidth > 0) || !(boxHeight > 0)) {
        return undefined;
    }
    if (width !== undefined) {
        return { width, height: (width * boxHeight) / boxWidth };
    }
    if (height !== undefined) {
        return { width: (height * boxWidth) / boxHeight, height };
    }
    return { width: boxWidth, height: boxHeight };
}

/**
 * Where an image view's picture is, as the island learns it. A loaded one
 * carries the `src` it loaded, so what draws it never has to re-check that
 * the view had one.
 */
export type ImageState =
    | { status: "loading" }
    | { status: "loaded"; src: string; width: number; height: number }
    | { status: "failed"; reason: string };

/** The size of the "Image not available" placeholder, a default element's. */
export const IMAGE_PLACEHOLDER = { width: 450, height: 300 } as const;

/**
 * The one box an image view draws, typed as the island's node of that kind:
 * the picture at its natural size, or the placeholder.
 */
export type ImageBox =
    | {
          type: "image";
          width: number;
          height: number;
          data: { src: string; alt: string };
      }
    | {
          type: "placeholder";
          width: number;
          height: number;
          data: { color: string };
      };

/**
 * What an image view draws in each state (spec 12): the picture at its
 * natural size once loaded, the placeholder in `color` once it has failed,
 * and nothing while it loads, so the view is neither fitted nor painted
 * before its size is known. The canvas fits the box it returns.
 */
export function imageBox(
    picture: GraphImage,
    color: string,
    state: ImageState,
): ImageBox | undefined {
    switch (state.status) {
        case "loading":
            return undefined;
        case "loaded":
            return {
                type: "image",
                width: state.width,
                height: state.height,
                data: { src: state.src, alt: picture.alt },
            };
        case "failed":
            return {
                type: "placeholder",
                ...IMAGE_PLACEHOLDER,
                data: { color },
            };
    }
}

/**
 * The most the canvas may zoom in to fit `graph`: an image view is shown at
 * its natural size at most, never upscaled (spec 12); any other view is
 * fitted however small it is.
 */
export const fitMaxZoom = (graph: Graph) =>
    graph.image ? 1 : Number.POSITIVE_INFINITY;

/** The style a boundary of any kind is drawn in. */
function boundaryStyle(
    model: WorkspaceModel,
    boundary: ResolvedBoundary,
    scheme: ModelColorScheme,
): ElementStyle {
    switch (boundary.kind) {
        case "Element":
            return findBoundaryStyle(model, boundary.element, scheme);
        case "Group":
            return findGroupStyle(model, boundary.group, scheme);
        case "Enterprise":
            return findEnterpriseStyle(model, scheme);
    }
}

/**
 * What a boundary's band says under its name: an element's metadata, unless
 * its style or the technologies toggle hides it. A group and the enterprise
 * boundary show their name alone (spec 8).
 */
function boundaryMetadata(
    model: WorkspaceModel,
    boundary: ResolvedBoundary,
    style: ElementStyle,
    labels: Labels,
): string {
    if (boundary.kind !== "Element" || !style.metadata || !labels.technologies)
        return "";
    return getMetadataForElement(model, boundary.element, true);
}

/**
 * Lay out one view for drawing, measuring boundary labels with `measure`
 * (canvas `measureText` in the island). `undefined` when the workspace has
 * no view with that key. A view that cannot be drawn is an empty graph with
 * its `error`; an image view an empty graph with its `image`.
 *
 * In edit mode `edited` is the view's edited layout, laid over the stored
 * one before anything is laid out (ADR 18). Boundaries re-derive and every
 * edge routes again from what it says, so a drag frame costs one call.
 *
 * Under `perspective`, what carries it takes the author's `Perspective`
 * styles and the rest is `faded`. A view that draws nothing carrying it,
 * and a Mermaid diagram, draw as with no perspective.
 */
export function buildGraph(
    model: WorkspaceModel,
    key: string,
    scheme: ColorScheme,
    labels: Labels,
    measure: MeasureText = estimateText,
    edited?: EditedLayout,
    perspective?: string | null,
): Graph | undefined {
    return drawView(model, key, scheme, labels, measure, edited, {
        perspective,
    });
}

/**
 * View `key` laid out once by `settings`, the way an automatic layout would
 * lay it out, whatever coordinates it stores: the graph "Calculate layout"
 * turns into a calculated layout (spec 15). Every edge's `vertices` are
 * Dagre's, none with `settings.vertices` off.
 */
export function calculatedGraph(
    model: WorkspaceModel,
    key: string,
    scheme: ColorScheme,
    labels: Labels,
    measure: MeasureText | undefined,
    edited: EditedLayout | undefined,
    settings: LayoutSettings,
): Graph | undefined {
    return drawView(
        model,
        key,
        scheme,
        labels,
        measure ?? estimateText,
        edited,
        { calculate: settings },
    );
}

/** What `drawView` may take besides the view and its layout. */
type DrawOptions = {
    /** The settings "Calculate layout" lays the view out by (spec 15). */
    calculate?: LayoutSettings;
    /** The perspective the reader asked for, or none. */
    perspective?: string | null;
};

function drawView(
    model: WorkspaceModel,
    key: string,
    scheme: ColorScheme,
    labels: Labels,
    measure: MeasureText,
    edited: EditedLayout | undefined,
    { calculate, perspective: asked }: DrawOptions = {},
): Graph | undefined {
    const colorScheme = SCHEME[scheme];
    const otherScheme = SCHEME[scheme === "light" ? "dark" : "light"];
    const defaults = SCHEME_DEFAULTS[colorScheme];
    const empty = (view: {
        key: string;
        title: string;
        view: ModelView;
    }): Graph => ({
        key: view.key,
        title: view.title,
        perspectives: [],
        background: defaults.background,
        color: defaults.color,
        elements: [],
        boundaries: [],
        edges: [],
        bounds: NO_BOUNDS,
        canvas: __RENDERIZR_EDIT_MODE__
            ? canvasOf(view.view, edited)
            : NO_CANVAS,
        ...frameOf(view.view, edited),
        layout: "stored",
        placements: [],
        warnings: [],
        focusOrder: [],
    });
    const kindsFor = (element: ModelElement) =>
        elementTargets(model, element, key).map(indicatorOf);
    const relationshipKinds = (relationship: ModelRelationship) =>
        relationshipTargets(model, relationship, key).map(indicatorOf);

    const error = findViewError(model, key);
    if (error) {
        const view = model.findViewByKey(key)!;
        return {
            ...empty({ key, title: model.getTitleForView(view), view }),
            error,
        };
    }

    const resolved = resolveView(model, key, edited);
    if (!resolved) return undefined;
    // "Calculate layout" lays the whole view out as an automatic layout
    // would, with the dialog's options (spec 15).
    const laid: ResolvedView = calculate
        ? {
              ...resolved,
              layout: "automatic",
              unplaced: [],
              automaticLayout: { ...resolved.automaticLayout, ...calculate },
          }
        : resolved;
    // A provider style (ADR 34) collapses deployment nodes and scales the
    // separations; "Calculate layout" keeps the dialog's.
    const provider = providerStyleOf(laid);
    const { view: collapsedView, collapsed } = provider
        ? collapseNodes(laid, provider)
        : { view: laid, collapsed: undefined };
    const view: ResolvedView =
        provider && !calculate
            ? {
                  ...collapsedView,
                  automaticLayout: scaleSeparations(
                      collapsedView.automaticLayout,
                  ),
              }
            : collapsedView;
    const animation = animationOf(model, view);
    if (view.image) {
        return {
            ...empty(view),
            image: {
                src: imageVariant(view.image, scheme),
                alt: view.title,
            },
        };
    }
    // A sequence diagram lays itself out by its script, with no placement
    // and no routing (spec: Sequence diagrams).
    if (view.sequence) {
        const drawn = drawSequence(
            model,
            { ...view, sequence: view.sequence },
            colorScheme,
            measure,
            labels.descriptions,
        );
        return {
            ...empty(view),
            ...drawn,
            layout: view.layout,
            ...(animation && { animation }),
        };
    }
    const boundaries = new Set(view.boundaries.map((b) => b.id));
    // A Mermaid diagram's nodes, edges and subgraphs take their styles and
    // sizes from its source (ADR 24); nothing else about drawing it differs.
    const { mermaid } = view;
    // A Mermaid diagram ignores the perspective. Elements drawn as
    // boundaries carry none, and neither does a relationship that ends at
    // one, which is never drawn.
    const drawsEnds = (relationship: ModelRelationship) =>
        !boundaries.has(relationship.sourceId) &&
        !boundaries.has(relationship.destinationId);
    const perspectives = mermaid
        ? []
        : perspectiveNames(model, {
              ...view,
              relationships: view.relationships.filter((placed) =>
                  drawsEnds(placed.relationship),
              ),
          });
    const perspective =
        asked != null && perspectives.includes(asked) ? asked : undefined;
    const faded = (item: PerspectiveItem) =>
        perspective !== undefined &&
        !carriesPerspective(model, item, perspective) && {
            faded: true as const,
        };

    const entitySize = mermaid && collapsedEntitySize(model, view, measure);

    const elements: ElementBox[] = [];
    /** The names of the elements that draw a fallback icon. */
    const fallbacks: string[] = [];
    /** Each element by id, with the geometry its edge ends touch. */
    const drawn = new Map<
        string,
        { box: ElementBox; geometry: ShapeGeometry }
    >();
    for (const placed of view.elements) {
        if (boundaries.has(placed.id)) continue;
        const node = mermaid?.nodes.get(placed.id);
        // The workspace's model doesn't know a Mermaid node; its one link
        // comes from the diagram's own model.
        const targets = node
            ? mermaidNodeTargets(model, node.link, key).map(indicatorOf)
            : kindsFor(placed.element);
        // The collapsed nodes it stands for, outermost first.
        const nodes = collapsed?.get(placed.id);
        // An icon-only element shows its own count after its name too, so
        // the count never pushes its icon out of place.
        const name = provider
            ? collapsedName(placed.element.name, [
                  ...(nodes ?? []),
                  placed.element,
              ])
            : placed.element.name;
        const found: MermaidNodeStyle =
            mermaid && node
                ? mermaidNodeStyle(model, mermaid, node, colorScheme)
                : findElementStyle(
                      model,
                      placed.element,
                      colorScheme,
                      [],
                      perspective,
                  );
        // A provider style draws every element icon-only (ADR 34), with its
        // own icon, else a collapsed node's, else a fallback.
        const leaf =
            provider &&
            leafOf(
                model,
                placed.element,
                {
                    ...found,
                    icon:
                        found.icon ||
                        (nodes &&
                            collapsedIcon(model, nodes, colorScheme, provider)),
                },
                colorScheme,
                provider,
                nodes ? collapsedMetadata(nodes) : "",
            );
        const style: MermaidNodeStyle = leaf ? leaf.style : found;
        // The notice names an element lacking an icon in either scheme, so
        // both schemes print the same one.
        const iconIn = (scheme: ModelColorScheme) =>
            findElementStyle(model, placed.element, scheme, [], perspective)
                .icon ||
            (nodes &&
                provider &&
                collapsedIcon(model, nodes, scheme, provider));
        const fallsBack =
            leaf &&
            (leaf.fallback ||
                (fallbackIcon(placed.element.type) && !iconIn(otherScheme)));
        if (fallsBack) fallbacks.push(placed.element.name);
        // An unknown shape draws as a Box, at the style's size.
        const shape = style.shape ?? "Box";
        const entity = mermaid?.entities.get(placed.id);
        const laidOut =
            entity &&
            layOutEntity({
                name: entity.label,
                attributes: entity.attributes,
                collapsed:
                    labels.entityOverrides?.[placed.id] ??
                    labels.entitiesCollapsed ??
                    true,
                comments: labels.descriptions,
                fontSize: style.fontSize,
                bold: nameIsBold(style.fontWeight),
                family: style.fontFamily,
                measure,
                collapsedSize: entitySize,
                fill: style.background,
                color: style.color ?? defaults.color,
                strokeWidth: style.strokeWidth ?? defaults.strokeWidth,
                rowColors: mermaid?.diagram.palette?.rows,
            });
        // A Mermaid node is as big as its label and indicator row need, in
        // its own font; an ERD entity as its state shows it.
        const fit = leaf
            ? leafSize(
                  {
                      name,
                      metadata: leaf.metadata,
                      icon: Boolean(style.icon),
                      indicators: targets.length > 0,
                  },
                  measure,
              )
            : undefined;
        const { width, height } = laidOut
            ? laidOut
            : node
              ? mermaidNodeSize(
                    node.shape,
                    node.label,
                    style.fontSize,
                    measure,
                    indicatorKinds(targets).length,
                    {
                        bold: nameIsBold(style.fontWeight),
                        family: style.fontFamily,
                    },
                )
              : (fit ?? shapeSize(shape, style.width, style.height));
        const strokeWidth = style.strokeWidth ?? defaults.strokeWidth;
        const geometry = shapeGeometry(shape, width, height, strokeWidth);
        const count = leaf
            ? undefined
            : formatInstanceCount(placed.element.instances);
        const instances =
            count === undefined
                ? undefined
                : placeInstanceCount(
                      geometry.content,
                      style.fontSize,
                      count,
                      measure,
                  );
        const box: ElementBox = {
            id: placed.id,
            x: placed.x,
            y: placed.y,
            width,
            height,
            shape: geometry.shape,
            parts: geometry.parts,
            name,
            // The technologies toggle hides the whole line, the type with it;
            // an icon-only element's line names its collapsed nodes, if any.
            metadata: leaf
                ? leaf.metadata
                : style.metadata && labels.technologies
                  ? getMetadataForElement(model, placed.element, true)
                  : "",
            description:
                labels.descriptions && style.description
                    ? (placed.element.description ?? "")
                    : "",
            background: style.background,
            stroke: style.stroke ?? defaults.color,
            strokeWidth,
            color: style.color ?? defaults.color,
            fontSize: style.fontSize,
            ...(style.fontFamily && { fontFamily: style.fontFamily }),
            ...(style.fontWeight && { fontWeight: style.fontWeight }),
            border: style.border ?? "Solid",
            opacity: style.opacity / 100,
            ...faded(placed.element),
            ...iconFor(style.icon, style.color ?? defaults.color, colorScheme),
            iconPosition: iconPositionOf(style.iconPosition),
            ...(fit && { iconOnly: true as const, fitted: fit.fitted }),
            content: geometry.content,
            labelHeight: instances
                ? labelHeightClearOf(geometry.content, instances)
                : node
                  ? mermaidLabelHeight(
                        node.shape,
                        geometry.content,
                        targets.length > 0,
                    )
                  : geometry.content.height,
            ...(instances && { instances }),
            ...(node?.tooltip && { tooltip: node.tooltip }),
            ...(laidOut && { entity: laidOut.entity }),
            targets,
        };
        elements.push(box);
        drawn.set(box.id, { box, geometry });
    }

    const styles = new Map(
        view.boundaries.map((b) => [
            b.id,
            mermaid
                ? mermaidGroupStyle(
                      model,
                      mermaid,
                      mermaid.subgraphs.get(b.id),
                      colorScheme,
                  )
                : provider
                  ? providerBoundaryStyle(
                        model,
                        b,
                        boundaryStyle(model, b, colorScheme),
                        colorScheme,
                        provider,
                    )
                  : boundaryStyle(model, b, colorScheme),
        ]),
    );
    const resolvedBoundaries = new Map(view.boundaries.map((b) => [b.id, b]));
    const inputs = boundaryInputs(model, view.boundaries, styles, labels).map(
        (input) =>
            mermaid
                ? { ...input, padding: MERMAID_GROUP_PADDING }
                : provider
                  ? {
                        ...input,
                        padding: PROVIDER_BOUNDARY_PADDING,
                        bandAtTop: true,
                        centerName: centersName(
                            provider,
                            resolvedBoundaries.get(input.id)!,
                        ),
                    }
                  : input,
    );
    const keys = edgeKeys(view.relationships, drawn);
    const edges: EdgeDraft[] = [];
    // The elements that draw a fallback icon, named once per view.
    const fallbackNotice = fallbackIconNotice(key, fallbacks);
    const warnings: string[] = fallbackNotice ? [fallbackNotice] : [];
    const dynamic = view.type === "Dynamic";
    for (const [index, placed] of view.relationships.entries()) {
        const { relationship } = placed;
        if (!drawsEnds(relationship)) {
            // Spec 10.6: an edge to a box drawn round other elements has no
            // outline of its own to end on.
            const name = (id: string) => model.findElementById(id)?.name ?? id;
            warnings.push(
                `Relationship ${placed.id} from "${name(relationship.sourceId)}" to "${name(relationship.destinationId)}" ends at a boundary, so it is not drawn.`,
            );
            continue;
        }
        const key = keys[index];
        if (key === undefined) continue;
        // A response step runs back from the destination to the source and
        // takes the extra Relationship/Response tag, as upstream draws it.
        const response = dynamic && placed.response === true;
        const ends = [relationship.sourceId, relationship.destinationId];
        const [fromId, toId] = response ? ends.reverse() : ends;
        const from = drawn.get(fromId);
        const to = drawn.get(toId);
        if (!from || !to) continue;
        const line = mermaid?.edges.get(placed.id);
        const found: MermaidEdgeStyle =
            mermaid && line
                ? mermaidEdgeStyle(model, mermaid, line, colorScheme)
                : findRelationshipStyle(
                      model,
                      response
                          ? {
                                ...relationship,
                                tags: `${relationship.tags ?? ""},${RESPONSE_TAG}`,
                            }
                          : relationship,
                      colorScheme,
                      [],
                      perspective,
                  );
        const style = provider
            ? providerEdgeStyle(
                  model,
                  relationship,
                  found,
                  colorScheme,
                  provider,
              )
            : found;
        // Only a dynamic view tells its own story about a relationship. The
        // descriptions toggle is for elements: an edge keeps its description.
        const description = style.description
            ? (dynamic && placed.description) || relationship.description || ""
            : "";
        const technology =
            style.metadata && labels.technologies
                ? getMetadataForRelationship(model, relationship)
                : "";
        // The style's `description: false` hides a step's order with the
        // description, as upstream.
        const text = edgeLabelText({
            description,
            technology,
            order: dynamic && style.description ? placed.order : undefined,
        });
        const targets = line ? [] : relationshipKinds(relationship);
        const label = layoutEdgeLabel(
            text,
            style.fontSize,
            style.width,
            measure,
            indicatorKinds(targets).length,
        );
        // The full description, whatever the toggles and styles hide.
        const said =
            (dynamic && placed.description) || relationship.description;
        edges.push({
            key,
            id: placed.id,
            sourceId: from.box.id,
            targetId: to.box.id,
            routing: routingModeOf(placed.routing ?? style.routing),
            jump: placed.jump ?? style.jump ?? false,
            vertices: placed.vertices ?? [],
            ...(placed.order !== undefined && { order: placed.order }),
            ...text,
            ...(label && { label }),
            targets,
            name: `${from.box.name} → ${to.box.name}${said ? `: ${said}` : ""}`,
            storedPosition: placed.position,
            startPosition: placed.position ?? style.position,
            fontSize: style.fontSize,
            labelWidth: style.width,
            color: style.color,
            ...(style.labelColor && { labelColor: style.labelColor }),
            ...(style.labelBackground && {
                labelBackground: style.labelBackground,
            }),
            thickness: style.thickness,
            style: style.style,
            opacity: style.opacity / 100,
            ...faded(relationship),
            ...(provider && { straight: true }),
            ...(line && {
                centered: true,
                markers: {
                    start: markerOf(line.start),
                    end: markerOf(line.end),
                },
                ends: endFit(
                    markerOf(line.start),
                    markerOf(line.end),
                    style.thickness,
                ),
            }),
        });
    }

    const { moved, vertices, placements } = positionElements(
        view,
        elements,
        keys,
        new Map(
            edges.map((edge) => [
                edge.key,
                {
                    // A Mermaid edge keeps the room its label needs, and
                    // none without one (spec: Flowchart and ERD layout),
                    // but its ranks never come closer than its straight
                    // ends (spec: End markers).
                    room: mermaid
                        ? markerRoom(
                              edge.label?.size ?? { width: 0, height: 0 },
                              edge.ends,
                              view.automaticLayout,
                          )
                        : layoutLabelRoom(
                              edge.label,
                              edge.fontSize,
                              edge.labelWidth,
                          ),
                    size: edge.label?.size,
                },
            ]),
        ),
        (placed) =>
            new Map(
                deriveBoundaries(inputs, placed, measure).map((b) => [b.id, b]),
            ),
        // A provider view lines its elements up on their icons (ADR 34).
        provider
            ? new Map(
                  elements
                      .filter((e) => e.iconOnly && e.icon)
                      .map((e) => [e.id, iconAnchor(e)]),
              )
            : undefined,
    );
    for (const edge of edges)
        edge.vertices =
            vertices.get(edge.key) ?? (calculate ? [] : edge.vertices);
    const names = new Map<string, string>();
    for (const element of elements) {
        names.set(element.id, element.name);
        const at = moved.get(element.id);
        if (!at) continue;
        element.x = at.x;
        element.y = at.y;
    }

    const drawnBoundaries = boundaryBoxes(
        view.boundaries,
        inputs,
        styles,
        elements,
        colorScheme,
        measure,
    );

    // Each edge already carries every field a `RoutingEdge` names.
    const routes = routeView(
        [
            ...[...drawn.values()].map(({ box, geometry }) =>
                routingElement(box, geometry),
            ),
            ...(provider
                ? providerObstacles(
                      elements.filter((e) => e.iconOnly && e.icon),
                      drawnBoundaries,
                  )
                : []),
        ],
        edges,
    );
    // Labels are placed in view order, clear of the elements, the boundary
    // label bands and the labels before them (spec 10.8).
    const placedLabels = placeEdgeLabels(
        edges.map((edge, index) => ({
            route: routes[index].route,
            size: edge.label?.size,
            position: edge.startPosition,
            stored: edge.storedPosition !== undefined,
        })),
        [
            ...elements.map(fittedBox),
            ...drawnBoundaries.map((b) => ({
                ...b.band,
                x: b.x + b.band.x,
                y: b.y + b.band.y,
            })),
        ],
    );
    const routed: EdgeLine[] = edges.map(
        (
            {
                storedPosition: _stored,
                startPosition,
                label,
                markers,
                ends: _ends,
                ...edge
            },
            index,
        ) => {
            const { route, path, heading } = routes[index];
            const target = route[route.length - 1];
            const placedLabel = placedLabels[index];
            const drawn =
                markers &&
                edgeMarkers(markers.start, markers.end, route, edge.thickness);
            return {
                ...edge,
                source: route[0],
                target,
                route,
                path,
                arrowhead: drawn
                    ? drawn.fill
                    : arrowheadPath(target, heading, edge.thickness),
                ...(drawn?.stroke && { markerStroke: drawn.stroke }),
                labelPosition: placedLabel?.position ?? startPosition,
                ...(placedLabel && { labelBox: placedLabel.box }),
                ...(label && {
                    labelLines: {
                        description: label.description,
                        technology: label.technology,
                    },
                }),
                ...(label?.indicators && {
                    labelIndicators: label.indicators,
                }),
            };
        },
    );

    return {
        key: view.key,
        title: view.title,
        perspectives,
        ...(perspective !== undefined && { perspective }),
        background: defaults.background,
        color: defaults.color,
        elements,
        boundaries: drawnBoundaries,
        edges: routed,
        bounds:
            boundsOf([
                ...elements.map(fittedBox),
                ...drawnBoundaries,
                ...routed.flatMap((edge) => edge.route.map(pointBox)),
                ...routed.flatMap((edge) => edge.labelBox ?? []),
            ]) ?? NO_BOUNDS,
        canvas: __RENDERIZR_EDIT_MODE__
            ? canvasOf(view.view, edited)
            : NO_CANVAS,
        ...frameOf(view.view, edited),
        ...(__RENDERIZR_EDIT_MODE__ &&
            typeof view.view.paperSize === "string" && {
                paperSize: view.view.paperSize,
            }),
        layout: view.layout,
        warnings,
        ...(fallbackNotice && { fallbackNotice }),
        placements: placements.map((p) => ({
            ...p,
            name: names.get(p.id) ?? "",
        })),
        focusOrder: readingOrder(elements, routed),
        ...(animation && { animation }),
    };
}

/**
 * The size every collapsed entity of an ERD draws at: the largest any of
 * them needs in its own style (spec: ERD entities); `undefined` on any
 * other view.
 */
function collapsedEntitySize(
    model: WorkspaceModel,
    view: ResolvedView,
    measure: MeasureText,
): Size | undefined {
    const { mermaid } = view;
    if (!mermaid?.entities.size) return undefined;
    const scheme = "Light" as const;
    const sizes = [...mermaid.entities].map(([id, entity]) => {
        // Only fonts size an entity, and no scheme changes those.
        const style = mermaidNodeStyle(
            model,
            mermaid,
            mermaid.nodes.get(id)!,
            scheme,
        );
        return collapsedContent({
            name: entity.label,
            attributes: entity.attributes,
            fontSize: style.fontSize,
            bold: nameIsBold(style.fontWeight),
            family: style.fontFamily,
            measure,
        });
    });
    return {
        width: Math.max(...sizes.map((size) => size.width)),
        height: Math.max(...sizes.map((size) => size.height)),
    };
}

/**
 * Every item with targets in reading order (spec 6.2): by the top, then the
 * left, of an element's box or an edge's label.
 * An ERD entity's toggle takes its entity's place (spec: ERD entities).
 */
function readingOrder(elements: ElementBox[], edges: EdgeLine[]): FocusItem[] {
    const items: FocusItem[] = [
        ...elements
            .filter((e) => e.targets.length > 0)
            .map((e) => ({
                type: "element" as const,
                id: e.id,
                activation: { type: "element" as const, id: e.id },
                box: fittedBox(e),
            })),
        ...elements
            .filter((e) => e.entity?.toggle)
            .map((e) => ({
                type: "toggle" as const,
                id: e.id,
                box: { x: e.x, y: e.y, width: e.width, height: e.height },
            })),
        ...edges.flatMap((e) =>
            e.targets.length > 0 && e.labelBox
                ? [
                      {
                          type: "edge" as const,
                          id: e.key,
                          activation: {
                              type: "relationship" as const,
                              id: e.id,
                          },
                          box: e.labelBox,
                      },
                  ]
                : [],
        ),
    ];
    return items.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
}

/* --------------------------------------------------------------- layout */

/**
 * The key each relationship of the view is drawn under, by index, or
 * `undefined` for one that is not drawn: one that ends at a boundary or at
 * something the view does not draw (spec 10.6). A dynamic view may draw one
 * relationship more than once, so a repeat gets `#1`, `#2` and so on.
 */
function edgeKeys(
    relationships: ResolvedRelationship[],
    drawn: ReadonlyMap<string, unknown>,
): (string | undefined)[] {
    const seen = new Map<string, number>();
    return relationships.map(({ id, relationship }) => {
        const { sourceId, destinationId } = relationship;
        if (!drawn.has(sourceId) || !drawn.has(destinationId)) return undefined;
        const repeat = seen.get(id) ?? 0;
        seen.set(id, repeat + 1);
        return relationshipKey(id, repeat);
    });
}

/** Where the view's layout moves elements, and the vertices Dagre kept. */
type Positions = {
    /** The new top-left of each element that moves, by id. */
    moved: Map<string, Point>;
    /** Dagre's vertices by edge key, in an automatic layout. */
    vertices: Map<string, Point[]>;
    /** Where each unplaced element went, in view order. */
    placements: Placement[];
};

/** What placement knows of an edge's label, by edge key. */
type LabelRoom = {
    /** What an automatic layout keeps for it, as upstream sizes it. */
    room: Size;
    /** Its drawn backing; absent when it says nothing. */
    size?: Size;
};

/**
 * Where the view's layout puts `elements` (spec 7), spacing fitted boxes and
 * answering with the top-left of each box, the one an edit stores (ADR 17).
 */
function positionElements(
    view: ResolvedView,
    elements: ElementBox[],
    keys: (string | undefined)[],
    labels: ReadonlyMap<string, LabelRoom>,
    boundaries: DeriveBoundaries,
    anchors?: ReadonlyMap<string, number>,
): Positions {
    const fitted = new Map(elements.map((e) => [e.id, e.fitted]));
    const boxOf = (id: string, at: Point): Point => {
        const inside = fitted.get(id);
        return inside ? { x: at.x - inside.x, y: at.y - inside.y } : at;
    };
    const positions = positionFittedBoxes(
        view,
        elements.map((e) => ({ ...e, ...fittedBox(e) })),
        keys,
        labels,
        boundaries,
        anchors &&
            new Map(
                [...anchors].map(([id, anchor]) => [
                    id,
                    anchor - (fitted.get(id)?.y ?? 0),
                ]),
            ),
    );
    return {
        moved: new Map(
            [...positions.moved].map(([id, at]) => [id, boxOf(id, at)]),
        ),
        vertices: positions.vertices,
        placements: positions.placements.map((p) => ({
            ...p,
            ...boxOf(p.id, p),
        })),
    };
}

/** `positionElements` over elements whose boxes are their fitted ones. */
function positionFittedBoxes(
    view: ResolvedView,
    elements: ElementBox[],
    keys: (string | undefined)[],
    labels: ReadonlyMap<string, LabelRoom>,
    boundaries: DeriveBoundaries,
    anchors?: ReadonlyMap<string, number>,
): Positions {
    const vertices = new Map<string, Point[]>();
    if (view.layout === "stored")
        return { moved: new Map(), vertices, placements: [] };

    const parent = new Map<string, string>();
    for (const boundary of view.boundaries)
        for (const child of boundary.children) parent.set(child, boundary.id);
    // A self-relationship is a loop at its element's corner (spec 10.7): it
    // neither ranks Dagre's layout nor makes an element its own neighbor. A
    // dynamic view's response step runs the way it is drawn, back to the
    // source, as upstream hands it to Dagre.
    const edges = view.relationships.flatMap((placed, index) => {
        const id = keys[index];
        const { sourceId, destinationId } = placed.relationship;
        if (id === undefined || sourceId === destinationId) return [];
        const response = view.type === "Dynamic" && placed.response === true;
        return [
            response
                ? { id, source: destinationId, target: sourceId }
                : { id, source: sourceId, target: destinationId },
        ];
    });

    if (view.layout === "automatic") {
        const { moved, vertices } = layOutView(
            view,
            elements,
            edges,
            parent,
            labels,
            boundaries,
            view.automaticLayout,
            anchors,
        );
        return { moved, vertices, placements: [] };
    }

    const unplaced = new Set(view.unplaced);
    const ancestorsOf = (id: string) => {
        const around: string[] = [];
        for (let p = parent.get(id); p; p = parent.get(p)) around.push(p);
        return around;
    };
    const { rankSeparation, nodeSeparation } = view.automaticLayout;
    const placements = placeUnplaced({
        placed: new Map(
            elements.filter((e) => !unplaced.has(e.id)).map((e) => [e.id, e]),
        ),
        unplaced: elements
            .filter((e) => unplaced.has(e.id))
            .map(({ id, width, height }) => ({
                id,
                width,
                height,
                ancestors: ancestorsOf(id),
            })),
        relationships: edges.map(
            (e) => [e.source, e.target, labels.get(e.id)?.size] as const,
        ),
        // One separation away: the wider of the view's two, so a slot is
        // as far from its neighbor along either axis.
        separation: Math.max(rankSeparation, nodeSeparation),
        boundaries,
    });
    const moved = new Map(placements.map(({ id, x, y }) => [id, { x, y }]));
    return { moved, vertices, placements };
}

/**
 * The whole of `view` laid out by `settings`: the one function an automatic
 * layout and "Calculate layout" share (spec 15). Dagre places the elements
 * (`layOut`, with ADR 14's ranker), then `spaceBoundaries` makes room for
 * the boundaries derived around them. Returns every element's new top-left
 * and Dagre's vertices, both by id and edge key.
 */
function layOutView(
    view: ResolvedView,
    elements: ElementBox[],
    edges: { id: string; source: string; target: string }[],
    parent: ReadonlyMap<string, string>,
    labels: ReadonlyMap<string, LabelRoom>,
    boundaries: DeriveBoundaries,
    settings: LayoutSettings,
    anchors?: ReadonlyMap<string, number>,
): { moved: Map<string, Point>; vertices: Map<string, Point[]> } {
    const { mermaid } = view;
    const boxFor = (id: string, placed: ReadonlyMap<string, Bounds>) =>
        boundaries(placed).get(id);
    // A Mermaid diagram lays its subgraphs out by Mermaid's own rule, and a
    // provider view group-first, lined up on icons (ADR 34).
    const lay = mermaid
        ? (graph: CompoundGraph, s: LayoutSettings) =>
              layOutClusters(graph, s, {
                  boxFor,
                  direction: (id) => mermaid.directions.get(id),
                  rankBonus: MERMAID_RANK_BONUS,
                  order: mermaid.order,
              })
        : anchors
          ? (graph: CompoundGraph, s: LayoutSettings) =>
                layOutGroupFirst(graph, s, { boxFor, anchors })
          : layOut;
    const layout = lay(
        {
            nodes: elements.map(({ id, width, height }) => ({
                id,
                width,
                height,
                parent: parent.get(id),
            })),
            boundaries: layoutBoundaries(view),
            edges: edges.map((edge) => ({
                ...edge,
                // A provider view keeps only the room a label takes as
                // drawn, not upstream's 1.2 times its wrap width.
                label: anchors
                    ? (labels.get(edge.id)?.size ?? labels.get(edge.id)?.room)
                    : labels.get(edge.id)?.room,
            })),
        },
        settings,
    );
    // Dagre never sees how big a derived boundary is, so make the room it
    // did not leave between a boundary and its neighbors: the padding a
    // boundary keeps from its own children. At Structurizr's 300
    // separations Dagre leaves at least that, and nothing moves; spec 7.2's
    // 60 would move Big Bank's Live deployment.
    const { rankDirection } = settings;
    const spaced = spaceBoundaries({
        elements: layout.boxes,
        parent,
        boundaries,
        vertices: layout.edges,
        gap: mermaid
            ? MERMAID_GROUP_PADDING
            : providerStyleOf(view)
              ? PROVIDER_BOUNDARY_PADDING
              : BOUNDARY_PADDING,
        rankAxis:
            rankDirection === "LeftRight" || rankDirection === "RightLeft"
                ? "x"
                : "y",
    });
    const moved = new Map<string, Point>();
    for (const [id, { x, y }] of spaced.elements) moved.set(id, { x, y });
    return { moved, vertices: spaced.vertices };
}

/**
 * The view's boundaries as automatic layout takes them. Upstream draws a
 * deployment node behind everything else, sending each to the back as it
 * makes it in view order, so they are marked and given in that order.
 */
function layoutBoundaries(view: ResolvedView): LayoutBoundary[] {
    const listed = new Map(view.elements.map((e, index) => [e.id, index]));
    const made = (b: ResolvedBoundary) =>
        listed.get(b.id) ?? Number.POSITIVE_INFINITY;
    return (
        [...view.boundaries]
            // Two unlisted boundaries compare as NaN, which `|| 0` keeps as equal.
            .sort((a, b) => made(a) - made(b) || 0)
            .map((boundary) => ({
                id: boundary.id,
                parent: boundary.parent,
                behind:
                    boundary.kind === "Element" &&
                    boundary.element.type === "DeploymentNode",
            }))
    );
}

/* ----------------------------------------------------------- boundaries */

/** What deriving each boundary of the view needs: its children and label. */
function boundaryInputs(
    model: WorkspaceModel,
    resolved: ResolvedBoundary[],
    styles: ReadonlyMap<string, ElementStyle>,
    labels: Labels,
): BoundaryInput[] {
    return resolved.map((boundary) => {
        const style = styles.get(boundary.id)!;
        const element = boundary.kind === "Element" ? boundary.element : null;
        return {
            id: boundary.id,
            children: boundary.children,
            label: {
                name: boundary.name,
                metadata: boundaryMetadata(model, boundary, style, labels),
                fontSize: style.fontSize,
                icon: Boolean(style.icon),
                instances: formatInstanceCount(element?.instances),
                metadataSetsWidth: element?.type === "DeploymentNode",
            },
        };
    });
}

/**
 * Every boundary of the view derived around the drawn `elements` and
 * styled, outer before inner. Children never move (spec 8).
 */
function boundaryBoxes(
    resolved: ResolvedBoundary[],
    inputs: BoundaryInput[],
    styles: ReadonlyMap<string, ElementStyle>,
    elements: ElementBox[],
    scheme: ModelColorScheme,
    measure: MeasureText,
): BoundaryBox[] {
    const derived = new Map(
        // Around what each child draws: an icon-only one's fitted box.
        deriveBoundaries(
            inputs,
            new Map(elements.map((e) => [e.id, fittedBox(e)])),
            measure,
        ).map((b) => [b.id, b]),
    );

    const boxes: BoundaryBox[] = [];
    for (const boundary of resolved) {
        const box = derived.get(boundary.id);
        if (!box) continue;
        const style = styles.get(boundary.id)!;
        const defaults = SCHEME_DEFAULTS[scheme];
        boxes.push({
            ...box,
            kind: boundary.kind,
            depth: boundary.depth,
            radius: boundaryRadius(style.shape),
            background: style.background,
            stroke: style.stroke ?? defaults.color,
            strokeWidth: style.strokeWidth ?? defaults.strokeWidth,
            color: style.color ?? defaults.color,
            border: style.border ?? "Solid",
            opacity: style.opacity / 100,
            ...iconFor(style.icon, style.color ?? defaults.color, scheme),
        });
    }
    return boxes;
}

/** One notch of `zoomIn` and `zoomOut`. */
export const ZOOM_STEP = 1.2;

/** The next zoom one notch in or out, never below `floor`. */
export function stepZoom(
    zoom: number,
    direction: "in" | "out",
    floor: number,
    ceiling = 4,
): number {
    const next = direction === "in" ? zoom * ZOOM_STEP : zoom / ZOOM_STEP;
    return Math.min(ceiling, Math.max(floor, next));
}

/**
 * The zoom range the canvas allows. Zooming out stops at `fitted`, the scale
 * that shows the whole view, and zooming in at four times that (at least 4).
 * Once the reader has moved, `fitted` still shifts with every resize, so the
 * range widens to take in their `zoom`: a resize never clamps it.
 */
export function zoomLimits(
    fitted: number | null,
    zoom: number,
    moved: boolean,
): { floor: number; ceiling: number } {
    const fit = fitted ?? 0.05;
    const floor = moved ? Math.min(fit, zoom) : fit;
    const ceiling = Math.max(4, fit * 4, moved ? zoom : 0);
    return { floor, ceiling };
}

/** A React Flow viewport: a model point `p` is on screen at `p * zoom + x`. */
export type Viewport = { x: number; y: number; zoom: number };

/** How far inside the canvas an item focused off screen comes to rest. */
const FOCUS_MARGIN = 16;

/** The shift along one axis that brings `[start, end]` inside `[0, length]`. */
function shiftInto(start: number, end: number, length: number): number {
    const low = FOCUS_MARGIN;
    const high = length - FOCUS_MARGIN;
    // Too big to fit: show its start.
    if (end - start > high - low || start < low) return low - start;
    if (end > high) return high - end;
    return 0;
}

/**
 * The viewport that brings `box` (model units) on screen in a canvas of
 * `size`, moved as little as possible and at the same zoom; `null` when it
 * is already in view (spec 6.2).
 */
export function panIntoView(
    viewport: Viewport,
    box: Bounds,
    size: Size,
): Viewport | null {
    const { zoom } = viewport;
    const left = box.x * zoom + viewport.x;
    const top = box.y * zoom + viewport.y;
    const dx = shiftInto(left, left + box.width * zoom, size.width);
    const dy = shiftInto(top, top + box.height * zoom, size.height);
    if (dx === 0 && dy === 0) return null;
    return { x: viewport.x + dx, y: viewport.y + dy, zoom };
}

/**
 * Whether the canvas showing `viewKey` is ready: only once that same view,
 * and not an earlier one, has been painted.
 */
export function readyFor(
    viewKey: string | undefined,
    paintedKey: string | null | undefined,
): boolean {
    return (
        viewKey !== undefined && paintedKey != null && viewKey === paintedKey
    );
}
