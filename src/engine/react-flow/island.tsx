/**
 * The React island: one React Flow canvas drawing what `graph.ts` computed (ADR 3).
 * Styles go only through React `style` props and class names, keeping the CSP (spec 9.7).
 */

import {
    BaseEdge,
    ConnectionMode,
    type Edge,
    type EdgeProps,
    EdgeLabelRenderer,
    getViewportForBounds,
    Handle,
    type Node,
    type NodeChange,
    type NodeProps,
    Position,
    ReactFlow,
    ReactFlowProvider,
    useReactFlow,
    useStore,
    useStoreApi,
    ViewportPortal,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
    createContext,
    createElement,
    type CSSProperties,
    type FocusEvent,
    type KeyboardEvent,
    type MouseEvent,
    type PointerEvent,
    type RefObject,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from "react";
import {
    type EditedLayout,
    type EditedRoute,
    isEditable,
    type LayoutChange,
    mergeLayouts,
    mermaidFontFamily,
    type WorkspaceModel,
} from "../../model";
import type {
    AlignEdge,
    Anchor,
    CalculateLayoutOptions,
    CanvasCommand,
    DistributeAxis,
    SelectionState,
} from "../contract";
import type { TextBlock } from "../geometry/boundary";
import type { EntityLayout } from "../geometry/entity";
import { boundsOf, type MiddleBounds } from "../geometry/bounds";
import { labelPositionAt, nearestSide } from "../geometry/edge-editing";
import {
    isHorizontal,
    type RoutingMode,
    sidePoint,
} from "../geometry/routing/path";
import { resizedCanvas } from "../geometry/canvas";
import type { Point } from "../geometry/shapes/types";
import { type Guide, guideReach, snapBox } from "../geometry/snapping";
import { bringBackChange, calculatedChange, canvasChange } from "./commands";
import { type Arrangement, arrangeChange, moveChange } from "./arrange";
import { dragLayout } from "./drag";
import { elementAt, type HoverableBox, hoverEdges } from "./hover";
import { type EditKeyCommands, editKey } from "./edit-keys";
import {
    routeChange,
    sideChange,
    vertexTargets,
    withVertex,
} from "./edge-edits";
import {
    clickSelection,
    marqueeSelection,
    pressSelection,
    type SelectionOrder,
} from "./selection";
import {
    GLYPH_BOX,
    GLYPH_STROKE,
    GLYPHS,
    INDICATOR_GAP,
    INDICATOR_INSET,
    INDICATOR_MARGIN,
    INDICATOR_SIZE,
    indicatorKinds,
} from "../geometry/indicators";
import {
    breakLines,
    DESCRIPTION_GAP,
    type FixedHeights,
    fitLabel,
    ICON_LAYOUTS,
    ICON_SIZE,
    ICON_TOP_GAP,
    LINE_HEIGHT,
    labelText,
    METADATA_SCALE,
    NAME_GAP,
    NAME_SCALE,
    SIDE_PADDING,
    textWidth,
    textSize,
} from "../geometry/label";
import { EDGE_LABEL_PADDING, TECHNOLOGY_GAP } from "../geometry/edge-label";
import { borderDashes, paintPart } from "../geometry/paint";
import { lineDashes } from "../geometry/line";
import {
    type Presence,
    PRESENCE_OPACITY,
    type StepState,
    stepStateOf,
    TRANSITION_MS,
} from "./animation";
import { canvasMeasure, diagramFontFamily, whenFontLoads } from "./fonts";
import {
    type Activation,
    type ActivationType,
    type BoundaryBox,
    type Bounds,
    buildGraph,
    calculatedGraph,
    type ColorScheme,
    type EdgeLine,
    type ElementBox,
    type FocusItem,
    fitMaxZoom,
    type Graph,
    type GraphImage,
    type ImageState,
    imageBox,
    type Labels,
    panIntoView,
    readyFor,
    stepZoom,
    svgSize,
    type TargetKind,
    zoomLimits,
} from "./graph";
import styles from "./island.module.css";
import { fittedBox, middleOf } from "./leaf";
import { ICON_TILE } from "./scheme-icon";
import { type SequenceShape, sequenceGroups } from "./sequence-graph";

export type IslandState = {
    key: string;
    scheme: ColorScheme;
    labels: Labels;
    perspective: string | null;
    /** Null for the full view (spec 11). */
    step: number | null;
    editing: boolean;
    /** By view key (ADR 18); a view's graph rebuilds only when its own object changes. */
    layouts: ReadonlyMap<string, EditedLayout>;
    /** Edit mode's workspace swapped in after mount, over the `model` prop (spec 6). */
    model?: WorkspaceModel;
};

export class IslandStore {
    #state: IslandState;
    #listeners = new Set<() => void>();

    constructor(state: IslandState) {
        this.#state = state;
    }

    get = () => this.#state;

    set(patch: Partial<IslandState>) {
        this.#state = { ...this.#state, ...patch };
        for (const listener of this.#listeners) listener();
    }

    subscribe = (listener: () => void) => {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    };
}

/** Filled in once the canvas is mounted. */
export type IslandCommands = {
    fit(): void;
    zoomIn(): void;
    zoomOut(): void;
    /** Edit mode's commands (spec 9.2); no-ops in reading. */
    resizeCanvas?(command: CanvasCommand, recenter: boolean): void;
    bringBack?(): void;
    calculateLayout?(options: CalculateLayoutOptions): void;
    setRouting?(mode: RoutingMode): void;
    align?(edge: AlignEdge): void;
    distribute?(axis: DistributeAxis): void;
    /** Keys only, no button calls these (spec 9.2). */
    nudge?(step: Point): void;
    selectAll?(): void;
};

export type { ActivationType };

export type IslandProps = {
    model: WorkspaceModel;
    store: IslandStore;
    commands: IslandCommands;
    /** The `--font` family, or null for the fallback stack. */
    font: string | null;
    /** Once per view, after it is fitted and painted. */
    onPainted(key: string, graph: Graph): void;
    /** A painted view drew again, as after the font swap. */
    onRedrawn(graph: Graph): void;
    /** Escape on the canvas stops the animation (spec 6.2, 11). */
    onEscape(): void;
    onActivate(type: ActivationType, id: string, anchor: Anchor): void;
    /** The page draws the change through `setLayout` or lets it revert (spec 9.2). */
    onLayoutChanged?(change: LayoutChange): void;
    /** Spec 9.2, 10.2. */
    onSelectionChanged?(selection: SelectionState): void;
};

const FIT_PADDING = 0.05;

/** Lets editing zoom out past the canvas fit, so the canvas shows with room around it. */
const EDIT_ZOOM_OUT = 0.8;

/**
 * The one console call in shipped code, a deliberate exception to CODING_STANDARDS.md:
 * the page has nowhere else to report an authoring problem.
 */
function warnAuthor(message: string) {
    console.warn(message);
}

/* ---------------- indicators and activation (spec 6.1, 6.2, 9.2, 10.9) */

type IndicatorsProps = {
    targets: TargetKind[];
    color: string;
    /** In the flow when absent. */
    box?: Bounds;
    style?: CSSProperties;
};

/** Decoration for sighted readers. */
function Indicators({ targets, color, box, style }: IndicatorsProps) {
    return (
        <div
            data-indicators=""
            aria-hidden="true"
            style={{
                display: "flex",
                gap: INDICATOR_GAP,
                flexShrink: 0,
                ...(box && { position: "absolute", left: box.x, top: box.y }),
                ...style,
            }}
        >
            {indicatorKinds(targets).map((kind) => (
                <svg
                    key={kind}
                    aria-hidden="true"
                    data-indicator={kind}
                    width={INDICATOR_SIZE}
                    height={INDICATOR_SIZE}
                    viewBox={`0 0 ${GLYPH_BOX} ${GLYPH_BOX}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={GLYPH_STROKE}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    {GLYPHS[kind].map((d) => (
                        <path key={d} d={d} />
                    ))}
                </svg>
            ))}
        </div>
    );
}

const EDGE_HIT_WIDTH = 12;

/** A halo widens the line without moving its arrowhead or its dashes. */
const EDGE_HALO_WIDTH = 8;
const EDGE_HALO_OPACITY = 0.4;

/** Screen pixels. */
const PAN_STEP = 50;

/** Spec 6.2. */
const PAN_KEYS: Partial<Record<string, { x: number; y: number }>> = {
    ArrowLeft: { x: 1, y: 0 },
    ArrowRight: { x: -1, y: 0 },
    ArrowUp: { x: 0, y: 1 },
    ArrowDown: { x: 0, y: -1 },
};

/** `=` is `+` without Shift. */
const ZOOM_KEYS: Partial<Record<string, "fit" | "zoomIn" | "zoomOut">> = {
    "+": "zoomIn",
    "=": "zoomIn",
    "-": "zoomOut",
    _: "zoomOut",
    "0": "fit",
};

/** The island never navigates; the handle does. */
const Activate = createContext<IslandProps["onActivate"]>(() => {});

/** In editing a click never activates: pressing an element starts a drag (spec 10.3). */
const Editing = createContext(false);

type FocusRef = Pick<FocusItem, "type" | "id">;

const focusKey = (item: FocusRef) => `${item.type}:${item.id}`;

const INERT: { onClick?: (event: MouseEvent) => void } = {};

/** Spec 6.1, 6.2. An element activates itself; an edge names what it activates. */
function useTargetProps(
    item: FocusRef,
    targets: TargetKind[],
    label: string,
    activation: Activation | undefined = item.type === "element"
        ? { type: "element", id: item.id }
        : undefined,
) {
    const activate = useContext(Activate);
    const editing = useContext(Editing);
    if (targets.length === 0 || !activation) return INERT;
    return {
        className: styles.target,
        tabIndex: -1,
        role: "button",
        "aria-label": label,
        "aria-haspopup": targets.length > 1 ? ("menu" as const) : undefined,
        "data-focus-item": focusKey(item),
        "data-targets": targets.join(" "),
        onClick: editing
            ? undefined
            : (event: MouseEvent) => {
                  event.stopPropagation();
                  activate(activation.type, activation.id, {
                      x: event.clientX,
                      y: event.clientY,
                  });
              },
    };
}

type BoxNode = Node<ElementBox, "box">;
type BoundaryNode = Node<BoundaryBox, "boundary">;
type ImageNode = Node<{ src: string; alt: string }, "image">;
type PlaceholderNode = Node<{ color: string }, "placeholder">;
type CanvasNode = Node<Record<string, never>, "canvas">;
type SequenceNode = Node<
    {
        shapes: SequenceShape[];
        origin: Bounds;
        /** None for the full view. */
        presence?: Record<string, Presence>;
        transition?: string;
    },
    "sequence"
>;
type DiagramNode =
    | BoxNode
    | BoundaryNode
    | ImageNode
    | PlaceholderNode
    | CanvasNode
    | SequenceNode;
type LineEdge = Edge<
    EdgeLine & {
        presence: Presence;
        transition: string | undefined;
        /** Touches the hovered element. */
        highlighted: boolean;
    },
    "line"
>;

type ElementLabelProps = Pick<
    ElementBox,
    | "id"
    | "content"
    | "labelHeight"
    | "name"
    | "metadata"
    | "description"
    | "icon"
    | "iconTile"
    | "iconPosition"
    | "fontSize"
    | "fontFamily"
    | "fontWeight"
    | "color"
    | "targets"
    | "iconOnly"
>;

type FixedPartsProps = {
    name: string;
    metadata: string;
    fontSize: number;
    /** Bold unless a Mermaid node's source says otherwise. */
    fontWeight?: string;
    nameRef: RefObject<HTMLDivElement | null>;
    metadataRef: RefObject<HTMLDivElement | null>;
};

function FixedParts({
    name,
    metadata,
    fontSize,
    fontWeight = "bold",
    nameRef,
    metadataRef,
}: FixedPartsProps) {
    return (
        <>
            <div
                ref={nameRef}
                data-element-name=""
                style={{
                    flexShrink: 0,
                    fontWeight,
                    fontSize: textSize(fontSize * NAME_SCALE),
                    whiteSpace: "pre-line",
                }}
            >
                {breakLines(name)}
            </div>
            {metadata && (
                <div
                    ref={metadataRef}
                    data-element-metadata=""
                    style={{
                        flexShrink: 0,
                        marginTop: NAME_GAP,
                        fontSize: textSize(fontSize * METADATA_SCALE),
                    }}
                >
                    {metadata}
                </div>
            )}
        </>
    );
}

const heightsOf = (
    name: HTMLElement,
    metadata: HTMLElement | null,
): FixedHeights => ({
    name: name.offsetHeight,
    metadata: metadata?.offsetHeight,
});

/**
 * The light tile an all-dark icon sits on, on the dark canvas
 * (`scheme-icon.ts`); the icon keeps its own colors.
 */
const ICON_TILE_STYLE = {
    background: ICON_TILE.color,
    borderRadius: ICON_TILE.radius,
    padding: ICON_TILE.inset,
    boxSizing: "border-box",
} as const;

/**
 * Content never resizes the element (spec 9.1, 9.2). A dropped Left icon widens the text,
 * so a hidden probe keeps measuring at the narrower width to bring the icon back.
 */
function ElementLabel({
    id,
    content,
    labelHeight,
    name,
    metadata,
    description,
    icon,
    iconTile,
    iconPosition,
    fontSize,
    fontFamily,
    fontWeight,
    color,
    targets,
    iconOnly,
}: ElementLabelProps) {
    const layout = ICON_LAYOUTS[iconPosition];
    const indicators = targets.length > 0;
    const nameRef = useRef<HTMLDivElement>(null);
    const metadataRef = useRef<HTMLDivElement>(null);
    const probeNameRef = useRef<HTMLDivElement>(null);
    const probeMetadataRef = useRef<HTMLDivElement>(null);
    const [showIcon, setShowIcon] = useState(Boolean(icon));
    const [lines, setLines] = useState<number | undefined>(undefined);
    const warned = useRef(false);
    const probing = Boolean(icon) && !showIcon && layout.inset > 0;

    // Resizing is also how a late web font reflows the label (spec 9.5).
    useLayoutEffect(() => {
        const nameBlock = nameRef.current;
        if (!nameBlock) return;
        const measure = () => {
            const drawn = heightsOf(nameBlock, metadataRef.current);
            const probe = probeNameRef.current;
            const fit = fitLabel({
                height: labelHeight,
                fontSize,
                iconPosition,
                ...drawn,
                withIcon: !icon
                    ? undefined
                    : probe
                      ? heightsOf(probe, probeMetadataRef.current)
                      : drawn,
                description: Boolean(description),
                indicators,
            });
            // A Left icon changes the text width, so these heights are stale.
            if (fit.icon !== showIcon) return setShowIcon(fit.icon);
            setLines(fit.descriptionLines);
            if (fit.overflows && !warned.current) {
                warned.current = true;
                // Spec 9.1.
                warnAuthor(
                    `Element ${id} ("${name}"): its name and metadata do not fit its ${content.width}×${content.height} content area.`,
                );
            }
        };
        measure();
        const observer = new ResizeObserver(measure);
        const blocks = [
            nameBlock,
            metadataRef.current,
            probeNameRef.current,
            probeMetadataRef.current,
        ];
        for (const block of blocks) if (block) observer.observe(block);
        return () => observer.disconnect();
    }, [
        content,
        labelHeight,
        description,
        fontSize,
        icon,
        iconPosition,
        id,
        indicators,
        name,
        showIcon,
    ]);

    const beside = showIcon && layout.beside;
    const image = showIcon && icon && (
        <img
            src={icon}
            alt=""
            style={{
                flexShrink: 0,
                // A tile is as wide as the icon.
                width: beside || iconTile ? ICON_SIZE : "100%",
                height: ICON_SIZE,
                objectFit: "contain",
                ...(iconTile && ICON_TILE_STYLE),
                marginTop: layout.margin.top,
                marginBottom: layout.margin.bottom,
                marginRight: layout.margin.right,
            }}
        />
    );
    const column = {
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        overflowWrap: "break-word",
    } as const;

    // The indicator row sits above a Bottom icon (spec 9.2).
    const iconLast = layout.after && image;
    return (
        <div
            data-element-label=""
            style={{
                position: "absolute",
                left: content.x,
                top: content.y,
                width: content.width,
                height: content.height,
                boxSizing: "border-box",
                padding: `0 ${SIDE_PADDING}px`,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                color,
                fontSize,
                fontFamily: fontFamily
                    ? `${fontFamily}, var(--diagram-font)`
                    : undefined,
                lineHeight: LINE_HEIGHT,
            }}
        >
            <div
                style={{
                    flex: "1 1 0",
                    minHeight: 0,
                    width: "100%",
                    display: "flex",
                    flexDirection: beside ? "row" : "column",
                    // An icon-only element's icon stays where edges end on
                    // it, whatever its text measures (ADR 34).
                    justifyContent: iconOnly ? "flex-start" : "center",
                    paddingTop: iconOnly ? ICON_TOP_GAP : undefined,
                    alignItems: "center",
                }}
            >
                {probing && (
                    <div
                        aria-hidden="true"
                        style={{
                            ...column,
                            position: "absolute",
                            visibility: "hidden",
                            width: textWidth(content.width, iconPosition, true),
                        }}
                    >
                        <FixedParts
                            name={name}
                            metadata={metadata}
                            fontSize={fontSize}
                            fontWeight={fontWeight}
                            nameRef={probeNameRef}
                            metadataRef={probeMetadataRef}
                        />
                    </div>
                )}
                {!layout.after && image}
                <div
                    style={{
                        ...column,
                        flexShrink: 0,
                        width: textWidth(content.width, iconPosition, showIcon),
                    }}
                >
                    <FixedParts
                        name={name}
                        metadata={metadata}
                        fontSize={fontSize}
                        fontWeight={fontWeight}
                        nameRef={nameRef}
                        metadataRef={metadataRef}
                    />
                    {description && lines !== 0 && (
                        <div
                            data-element-description=""
                            style={{
                                flexShrink: 0,
                                marginTop: DESCRIPTION_GAP,
                                whiteSpace: "pre-line",
                                overflow: "hidden",
                                // Unclamped only before the first
                                // measurement, which runs before paint.
                                ...(lines !== undefined && {
                                    display: "-webkit-box",
                                    WebkitBoxOrient: "vertical",
                                    WebkitLineClamp: lines,
                                }),
                            }}
                        >
                            {breakLines(description)}
                        </div>
                    )}
                </div>
                {!indicators && iconLast}
            </div>
            {indicators && (
                <div
                    style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        paddingBottom: INDICATOR_INSET,
                    }}
                >
                    <Indicators
                        targets={targets}
                        color={color}
                        style={{ marginTop: INDICATOR_MARGIN }}
                    />
                    {iconLast}
                </div>
            )}
        </div>
    );
}

/* ---------------- ERD entities */

/* Export draws the same entity layout without the toggle (`export-svg.ts`). */

const EntityToggle = createContext<(id: string) => void>(() => {});

const toggleFocusKey = (id: string) => `toggle:${id}`;

type EntityBodyProps = {
    id: string;
    name: string;
    entity: EntityLayout;
    color: string;
    fontFamily?: string;
};

/** In a 16 unit box. */
const PLUS = "M4 8h8M8 4v8";
const MINUS = "M4 8h8";

function EntityBody({ id, name, entity, color, fontFamily }: EntityBodyProps) {
    const toggle = useContext(EntityToggle);
    const action = entity.collapsed ? "Expand" : "Collapse";
    return (
        <div
            data-entity=""
            data-collapsed={entity.collapsed ? "" : undefined}
            style={{
                position: "absolute",
                inset: 0,
                fontFamily: fontFamily
                    ? `${fontFamily}, var(--diagram-font)`
                    : undefined,
            }}
        >
            {entity.rows.map((row) => (
                <div
                    key={row.y}
                    data-entity-row=""
                    style={{
                        position: "absolute",
                        left: row.x,
                        top: row.y,
                        width: row.width,
                        height: row.height,
                        background: row.fill,
                        boxShadow: `inset 0 1px 0 ${row.rule}`,
                    }}
                />
            ))}
            {entity.texts.map((text) => (
                <div
                    key={`${text.part}:${text.y}:${text.x}`}
                    data-entity-text={text.part}
                    style={{
                        position: "absolute",
                        left: text.x,
                        top: text.y,
                        width: text.width,
                        height: text.fontSize * LINE_HEIGHT,
                        fontSize: text.fontSize,
                        lineHeight: LINE_HEIGHT,
                        fontWeight: text.bold ? "bold" : "normal",
                        fontStyle: text.italic ? "italic" : undefined,
                        color: text.color,
                        opacity: text.opacity < 1 ? text.opacity : undefined,
                        textAlign: text.align === "middle" ? "center" : "left",
                        whiteSpace: "pre",
                        overflow: "hidden",
                    }}
                >
                    {text.text}
                </div>
            ))}
            {entity.toggle && (
                // Always the last child, so the button keeps focus as the entity flips.
                <button
                    type="button"
                    className={`nodrag nopan ${styles.toggle}`}
                    tabIndex={-1}
                    data-focus-item={toggleFocusKey(id)}
                    data-entity-toggle=""
                    aria-expanded={!entity.collapsed}
                    aria-label={`${action} ${name}`}
                    title={`${action} ${name}`}
                    onClick={(event) => {
                        event.stopPropagation();
                        toggle(id);
                    }}
                    style={{
                        position: "absolute",
                        left: entity.toggle.x - entity.toggle.size / 2,
                        top: entity.toggle.y - entity.toggle.size / 2,
                        width: entity.toggle.size,
                        height: entity.toggle.size,
                        padding: 0,
                        display: "grid",
                        placeItems: "center",
                        border: "1.5px solid currentColor",
                        borderRadius: "50%",
                        background: "transparent",
                        color,
                        cursor: "pointer",
                        pointerEvents: "all",
                    }}
                >
                    <svg
                        width="14"
                        height="14"
                        viewBox="0 0 16 16"
                        aria-hidden="true"
                    >
                        <path
                            d={entity.collapsed ? PLUS : MINUS}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                        />
                    </svg>
                </button>
            )}
        </div>
    );
}

/** Opacity applies to the parts as one group, so overlaps show no seams (spec 9.4). */
function BoxElement({ data }: NodeProps<BoxNode>) {
    const fullText = labelText(data.name, data.metadata, data.description);
    const target = useTargetProps(
        { type: "element", id: data.id },
        data.targets,
        fullText,
    );

    return (
        // biome-ignore lint/a11y/useAriaPropsSupportedByRole: useTargetProps gives the element its button role when it has targets
        <div
            data-element-id={data.id}
            data-shape={data.shape}
            title={data.tooltip ?? fullText}
            aria-label={fullText}
            {...target}
            style={{ position: "relative", width: "100%", height: "100%" }}
        >
            {/* React Flow drops every edge of a node without a handle (#23). */}
            <Handle
                type="source"
                position={Position.Top}
                isConnectable={false}
                style={{ opacity: 0, pointerEvents: "none" }}
            />
            <svg
                aria-hidden="true"
                width={data.width}
                height={data.height}
                style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    overflow: "visible",
                }}
            >
                <g opacity={data.opacity}>
                    {data.parts.map((part, index) => (
                        <path
                            // biome-ignore lint/suspicious/noArrayIndexKey: a shape's parts are a fixed list, drawn back to front
                            key={index}
                            data-paint={part.paint}
                            d={part.d}
                            {...paintPart(part.paint, data)}
                        />
                    ))}
                </g>
            </svg>
            {data.entity ? (
                <EntityBody
                    id={data.id}
                    name={data.name}
                    entity={data.entity}
                    color={data.color}
                    fontFamily={data.fontFamily}
                />
            ) : (
                // A new name, metadata or icon restarts the label's fitting.
                <ElementLabel
                    key={[data.name, data.metadata, data.icon].join("\n")}
                    {...data}
                />
            )}
            {data.instances && (
                <TextLines
                    block={data.instances}
                    bold
                    color={data.color}
                    instanceCount
                />
            )}
        </div>
    );
}

type TextLinesProps = {
    block: TextBlock;
    bold?: boolean;
    color: string;
    /** Where the block's container starts down the box. */
    top?: number;
    /** Marks a deployment node's `x<instances>`. */
    instanceCount?: boolean;
};

/** Lines the geometry broke (spec 8): nothing may wrap them again. */
function TextLines({
    block,
    bold,
    color,
    top = 0,
    instanceCount,
}: TextLinesProps) {
    return (
        <div
            data-instance-count={instanceCount ? "" : undefined}
            style={{
                position: "absolute",
                left: block.x,
                top: block.y - top,
                width: block.width,
                fontSize: block.fontSize,
                fontWeight: bold ? "bold" : undefined,
                lineHeight: LINE_HEIGHT,
                whiteSpace: "pre",
                color,
            }}
        >
            {block.lines.map((line, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: wrapped lines are a fixed list, top to bottom
                <div key={index}>{line}</div>
            ))}
        </div>
    );
}

/**
 * Takes no pointer events, so a drag on it pans or draws a marquee (spec 8, 10.2).
 * It offers no targets, but its label stays in the DOM for screen readers.
 */
function BoundaryElement({ data }: NodeProps<BoundaryNode>) {
    const { band } = data;
    return (
        <div
            data-boundary-id={data.id}
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                pointerEvents: "none",
            }}
        >
            {/* No handle: no edge ends at a boundary (spec 10.6). */}
            <svg
                aria-hidden="true"
                width={data.width}
                height={data.height}
                style={{ position: "absolute", overflow: "visible" }}
            >
                <rect
                    width={data.width}
                    height={data.height}
                    rx={data.radius}
                    ry={data.radius}
                    fill={data.background}
                    stroke={data.stroke}
                    strokeWidth={data.strokeWidth}
                    strokeDasharray={borderDashes(
                        data.border,
                        data.strokeWidth,
                    )}
                    opacity={data.opacity}
                />
            </svg>
            <div
                data-boundary-label=""
                style={{
                    position: "absolute",
                    left: band.x,
                    top: band.y,
                    width: band.width,
                    height: band.height,
                }}
            >
                {data.icon && data.iconBox && (
                    <img
                        src={data.icon}
                        alt=""
                        style={{
                            position: "absolute",
                            left: data.iconBox.x,
                            top: data.iconBox.y - band.y,
                            width: data.iconBox.width,
                            height: data.iconBox.height,
                            objectFit: "contain",
                            ...(data.iconTile && ICON_TILE_STYLE),
                        }}
                    />
                )}
                <TextLines
                    block={data.name}
                    bold
                    color={data.color}
                    top={band.y}
                />
                {data.metadata && (
                    <TextLines
                        block={data.metadata}
                        color={data.color}
                        top={band.y}
                    />
                )}
                {data.instances && (
                    <TextLines
                        block={data.instances}
                        bold
                        color={data.color}
                        top={band.y}
                        instanceCount
                    />
                )}
            </div>
        </div>
    );
}

/** Spec 11. */
const presenceStyle = (presence: Presence, transition: string | undefined) => ({
    opacity: PRESENCE_OPACITY[presence],
    transition,
    pointerEvents: presence === "hidden" ? ("none" as const) : undefined,
});

const opacityTransition = (reduced: boolean) =>
    reduced ? undefined : `opacity ${TRANSITION_MS}ms ease`;

/** Opacity and viewport changes are instant under it (spec 11). */
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const subscribeReducedMotion = (callback: () => void) => {
    const query = window.matchMedia(REDUCED_MOTION);
    query.addEventListener("change", callback);
    return () => query.removeEventListener("change", callback);
};

const useReducedMotion = () =>
    useSyncExternalStore(
        subscribeReducedMotion,
        () => window.matchMedia(REDUCED_MOTION).matches,
    );

/**
 * Opacity goes on React Flow's wrapper so label and icon fade too; hidden nodes go inert
 * (spec 11). Image nodes never animate.
 */
function withPresence(
    nodes: DiagramNode[],
    stepState: StepState | undefined,
    transition: string | undefined,
): DiagramNode[] {
    if (!stepState) return nodes;
    return nodes.map((node) => {
        if (node.type === "sequence")
            return {
                ...node,
                data: {
                    ...node.data,
                    presence: stepState.sequence,
                    transition,
                },
            };
        const presence =
            node.type === "box"
                ? stepState.elements[node.id]
                : node.type === "boundary"
                  ? stepState.boundaries[node.data.id]
                  : undefined;
        if (!presence) return node;
        return {
            ...node,
            style: { ...node.style, ...presenceStyle(presence, transition) },
            ...(presence === "hidden" && {
                domAttributes: { ...node.domAttributes, inert: true },
            }),
        };
    });
}

/** Backs edge labels. */
const CanvasBackground = createContext("#ffffff");

/**
 * Draws the router's path, as React Flow's path helpers take no vertices (spec 10.1).
 * Line and arrowhead share one `<g opacity>` so overlaps don't double the alpha (spec 10.10).
 */
function RouteEdge({ id, data }: EdgeProps<LineEdge>) {
    const background = useContext(CanvasBackground);
    // Keyboard focus sits on the label (spec 10.9).
    const target = useTargetProps(
        { type: "edge", id },
        data?.targets ?? [],
        data?.name ?? "",
        data && { type: "relationship", id: data.id },
    );
    // In editing every edge takes the pointer (spec 12.1, 12.3, 12.7).
    // biome-ignore lint/correctness/useHookAtTopLevel: the flag is a build-time constant, so every render calls the same hooks (ADR 15)
    const editing = __RENDERIZR_EDIT_MODE__ && useContext(Editing);
    if (!data) return null;
    const {
        thickness,
        labelBox,
        labelLines,
        labelIndicators,
        presence,
        transition,
    } = data;
    const hidden = presence === "hidden";
    const active =
        data.targets.length > 0 || (__RENDERIZR_EDIT_MODE__ ? editing : false);

    return (
        <g
            data-relationship-id={data.id}
            data-order={data.order}
            aria-hidden={hidden || undefined}
            style={presenceStyle(presence, transition)}
        >
            {active && !hidden && (
                // biome-ignore lint/a11y/noStaticElementInteractions: the keyboard reaches the relationship through its label
                <path
                    data-hit-stroke=""
                    className={styles.hitStroke}
                    d={data.path}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={EDGE_HIT_WIDTH}
                    onClick={target.onClick}
                />
            )}
            <g opacity={data.opacity}>
                {data.highlighted && !hidden && (
                    <path
                        data-edge-halo=""
                        d={data.path}
                        fill="none"
                        stroke={data.color}
                        strokeOpacity={EDGE_HALO_OPACITY}
                        strokeWidth={thickness + EDGE_HALO_WIDTH}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pointerEvents="none"
                    />
                )}
                <BaseEdge
                    id={id}
                    interactionWidth={0}
                    path={data.path}
                    style={{
                        stroke: data.color,
                        strokeWidth: thickness,
                        strokeDasharray: lineDashes(data.style, thickness),
                        strokeLinecap:
                            data.style === "Dotted" ? "round" : undefined,
                    }}
                />
                <path
                    data-arrowhead=""
                    d={data.arrowhead}
                    fill={data.color}
                    stroke="none"
                />
                {data.markerStroke && (
                    // A Mermaid edge's stroked End markers: solid on any line.
                    <path
                        data-end-markers=""
                        d={data.markerStroke}
                        fill="none"
                        stroke={data.color}
                        strokeWidth={thickness}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                )}
            </g>
            {/* A sequence message's number and dots fade with its arrow. */}
            {data.marks?.map(sequenceShape)}
            {labelBox && labelLines && (
                <EdgeLabelRenderer>
                    {/* The browser never wraps these lines again (spec 10.8). */}
                    <div
                        data-relationship-label={data.id}
                        {...target}
                        inert={hidden || undefined}
                        style={{
                            ...presenceStyle(presence, transition),
                            position: "absolute",
                            transform: `translate(${labelBox.x}px, ${labelBox.y}px)`,
                            boxSizing: "border-box",
                            width: labelBox.width,
                            height: labelBox.height,
                            padding: EDGE_LABEL_PADDING,
                            lineHeight: LINE_HEIGHT,
                            color: data.labelColor ?? data.color,
                            background: data.labelBackground ?? background,
                            textAlign: "center",
                            whiteSpace: "pre",
                            pointerEvents: hidden
                                ? "none"
                                : active
                                  ? "all"
                                  : undefined,
                        }}
                    >
                        {labelIndicators && (
                            <Indicators
                                targets={data.targets}
                                color={data.color}
                                box={labelIndicators}
                            />
                        )}
                        <div
                            style={{
                                width: labelIndicators
                                    ? labelIndicators.x -
                                      EDGE_LABEL_PADDING -
                                      INDICATOR_GAP
                                    : undefined,
                            }}
                        >
                            {labelLines.description.length > 0 && (
                                <div
                                    style={{
                                        fontSize: data.fontSize,
                                        opacity: data.opacity,
                                    }}
                                >
                                    {labelLines.description.map((line, i) => (
                                        // biome-ignore lint/suspicious/noArrayIndexKey: lines are positional and never reorder
                                        <div key={i}>{line}</div>
                                    ))}
                                </div>
                            )}
                            {labelLines.technology.length > 0 && (
                                <div
                                    style={{
                                        fontSize: textSize(
                                            data.fontSize * METADATA_SCALE,
                                        ),
                                        marginTop: labelLines.description.length
                                            ? TECHNOLOGY_GAP
                                            : 0,
                                        opacity: data.opacity,
                                    }}
                                >
                                    {labelLines.technology.map((line, i) => (
                                        // biome-ignore lint/suspicious/noArrayIndexKey: lines are positional and never reorder
                                        <div key={i}>{line}</div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </EdgeLabelRenderer>
            )}
        </g>
    );
}

/** Natural size, never upscaled (spec 12); a drag on it pans. */
function ImagePicture({ data, width, height }: NodeProps<ImageNode>) {
    return (
        <img
            data-image-view=""
            src={data.src}
            alt={data.alt}
            width={width}
            height={height}
            draggable={false}
            style={{ display: "block", pointerEvents: "none" }}
        />
    );
}

/** Spec 12. */
function ImagePlaceholder({ data }: NodeProps<PlaceholderNode>) {
    return (
        <div
            data-image-unavailable=""
            style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: data.color,
                fontSize: 24,
                pointerEvents: "none",
            }}
        >
            Image not available
        </div>
    );
}

/** Spec 14. Lets every pointer event through. */
function CanvasFrame() {
    return <div data-canvas-frame="" className={styles.canvasFrame} />;
}

/** One shared object: a fresh one per render caused a ResizeObserver loop. */
const LOADING: ImageState = { status: "loading" };

/** Spec 12. A new `src`, as after `setColorScheme`, starts loading again. */
function useImage(key: string, picture: GraphImage | undefined): ImageState {
    const src = picture?.src;
    /** A state for any other subject is stale. */
    const subject = picture ? `${key}\n${src ?? ""}` : null;
    const [state, setState] = useState<{
        subject: string | null;
        image: ImageState;
    }>({ subject: null, image: LOADING });

    useEffect(() => {
        if (subject === null) return;
        const fail = (reason: string) => {
            // Spec 13.
            warnAuthor(`Image view "${key}": ${reason}`);
            setState({ subject, image: { status: "failed", reason } });
        };
        if (src === undefined) {
            fail("it has no content, contentLight or contentDark.");
            return;
        }
        const image = new Image();
        image.onload = () => {
            if (image.naturalWidth > 0 && image.naturalHeight > 0) {
                // An SVG with no size of its own takes it from its viewBox.
                const size = svgSize(src) ?? {
                    width: image.naturalWidth,
                    height: image.naturalHeight,
                };
                setState({
                    subject,
                    image: { status: "loaded", src, ...size },
                });
            } else {
                fail("its image has no size.");
            }
        };
        image.onerror = () =>
            fail(
                /^https?:/i.test(src)
                    ? `${src} could not be loaded; the build did not inline it.`
                    : "its image could not be decoded.",
            );
        image.src = src;
        return () => {
            image.onload = null;
            image.onerror = null;
        };
    }, [subject, key, src]);

    return subject !== null && state.subject === subject
        ? state.image
        : LOADING;
}

const STATIC_NODE_PROPS = {
    position: { x: 0, y: 0 },
    draggable: false,
    selectable: false,
    connectable: false,
    focusable: false,
};

type Drawing = { nodes: DiagramNode[]; bounds: Bounds | undefined };

const NOTHING: Drawing = { nodes: [], bounds: undefined };

/**
 * An image view draws nothing while it loads (spec 12). Other views fit their stored
 * canvas too, so content sits where the author put it.
 */
function drawingOf(graph: Graph | undefined, image: ImageState): Drawing {
    if (!graph) return NOTHING;
    if (!graph.image) {
        const bounds = graph.frame
            ? boundsOf([graph.frame, graph.bounds])
            : graph.bounds;
        return { nodes: toNodes(graph), bounds };
    }
    const box = imageBox(graph.image, graph.color, image);
    if (!box) return NOTHING;
    return {
        nodes: [{ ...STATIC_NODE_PROPS, id: "image", ...box }],
        bounds: { x: 0, y: 0, width: box.width, height: box.height },
    };
}

/** Replaces the canvas for this view only; nothing is thrown out of the island (spec 13). */
function ViewError({ graph }: { graph: Graph }) {
    return (
        <div
            data-view-error=""
            role="alert"
            style={{
                width: "100%",
                height: "100%",
                boxSizing: "border-box",
                padding: 32,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                color: graph.color,
                fontSize: 16,
            }}
        >
            {graph.error}
        </div>
    );
}

const reactName = (name: string) =>
    name.startsWith("data-")
        ? name
        : name.replace(/-([a-z])/g, (_, letter: string) =>
              letter.toUpperCase(),
          );

/** Shapes draw in layout order and never reorder, so the index keys them. */
const sequenceShape = ({ tag, attrs, text }: SequenceShape, key: number) =>
    createElement(
        tag,
        {
            key,
            ...Object.fromEntries(
                Object.entries(attrs).map(([name, value]) => [
                    reactName(name),
                    value,
                ]),
            ),
        },
        text,
    );

/**
 * Drawn twice, behind and in front of the edges (spec: Sequence diagrams). Each unit
 * fades as one group so its parts don't show through each other.
 */
function SequenceLayer({ data }: NodeProps<SequenceNode>) {
    const { shapes, origin, presence, transition } = data;
    return (
        <svg
            aria-hidden="true"
            width={origin.width}
            height={origin.height}
            style={{ overflow: "visible", pointerEvents: "none" }}
        >
            <g transform={`translate(${-origin.x} ${-origin.y})`}>
                {sequenceGroups(shapes).map((group, i) => {
                    if (group.key === undefined)
                        return sequenceShape(group.shapes[0], i);
                    const shown = presence?.[group.key] ?? "shown";
                    return (
                        <g
                            key={group.key}
                            data-unit={group.key}
                            style={{
                                opacity: PRESENCE_OPACITY[shown],
                                transition,
                            }}
                        >
                            {group.shapes.map(sequenceShape)}
                        </g>
                    );
                })}
            </g>
        </svg>
    );
}

const nodeTypes = {
    box: BoxElement,
    boundary: BoundaryElement,
    image: ImagePicture,
    placeholder: ImagePlaceholder,
    canvas: CanvasFrame,
    sequence: SequenceLayer,
};
const edgeTypes = { line: RouteEdge };
/**
 * The page's footer credits React Flow instead. Development warns about the hidden
 * badge; built sites never run that check.
 */
const proOptions = { hideAttribution: true };
const nodeOrigin: [number, number] = [0, 0];
const zoomKeys = ["Meta", "Control"];
/** `rect` in screen pixels, its start in model units, with the viewport then. */
type MarqueeState = {
    rect: Bounds & { startX: number; startY: number };
    transform: [number, number, number];
};

/**
 * One gesture frame in editing (spec 10.1, 11, 12). `raw` is where the pointer has the
 * elements, `positions` where they rest once snapped; `side` is an edge end's (spec 12.4).
 */
type Frame = {
    key: string;
    layout: EditedLayout;
    guides: Guide[];
    raw?: ReadonlyMap<string, Point>;
    positions?: ReadonlyMap<string, Point>;
    change?: LayoutChange | null;
    side?: Guide;
};

/** One object, so an empty selection never redraws. */
const NONE: SelectionOrder = [];
/** Above every React Flow node, which sit at 0 and up. */
const GUIDES_Z = 1000;
/** In editing the middle and the right button pan (spec 10.1). */
const EDIT_PAN_BUTTONS = [1, 2];

/** A modified click toggles, a modified marquee adds. */
const modified = (event: {
    shiftKey: boolean;
    metaKey: boolean;
    ctrlKey: boolean;
}) => event.shiftKey || event.metaKey || event.ctrlKey;

const elementNodeId = (target: EventTarget) =>
    target instanceof Element
        ? target.closest<HTMLElement>(".react-flow__node-box")?.dataset.id
        : undefined;

/** Spec 10.4, 11. */
function Guides({ guides }: { guides: Guide[] }) {
    return (
        <ViewportPortal>
            <svg
                aria-hidden="true"
                data-alignment-guides=""
                width={1}
                height={1}
                style={{
                    position: "absolute",
                    overflow: "visible",
                    pointerEvents: "none",
                    zIndex: GUIDES_Z,
                }}
            >
                {guides.map(({ from, to }) => (
                    <line
                        key={`${from.x},${from.y},${to.x},${to.y}`}
                        x1={from.x}
                        y1={from.y}
                        x2={to.x}
                        y2={to.y}
                        stroke="var(--color-primary)"
                        strokeWidth={1}
                        strokeDasharray="4 3"
                        vectorEffect="non-scaling-stroke"
                    />
                ))}
            </svg>
        </ViewportPortal>
    );
}

/** Screen pixels (spec 12.3). */
const HANDLE_SIZE = 10;

type EdgeMarksProps = {
    graph: Graph;
    stepState: StepState | undefined;
    selected: string | undefined;
    side: Guide | undefined;
    zoom: number;
    onVertex(event: PointerEvent<Element>, edge: EdgeLine, index: number): void;
    onRemove(edge: EdgeLine, index: number): void;
    onEnd(
        event: PointerEvent<Element>,
        edge: EdgeLine,
        end: "source" | "target",
    ): void;
};

/** Spec 10.4, 12.1, 12.3, 12.4. Handles keep their screen size at any zoom. */
function EdgeMarks({
    graph,
    stepState,
    selected,
    side,
    zoom,
    onVertex,
    onRemove,
    onEnd,
}: EdgeMarksProps) {
    const size = HANDLE_SIZE / zoom;
    const handle = {
        className: "nodrag nopan",
        fill: "var(--color-surface)",
        stroke: "var(--color-primary)",
        strokeWidth: 2 / zoom,
        style: { pointerEvents: "all" as const, cursor: "move" },
    };
    const shown = graph.edges.filter(
        (edge) => stepState?.edges[edge.key] !== "hidden",
    );
    const edge = shown.find((each) => each.key === selected);
    return (
        <ViewportPortal>
            <svg
                aria-hidden="true"
                data-edge-marks=""
                width={1}
                height={1}
                style={{
                    position: "absolute",
                    overflow: "visible",
                    pointerEvents: "none",
                    zIndex: GUIDES_Z,
                }}
            >
                {edge && (
                    <path
                        data-selected-edge={edge.key}
                        d={edge.path}
                        fill="none"
                        stroke="var(--color-primary)"
                        strokeOpacity={0.35}
                        strokeWidth={edge.thickness + 8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                )}
                {side && (
                    <line
                        data-chosen-side=""
                        x1={side.from.x}
                        y1={side.from.y}
                        x2={side.to.x}
                        y2={side.to.y}
                        stroke="var(--color-primary)"
                        strokeWidth={4 / zoom}
                    />
                )}
                {shown.flatMap((line) =>
                    line.vertices.map((vertex, index) => (
                        // biome-ignore lint/a11y/noStaticElementInteractions: vertex handles are pointer-only; the keyboard nudges the selection instead
                        <circle
                            // biome-ignore lint/suspicious/noArrayIndexKey: a vertex is its place in the route
                            key={`${line.key}:${index}`}
                            data-vertex-handle={`${line.key}:${index}`}
                            cx={vertex.x}
                            cy={vertex.y}
                            r={size / 2}
                            {...handle}
                            onPointerDown={(event) => {
                                if (event.button === 0)
                                    onVertex(event, line, index);
                            }}
                            onDoubleClick={(event) => {
                                event.stopPropagation();
                                onRemove(line, index);
                            }}
                        />
                    )),
                )}
                {edge &&
                    (["source", "target"] as const).map((end) => (
                        <rect
                            key={end}
                            data-edge-end-handle={end}
                            x={edge[end].x - size / 2}
                            y={edge[end].y - size / 2}
                            width={size}
                            height={size}
                            {...handle}
                            onPointerDown={(event) => {
                                if (event.button === 0) onEnd(event, edge, end);
                            }}
                        />
                    ))}
            </svg>
        </ViewportPortal>
    );
}

/** Below the edges at 0, so a boundary's fill never hides an edge crossing it. */
const BOUNDARY_Z = -1000;

/** No element id takes it: those are numbers. */
const CANVAS_NODE = "canvas:frame";

/** Behind every boundary (spec 14). */
const canvasNode = ({ width, height }: Graph["canvas"]): CanvasNode => ({
    ...STATIC_NODE_PROPS,
    id: CANVAS_NODE,
    type: "canvas",
    width,
    height,
    zIndex: BOUNDARY_Z - 1,
    data: {},
});

function toBoundaryNodes(graph: Graph): BoundaryNode[] {
    return graph.boundaries.map((boundary) => ({
        id: `boundary:${boundary.id}`,
        type: "boundary",
        position: { x: boundary.x, y: boundary.y },
        width: boundary.width,
        height: boundary.height,
        zIndex: BOUNDARY_Z + boundary.depth,
        data: boundary,
        draggable: false,
        selectable: false,
        connectable: false,
    }));
}

/** Boundaries first, so at equal depth they draw underneath. */
function toNodes(graph: Graph): (BoxNode | BoundaryNode | SequenceNode)[] {
    return [
        ...toSequenceNodes(graph),
        ...toBoundaryNodes(graph),
        ...toElementNodes(graph),
    ];
}

/** The back layer sits with the boundaries; the front one over the edges, under participants. */
function toSequenceNodes(graph: Graph): SequenceNode[] {
    const { sequence } = graph;
    if (!sequence) return [];
    const origin = graph.bounds;
    return (
        [
            ["back", sequence.back, BOUNDARY_Z],
            ["front", sequence.front, 0],
        ] as const
    ).map(([layer, shapes, zIndex]) => ({
        ...STATIC_NODE_PROPS,
        id: `sequence:${layer}`,
        type: "sequence",
        position: { x: origin.x, y: origin.y },
        width: origin.width,
        height: origin.height,
        zIndex,
        data: { shapes, origin },
    }));
}

/**
 * `element` as snapping sees it: its box, with its icon's center as its
 * middle line when it draws icon-only (ADR 34).
 */
const snapBounds = (element: ElementBox): MiddleBounds => {
    const { x, y, width, height } = element;
    const middle = middleOf(element);
    return { x, y, width, height, ...(middle !== undefined && { middle }) };
};

/**
 * The box a drag snaps by: the one around the moving `elements`, its middle
 * line theirs when they all share one, as a row of icons lined up does.
 */
function movingBox(elements: readonly ElementBox[]): MiddleBounds | undefined {
    const box = boundsOf(elements);
    if (!box) return undefined;
    const middles = new Set(
        elements.map((e) => {
            const { y, middle = e.height / 2 } = snapBounds(e);
            return y + middle;
        }),
    );
    return middles.size === 1
        ? { ...box, middle: [...middles][0] - box.y }
        : box;
}

/**
 * Where a selected icon-only element draws its frame, as the custom
 * properties `island.module.css` reads, relative to its box.
 */
const fittedFrame = (fitted: Bounds): CSSProperties =>
    ({
        "--fitted-x": `${fitted.x}px`,
        "--fitted-y": `${fitted.y}px`,
        "--fitted-width": `${fitted.width}px`,
        "--fitted-height": `${fitted.height}px`,
    }) as CSSProperties;

function toElementNodes(graph: Graph): BoxNode[] {
    return graph.elements.map((element) => ({
        id: element.id,
        type: "box",
        position: { x: element.x, y: element.y },
        width: element.width,
        height: element.height,
        data: element,
        // An icon-only element's hit area and selection frame its fitted
        // box, the icon and name it draws (ADR 34).
        ...(element.fitted && {
            style: fittedFrame(element.fitted),
            domAttributes: { "data-fitted": "" } as BoxNode["domAttributes"],
        }),
        draggable: false,
        selectable: false,
        connectable: false,
        // Given up front so edges render without waiting for React Flow
        // to measure the hidden handle.
        handles: [
            {
                type: "source" as const,
                position: Position.Top,
                x: element.width / 2,
                y: 0,
                width: 1,
                height: 1,
            },
        ],
    }));
}

function toEdges(
    graph: Graph,
    stepState: StepState | undefined,
    transition: string | undefined,
    hovered: string | undefined,
): LineEdge[] {
    return hoverEdges(graph.edges, hovered).map(({ edge, highlighted }) => ({
        id: edge.key,
        type: "line",
        source: edge.sourceId,
        target: edge.targetId,
        data: {
            ...edge,
            presence: stepState?.edges[edge.key] ?? "shown",
            transition,
            highlighted,
        },
        selectable: false,
    }));
}

/** Spec 10.2. */
type EditSelection = {
    /** The reference element first. */
    selected: SelectionOrder;
    /** A marquee's selection while one is drawn. */
    shown: SelectionOrder;
    select(ids: SelectionOrder): void;
    startMarquee(event: MouseEvent | globalThis.MouseEvent): void;
    endMarquee(): void;
    /** Never with elements selected (spec 12.1); builds never read it (ADR 15). */
    edge?: EdgeLine;
    selectEdge?(key: string): void;
};

const READING_SELECTION: EditSelection = {
    selected: NONE,
    shown: NONE,
    select: () => {},
    startMarquee: () => {},
    endMarquee: () => {},
};

const focusedElement = (target: EventTarget | null) => {
    const item =
        target instanceof HTMLElement ? target.dataset.focusItem : undefined;
    return item?.startsWith("element:") ? item.slice(8) : undefined;
};

export type EditKeysOptions = {
    wrapper: RefObject<HTMLElement | null>;
    /** Where the engine's handle finds `align` and `distribute`. */
    commands: EditKeyCommands;
    /** Null when nothing can be edited. */
    view: Graph | null;
    viewKey: string;
    edited: EditedLayout | undefined;
    selected: SelectionOrder;
    select(ids: SelectionOrder): void;
    /** Select all skips the step's hidden elements. */
    stepState: StepState | undefined;
    onLayoutChanged?(change: LayoutChange): void;
};

/**
 * Each arranging command is one layout change; a nudge with nothing selected pans (spec 13).
 * A Space tap with no pointer press between toggles the focused element; held, Space pans.
 */
export function useEditKeys({
    wrapper,
    commands,
    view,
    viewKey,
    edited,
    selected,
    select,
    stepState,
    onLayoutChanged,
}: EditKeysOptions): (event: KeyboardEvent) => boolean {
    const tap = useRef<string | undefined>(undefined);
    const latest = useRef({ selected, select });
    latest.current = { selected, select };

    useEffect(() => {
        const arrange = (arrangement: Arrangement) => {
            const change =
                view &&
                arrangeChange(viewKey, view, edited, selected, arrangement);
            if (change) onLayoutChanged?.(change);
        };
        commands.align = (edge) => arrange({ align: edge });
        commands.distribute = (axis) => arrange({ distribute: axis });
        commands.nudge = (step) => arrange({ nudge: step });
        commands.selectAll = () => {
            if (!view) return;
            select(
                view.elements
                    .filter(({ id }) => stepState?.elements[id] !== "hidden")
                    .map(({ id }) => id),
            );
        };
    }, [
        commands,
        view,
        viewKey,
        edited,
        selected,
        select,
        stepState,
        onLayoutChanged,
    ]);

    useEffect(() => {
        const element = wrapper.current;
        if (!element) return;
        const cancel = () => {
            tap.current = undefined;
        };
        const onKeyUp = (event: globalThis.KeyboardEvent) => {
            const id = tap.current;
            tap.current = undefined;
            if (event.code !== "Space" || id === undefined) return;
            const { selected, select } = latest.current;
            select(clickSelection(selected, id, true));
        };
        element.addEventListener("pointerdown", cancel, true);
        element.addEventListener("keyup", onKeyUp);
        return () => {
            element.removeEventListener("pointerdown", cancel, true);
            element.removeEventListener("keyup", onKeyUp);
        };
    }, [wrapper]);

    return (event) => {
        if (event.code === "Space") {
            const id = focusedElement(event.target);
            if (id === undefined) return false;
            event.preventDefault();
            if (!event.repeat) tap.current = id;
            return true;
        }
        const key = editKey(event);
        if (!key) return false;
        if (key.command === "nudge") {
            if (selected.length === 0) return false;
            commands.nudge?.(key.step);
        } else if (key.command === "align") commands.align?.(key.edge);
        else if (key.command === "distribute") commands.distribute?.(key.axis);
        else commands.selectAll?.();
        event.preventDefault();
        return true;
    };
}

/**
 * Edits and a swapped-in workspace never refit the canvas; only a new view fits (spec 6.3, 10.1).
 * A swapped-in workspace paints again, so the page hears the new one.
 */
export function useKeepViewport(
    viewKey: string,
    edited: unknown,
    model: unknown,
    moved: { current: boolean },
    painted: { current: string | null },
) {
    const last = useRef({ viewKey, edited, model });
    useEffect(() => {
        const before = last.current;
        last.current = { viewKey, edited, model };
        if (before.viewKey !== viewKey) return;
        if (before.edited !== edited || before.model !== model)
            moved.current = true;
        if (before.model !== model) painted.current = null;
    }, [viewKey, edited, model, moved, painted]);
}

/**
 * Never saved or undone (ADR 18); selecting an edge or elements clears the other
 * (spec 10.2, 12.1). A marquee selects live from `kept`, and its drop commits.
 */
function useEditSelection(
    viewKey: string,
    editable: boolean,
    drawn: Graph | undefined,
    stepState: StepState | undefined,
    onSelectionChanged: IslandProps["onSelectionChanged"],
): EditSelection {
    const [selection, setSelection] = useState<{
        key: string;
        ids: SelectionOrder;
        edge?: string;
    }>({ key: viewKey, ids: NONE });
    const selected = useMemo(() => {
        if (!editable || selection.key !== viewKey || !drawn) return NONE;
        const ids = new Set(drawn.elements.map((element) => element.id));
        const kept = selection.ids.filter((id) => ids.has(id));
        return kept.length === selection.ids.length ? selection.ids : kept;
    }, [editable, selection, viewKey, drawn]);
    const select = useCallback(
        (ids: SelectionOrder) => setSelection({ key: viewKey, ids }),
        [viewKey],
    );
    const edge =
        editable && selection.key === viewKey && selection.edge !== undefined
            ? drawn?.edges.find((each) => each.key === selection.edge)
            : undefined;

    const marquee = useStore((flowState) =>
        flowState.userSelectionActive ? flowState.userSelectionRect : null,
    );
    const transform = useStore((flowState) => flowState.transform);
    const kept = useRef<SelectionOrder>(NONE);
    const marking = useCallback(
        ({ rect: marked, transform: [x, y, zoom] }: MarqueeState) => {
            if (!drawn) return NONE;
            const rect = {
                x: (marked.x - x) / zoom,
                y: (marked.y - y) / zoom,
                width: marked.width / zoom,
                height: marked.height / zoom,
            };
            // An icon-only element is inside a marquee when its fitted box is.
            const boxes = drawn.elements
                .filter(
                    (element) => stepState?.elements[element.id] !== "hidden",
                )
                .map((element) => ({ ...fittedBox(element), id: element.id }));
            return marqueeSelection(kept.current, boxes, rect, {
                x: marked.startX,
                y: marked.startY,
            });
        },
        [drawn, stepState],
    );
    const marked = useMemo(
        () =>
            editable && marquee ? marking({ rect: marquee, transform }) : null,
        [editable, marquee, transform, marking],
    );

    // Read from the store: the drop can come before React draws the last move.
    const flowStore = useStoreApi();
    const lastMarquee = useRef<MarqueeState | null>(null);
    useEffect(
        () =>
            flowStore.subscribe(
                ({ userSelectionActive, userSelectionRect, transform }) => {
                    if (userSelectionActive && userSelectionRect)
                        lastMarquee.current = {
                            rect: userSelectionRect,
                            transform,
                        };
                },
            ),
        [flowStore],
    );

    const reported = useRef("");
    const id = edge?.id;
    const routing = edge?.routing;
    useEffect(() => {
        const key = `${selected.join("\n")}\t${id}\t${routing}`;
        if (key === reported.current) return;
        reported.current = key;
        onSelectionChanged?.({
            elements: [...selected],
            edge: id !== undefined && routing ? { id, routing } : null,
        });
    }, [selected, id, routing, onSelectionChanged]);

    return {
        selected,
        shown: marked ?? selected,
        select,
        edge,
        selectEdge: (key) =>
            setSelection({ key: viewKey, ids: NONE, edge: key }),
        startMarquee: (event) => {
            kept.current = modified(event) ? selected : NONE;
        },
        endMarquee: () => {
            const last = lastMarquee.current;
            lastMarquee.current = null;
            select(last ? marking(last) : kept.current);
        },
    };
}

function Canvas({
    model: mounted,
    store,
    commands,
    font,
    onPainted,
    onRedrawn,
    onEscape,
    onActivate,
    onLayoutChanged,
    onSelectionChanged,
}: IslandProps) {
    const state = useSyncExternalStore(store.subscribe, store.get);
    const model = (__RENDERIZR_EDIT_MODE__ && state.model) || mounted;
    const family = diagramFontFamily(
        font,
        mermaidFontFamily(model.findViewByKey(state.key)?.mermaid),
    );
    // A new measure re-derives the boundaries with the loaded faces (spec 9.5).
    const [fontsLoaded, setFontsLoaded] = useState(false);
    useEffect(
        () => whenFontLoads(document.fonts, font, () => setFontsLoaded(true)),
        [font],
    );
    // biome-ignore lint/correctness/useExhaustiveDependencies: a new measure once the faces load is what re-derives the boundaries
    const measure = useMemo(
        () => canvasMeasure(document, family),
        [family, fontsLoaded],
    );
    const { key: viewKey, scheme, labels: stored, step, perspective } = state;
    const { labels, toggleEntity, toggled, generation } = useEntityOverrides(
        viewKey,
        stored,
    );
    // Builds compile every editing branch out (ADR 15).
    const edited = __RENDERIZR_EDIT_MODE__
        ? state.layouts.get(viewKey)
        : undefined;
    const editable =
        __RENDERIZR_EDIT_MODE__ &&
        // biome-ignore lint/correctness/useHookAtTopLevel: the flag is a build-time constant, so every render calls the same hooks (ADR 15)
        useMemo(() => {
            if (!state.editing) return false;
            const view = model.findViewByKey(viewKey);
            return view !== undefined && isEditable(view);
        }, [model, viewKey, state.editing]);
    // A new step is not a new graph: nothing is laid out again (spec 11).
    const drawn = useMemo(
        () =>
            buildGraph(
                model,
                viewKey,
                scheme,
                labels,
                measure,
                edited,
                perspective,
            ),
        [model, viewKey, scheme, labels, measure, edited, perspective],
    );
    // A gesture lays out each frame inside the island; only its drop
    // reaches the page (spec 10.1, ADR 18).
    const [drag, setDrag] = __RENDERIZR_EDIT_MODE__
        ? // biome-ignore lint/correctness/useHookAtTopLevel: the flag is a build-time constant, so every render calls the same hooks (ADR 15)
          useState<Frame | null>(null)
        : [null, () => {}];
    const dragging = __RENDERIZR_EDIT_MODE__
        ? // biome-ignore lint/correctness/useHookAtTopLevel: the flag is a build-time constant, so every render calls the same hooks (ADR 15)
          useRef(drag)
        : { current: null as Frame | null };
    if (__RENDERIZR_EDIT_MODE__) dragging.current = drag;
    const framed = __RENDERIZR_EDIT_MODE__
        ? // biome-ignore lint/correctness/useHookAtTopLevel: the flag is a build-time constant, so every render calls the same hooks (ADR 15)
          useMemo(
              () =>
                  drag && drag.key === viewKey
                      ? buildGraph(
                            model,
                            viewKey,
                            scheme,
                            labels,
                            measure,
                            drag.layout,
                            perspective,
                        )
                      : undefined,
              [model, viewKey, scheme, labels, measure, drag, perspective],
          )
        : undefined;
    const graph = framed ?? drawn;
    const image = useImage(viewKey, graph?.image);
    const reducedMotion = useReducedMotion();
    const transition = opacityTransition(reducedMotion);
    const stepState = useMemo(
        () => (graph ? stepStateOf(graph, step) : undefined),
        [graph, step],
    );
    const drawing = useMemo(() => drawingOf(graph, image), [graph, image]);
    const { bounds } = drawing;
    const selection = __RENDERIZR_EDIT_MODE__
        ? // biome-ignore lint/correctness/useHookAtTopLevel: the flag is a build-time constant, so every render calls the same hooks (ADR 15)
          useEditSelection(
              viewKey,
              editable,
              drawn,
              stepState,
              onSelectionChanged,
          )
        : READING_SELECTION;
    const {
        selected,
        shown: shownSelection,
        select,
        startMarquee,
        endMarquee,
    } = selection;

    const nodes = useMemo(() => {
        const shown = withPresence(drawing.nodes, stepState, transition);
        if (!__RENDERIZR_EDIT_MODE__ || !editable) return shown;
        // New objects, since React Flow keeps selection flags on ones it has
        // seen; a marquee can start inside a boundary (spec 8, 10.1, 18).
        const chosen = new Set(shownSelection);
        const reference = shownSelection[0];
        const canvas = graph && !graph.image ? [canvasNode(graph.canvas)] : [];
        const editableNodes = shown.map((node) =>
            node.type === "box"
                ? {
                      ...node,
                      draggable: true,
                      selected: chosen.has(node.id),
                      domAttributes: {
                          ...node.domAttributes,
                          "data-reference":
                              node.id === reference ? "" : undefined,
                      },
                  }
                : node.type === "boundary"
                  ? {
                        ...node,
                        style: {
                            ...node.style,
                            pointerEvents: "none" as const,
                        },
                    }
                  : node,
        );
        return [...canvas, ...editableNodes];
    }, [drawing, stepState, transition, editable, shownSelection, graph]);

    // Scoped to its view, so coming back to a view highlights nothing.
    const [hover, setHover] = useState<{ view: string; id: string } | null>(
        null,
    );
    const hovered = hover?.view === viewKey ? hover.id : undefined;
    // Hit-tested, not node handlers: those turn on pointer events for every
    // node, which stops panning across elements and marquees in boundaries.
    const hoverable = useMemo(
        () =>
            nodes.flatMap((node): HoverableBox[] =>
                node.type === "box" && !node.domAttributes?.inert
                    ? [
                          {
                              id: node.id,
                              x: node.position.x,
                              y: node.position.y,
                              width: node.width ?? 0,
                              height: node.height ?? 0,
                          },
                      ]
                    : [],
            ),
        [nodes],
    );
    const edges = useMemo(
        () => (graph ? toEdges(graph, stepState, transition, hovered) : []),
        [graph, stepState, transition, hovered],
    );

    // Once per visit, however often a scheme or label change rebuilds the graph.
    const warned = useRef(new Set<string>());
    useEffect(() => {
        for (const warning of graph?.warnings ?? []) {
            if (warned.current.has(warning)) continue;
            warned.current.add(warning);
            // Spec 10.6.
            warnAuthor(warning);
        }
    }, [graph]);

    const flow = useReactFlow();
    const wrapper = useRef<HTMLDivElement>(null);
    /** Focus goes back to it once the flipped entity is drawn. */
    const refocus = useRef<string | null>(null);
    /** Refits without animation, keeping focus on the toggle (spec: ERD entities). */
    const flipEntity = useCallback(
        (id: string) => {
            const active = document.activeElement as HTMLElement | null;
            refocus.current = active?.dataset?.focusItem ?? null;
            moved.current = false;
            toggleEntity(id);
        },
        [toggleEntity],
    );
    // biome-ignore lint/correctness/useExhaustiveDependencies: a flip draws a new graph, which is when the toggle is back
    useEffect(() => {
        const item = refocus.current;
        if (!item) return;
        refocus.current = null;
        const button = wrapper.current?.querySelector<HTMLElement>(
            `[data-focus-item="${CSS.escape(item)}"]`,
        );
        if (button && document.activeElement !== button)
            button.focus({ preventScroll: true });
    }, [graph, toggled]);
    const [size, setSize] = useState({ width: 0, height: 0 });
    /** `data-ready` is true only for this view. */
    const [readyKey, setReadyKey] = useState<string | null>(null);
    /** Once set by a zoom or pan, resizes stop refitting until `fit()`. */
    const moved = useRef(false);
    // The toolbar's entity button refits even after the reader moved (spec: ERD entities).
    const fittedGeneration = useRef(generation);
    if (fittedGeneration.current !== generation) {
        fittedGeneration.current = generation;
        moved.current = false;
    }
    // Notes change a sequence diagram's layout (spec: Toolbar and label toggles).
    const notes = useRef(labels.descriptions);
    if (notes.current !== labels.descriptions) {
        notes.current = labels.descriptions;
        if (drawn?.sequence) moved.current = false;
    }
    const painted = useRef<string | null>(null);
    // Spec 10.1, 13, 17.2.
    if (__RENDERIZR_EDIT_MODE__)
        // biome-ignore lint/correctness/useHookAtTopLevel: the flag is a build-time constant, so every render calls the same hooks (ADR 15)
        useKeepViewport(viewKey, edited, model, moved, painted);
    const editKey = __RENDERIZR_EDIT_MODE__
        ? // biome-ignore lint/correctness/useHookAtTopLevel: the flag is a build-time constant, so every render calls the same hooks (ADR 15)
          useEditKeys({
              wrapper,
              commands,
              view:
                  editable && drawn && !drawn.error && !drawn.image
                      ? drawn
                      : null,
              viewKey,
              edited,
              selected,
              select,
              stepState,
              onLayoutChanged,
          })
        : undefined;

    // Nodes are controlled, so nothing moves until the drag state draws it, and a drop
    // the page doesn't hand back reverts (spec 9.2, 11). The island owns the selection.
    const onNodesChange = (changes: NodeChange<DiagramNode>[]) => {
        if (!__RENDERIZR_EDIT_MODE__ || !drawn) return;
        const current =
            dragging.current?.key === viewKey ? dragging.current : null;
        const raw = new Map(current?.raw ?? []);
        let moving = false;
        let dropped = false;
        for (const change of changes) {
            if (change.type !== "position") continue;
            if (change.dragging && change.position) {
                raw.set(change.id, change.position);
                moving = true;
            } else if (change.dragging === false) {
                dropped = true;
            }
        }
        if (dropped) {
            dragging.current = null;
            setDrag(null);
            const change = current?.positions
                ? moveChange(viewKey, drawn, edited, current.positions)
                : null;
            if (change) onLayoutChanged?.(change);
            return;
        }
        if (!moving) return;
        // Spec 10.1.
        moved.current = true;
        const box = movingBox(
            drawn.elements.flatMap((element) => {
                const at = raw.get(element.id);
                return at ? [{ ...element, ...at }] : [];
            }),
        );
        if (!box) return;
        const { offset, guides } = snapBox(
            box,
            drawn.elements
                .filter((element) => !raw.has(element.id))
                .map(snapBounds),
            guideReach(flow.getZoom()),
        );
        const positions = new Map(
            [...raw].map(([id, { x, y }]) => [
                id,
                { x: x + offset.x, y: y + offset.y },
            ]),
        );
        const next = {
            key: viewKey,
            raw,
            positions,
            guides,
            layout: mergeLayouts(edited, dragLayout(drawn, positions)),
        };
        dragging.current = next;
        setDrag(next);
    };

    useEffect(() => {
        const element = wrapper.current;
        if (!element) return;
        const measure = () =>
            setSize({
                width: element.clientWidth,
                height: element.clientHeight,
            });
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (graph && painted.current === graph.key) onRedrawn(graph);
    }, [graph, onRedrawn]);

    const fitted = useMemo(
        () =>
            graph &&
            bounds &&
            size.width > 0 &&
            size.height > 0 &&
            bounds.width > 0
                ? getViewportForBounds(
                      bounds,
                      size.width,
                      size.height,
                      0,
                      fitMaxZoom(graph),
                      FIT_PADDING,
                  )
                : null,
        [graph, bounds, size],
    );
    const zoom = useStore((flowState) => flowState.transform[2]);
    const limits = zoomLimits(fitted?.zoom ?? null, zoom, moved.current);
    const { ceiling } = limits;
    // Spec 14.
    const floor =
        __RENDERIZR_EDIT_MODE__ && editable && graph && size.width > 0
            ? Math.min(
                  limits.floor,
                  EDIT_ZOOM_OUT *
                      Math.min(
                          size.width / graph.canvas.width,
                          size.height / graph.canvas.height,
                      ),
              )
            : limits.floor;

    // Spec 11.
    const zoomOnAnimation = graph?.animation?.zoom === true;
    const focus =
        zoomOnAnimation && step !== null ? stepState?.focus : undefined;
    const stepFitted = useMemo(
        () =>
            graph && focus && size.width > 0 && size.height > 0
                ? getViewportForBounds(
                      focus,
                      size.width,
                      size.height,
                      0,
                      Math.min(fitMaxZoom(graph), ceiling),
                      FIT_PADDING,
                  )
                : null,
        [graph, focus, size, ceiling],
    );
    // A ref, so a step change alone never runs the refit below; the step effect eases it.
    const refitTo = useRef(fitted);
    refitTo.current = stepFitted ?? fitted;

    const fit = useCallback(() => {
        moved.current = false;
        if (fitted) flow.setViewport(fitted);
    }, [flow, fitted]);

    // Spec 11. The step clears only with a new view's key (`showView`), so
    // the outgoing view never refits.
    const shownStep = useRef(step);
    useEffect(() => {
        if (shownStep.current === step) return;
        shownStep.current = step;
        if (!zoomOnAnimation) return;
        const viewport = step === null ? fitted : stepFitted;
        if (!viewport) return;
        moved.current = false;
        flow.setViewport(viewport, {
            duration: reducedMotion ? 0 : TRANSITION_MS,
        });
    }, [step, zoomOnAnimation, fitted, stepFitted, flow, reducedMotion]);

    // Spec 9.2, 14, 15; compiled out of builds (ADR 15).
    useEffect(() => {
        if (!__RENDERIZR_EDIT_MODE__) return;
        const view =
            editable && drawn && !drawn.error && !drawn.image ? drawn : null;
        const run = (change: LayoutChange | null) => {
            if (change) onLayoutChanged?.(change);
        };
        commands.resizeCanvas = (command, recenter) => {
            if (!view) return;
            run(canvasChange(viewKey, view, edited, command, recenter));
            // "Fit the canvas to the diagram" also brings the canvas on screen.
            const { clientWidth = 0, clientHeight = 0 } = wrapper.current ?? {};
            if (command !== "auto" || !clientWidth || !clientHeight) return;
            const canvas = resizedCanvas("auto", view.canvas, view.bounds);
            moved.current = true;
            flow.setViewport(
                getViewportForBounds(
                    { x: 0, y: 0, ...canvas },
                    clientWidth,
                    clientHeight,
                    0,
                    fitMaxZoom(view),
                    FIT_PADDING,
                ),
            );
        };
        commands.bringBack = () => {
            if (view) run(bringBackChange(viewKey, view, edited));
        };
        commands.setRouting = (mode) => {
            const edge = selection.edge;
            if (view && edge)
                run(
                    routeChange(viewKey, view, edited, edge.key, {
                        routing: mode,
                    }),
                );
        };
        commands.calculateLayout = (options) => {
            if (!view) return;
            const calculated = calculatedGraph(
                model,
                viewKey,
                scheme,
                labels,
                measure,
                edited,
                options,
            );
            if (calculated)
                run(calculatedChange(viewKey, view, calculated, options));
        };
    }, [
        commands,
        editable,
        drawn,
        edited,
        model,
        viewKey,
        scheme,
        labels,
        measure,
        onLayoutChanged,
        selection.edge,
        flow,
    ]);

    useEffect(() => {
        commands.fit = fit;
        commands.zoomIn = () => {
            moved.current = true;
            flow.zoomTo(stepZoom(flow.getZoom(), "in", floor, ceiling));
        };
        commands.zoomOut = () => {
            moved.current = true;
            flow.zoomTo(stepZoom(flow.getZoom(), "out", floor, ceiling));
        };
    }, [commands, fit, flow, floor, ceiling]);

    const key = graph?.key;
    useEffect(() => {
        if (key === undefined) return;
        moved.current = false;
    }, [key]);

    // Once per showing, not again on a scheme, labels or font redraw.
    const placements = graph?.placements;
    const logged = useRef<string | null>(null);
    useEffect(() => {
        if (key === undefined || logged.current === key) return;
        logged.current = key;
        // Spec 7.2.
        for (const { id, name, x, y } of placements ?? [])
            warnAuthor(
                `Placed unplaced element ${id} ("${name}") at (${x}, ${y}) in view ${key}.`,
            );
    }, [key, placements]);

    // A view with nothing drawable has nothing to fit, but is still painted.
    const empty = bounds !== undefined && !(bounds.width > 0);
    useEffect(() => {
        if (key === undefined || (!fitted && !empty)) return;
        const viewport = refitTo.current;
        if (viewport && !moved.current) flow.setViewport(viewport);
        // The timer stands in for frames a hidden tab or virtual time never
        // produces. Ready waits a frame more: the page's chrome resizes the canvas.
        const done = () => {
            cancelAnimationFrame(frame);
            clearTimeout(timer);
            if (painted.current === key) {
                const { clientWidth: width = 0, clientHeight: height = 0 } =
                    wrapper.current ?? {};
                if (width === size.width && height === size.height)
                    setReadyKey(key);
                else setSize({ width, height });
                return;
            }
            painted.current = key;
            if (graph) onPainted(key, graph);
            frame = requestAnimationFrame(done);
            timer = setTimeout(done, 100);
        };
        let frame = requestAnimationFrame(done);
        let timer = setTimeout(done, 100);
        return () => {
            cancelAnimationFrame(frame);
            clearTimeout(timer);
        };
    }, [fitted, empty, key, flow, onPainted, graph, size]);

    const focusable = useMemo(
        () =>
            new Map(
                (graph?.focusOrder ?? []).map((item) => [focusKey(item), item]),
            ),
        [graph],
    );
    /** Pointer focus never pans into view, which would move the canvas under it (spec 6.2). */
    const pointing = useRef(false);
    /** A release here with no movement takes the element out (spec 10.2). */
    const toggling = __RENDERIZR_EDIT_MODE__
        ? // biome-ignore lint/correctness/useHookAtTopLevel: the flag is a build-time constant, so every render calls the same hooks (ADR 15)
          useRef<{ id: string; x: number; y: number } | null>(null)
        : null;

    const itemElement = (item: FocusRef | undefined) =>
        item
            ? wrapper.current?.querySelector<HTMLElement>(
                  `[data-focus-item="${CSS.escape(focusKey(item))}"]`,
              )
            : null;

    // The items stay out of the page's Tab order: the canvas is one stop (spec 6.2).
    const onTab = (event: KeyboardEvent<HTMLDivElement>) => {
        // Spec 11.
        const order = (graph?.focusOrder ?? []).filter((item) => {
            const element = itemElement(item);
            return element && !element.closest("[inert]");
        });
        const current = (document.activeElement as HTMLElement | null)?.dataset
            ?.focusItem;
        const index = order.findIndex((item) => focusKey(item) === current);
        const onCanvas = document.activeElement === wrapper.current;
        let next: HTMLElement | null | undefined;
        if (event.shiftKey) {
            if (index === 0) next = wrapper.current;
            else if (index > 0) next = itemElement(order[index - 1]);
        } else if (onCanvas) {
            next = itemElement(order[0]);
        } else if (index >= 0 && index < order.length - 1) {
            next = itemElement(order[index + 1]);
        }
        if (!next) return;
        event.preventDefault();
        next.focus({ preventScroll: true });
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        pointing.current = false;
        if (__RENDERIZR_EDIT_MODE__ && editable && editKey?.(event)) return;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === "Tab") return onTab(event);
        if (event.key === "Escape") {
            // The selection empties first (spec 11, 18).
            if (
                __RENDERIZR_EDIT_MODE__ &&
                (selected.length > 0 || selection.edge)
            )
                select(NONE);
            else onEscape();
            return;
        }

        const item = (event.target as HTMLElement).dataset?.focusItem;
        const focused = item ? focusable.get(item) : undefined;
        const activation = focused?.activation;
        // In editing only Enter activates: Space pans (spec 10.3, 17.2).
        const activates =
            event.key === "Enter" || (!editable && event.key === " ");
        // Edit mode keeps Space for panning (spec: ERD entities).
        const editing = __RENDERIZR_EDIT_MODE__;
        if (
            focused?.type === "toggle" &&
            (event.key === "Enter" || event.key === " ")
        ) {
            // Else the button would click itself too.
            event.preventDefault();
            if (event.key === "Enter" || !editing) flipEntity(focused.id);
            return;
        }
        if (activation && activates) {
            event.preventDefault();
            const box = (event.target as HTMLElement).getBoundingClientRect();
            onActivate(activation.type, activation.id, {
                x: box.left + box.width / 2,
                y: box.bottom,
            });
            return;
        }

        const pan = PAN_KEYS[event.key];
        if (pan) {
            event.preventDefault();
            moved.current = true;
            const viewport = flow.getViewport();
            flow.setViewport({
                ...viewport,
                x: viewport.x + pan.x * PAN_STEP,
                y: viewport.y + pan.y * PAN_STEP,
            });
            return;
        }
        const command = ZOOM_KEYS[event.key];
        if (command) {
            event.preventDefault();
            commands[command]();
        }
    };

    // Selects before React Flow starts a drag, so the drag moves the new
    // selection (spec 10.2). A modifier-press on a selected one waits for release.
    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
        pointing.current = true;
        if (!__RENDERIZR_EDIT_MODE__ || !editable || event.button !== 0) return;
        const id = elementNodeId(event.target);
        if (toggling) toggling.current = null;
        if (id === undefined) return pressEdge(event);
        const pressed = pressSelection(selected, id, modified(event));
        select(pressed.selection);
        if (toggling && pressed.toggleOnClick)
            toggling.current = { id, x: event.clientX, y: event.clientY };
    };

    // Past React Flow's 1 px drag threshold, the selection stays (spec 10.2).
    const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
        const pressed = toggling?.current;
        if (!toggling || !pressed) return;
        toggling.current = null;
        if (
            Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 1
        )
            return;
        select(clickSelection(selected, pressed.id, true));
    };

    /* ---------------- editing edges (spec 12) */

    // A dynamic view may list a relationship more than once, so the label box
    // under the pointer picks among them.
    const edgeAt = (event: MouseEvent<Element>) => {
        if (!drawn || !(event.target instanceof Element)) return undefined;
        const stroke = event.target
            .closest("[data-hit-stroke]")
            ?.closest<HTMLElement>(".react-flow__edge")?.dataset.id;
        if (stroke !== undefined) {
            const edge = drawn.edges.find((each) => each.key === stroke);
            return edge && { edge, label: false };
        }
        const label = event.target.closest<HTMLElement>(
            "[data-relationship-label]",
        )?.dataset.relationshipLabel;
        const at = flow.screenToFlowPosition({
            x: event.clientX,
            y: event.clientY,
        });
        const listed = drawn.edges.filter((each) => each.id === label);
        const edge =
            listed.find(
                ({ labelBox: box }) =>
                    box &&
                    at.x >= box.x &&
                    at.x <= box.x + box.width &&
                    at.y >= box.y &&
                    at.y <= box.y + box.height,
            ) ?? listed[0];
        return edge && { edge, label: true };
    };

    // Only the release hands the change to the page (spec 12.3, 12.4, 12.7, ADR 18).
    const gesture = (
        event: PointerEvent<Element>,
        frame: (at: Point) => Pick<Frame, "change" | "guides" | "side">,
    ) => {
        event.stopPropagation();
        event.preventDefault();
        const move = (moving: globalThis.PointerEvent) => {
            // Spec 10.1.
            moved.current = true;
            const next = frame(
                flow.screenToFlowPosition({
                    x: moving.clientX,
                    y: moving.clientY,
                }),
            );
            const shown: Frame = {
                key: viewKey,
                layout: next.change
                    ? mergeLayouts(edited, next.change.after)
                    : (edited ?? {}),
                ...next,
            };
            dragging.current = shown;
            setDrag(shown);
        };
        const up = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
            const change = dragging.current?.change;
            dragging.current = null;
            setDrag(null);
            if (change) onLayoutChanged?.(change);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
    };

    const changeRoute = (key: string, route: EditedRoute) =>
        drawn ? routeChange(viewKey, drawn, edited, key, route) : null;

    // `index` is -1 for a new vertex; snaps like an element (spec 11).
    const snapVertex = (key: string, index: number, at: Point) => {
        const { offset, guides } = snapBox(
            { ...at, width: 0, height: 0 },
            drawn ? vertexTargets(drawn, key, index) : [],
            guideReach(flow.getZoom()),
        );
        const point = {
            x: Math.round(at.x + offset.x),
            y: Math.round(at.y + offset.y),
        };
        return { point, guides };
    };

    // A press on a label also slides it along the route (spec 12.1, 12.7).
    const pressEdge = (event: PointerEvent<HTMLDivElement>) => {
        const found = edgeAt(event);
        if (!found) return;
        const { edge, label } = found;
        selection.selectEdge?.(edge.key);
        if (!label) return;
        gesture(event, (at) => ({
            guides: [],
            change: changeRoute(edge.key, {
                position: labelPositionAt(edge.route, at),
            }),
        }));
    };

    // Spec 12.3.
    const dragVertex = (
        event: PointerEvent<Element>,
        edge: EdgeLine,
        index: number,
    ) =>
        gesture(event, (at) => {
            const { point, guides } = snapVertex(edge.key, index, at);
            const vertices = edge.vertices.map((vertex, i) =>
                i === index ? point : vertex,
            );
            return { guides, change: changeRoute(edge.key, { vertices }) };
        });

    // Spec 12.3.
    const removeVertex = (edge: EdgeLine, index: number) => {
        const vertices = edge.vertices.filter((__, i) => i !== index);
        const change = changeRoute(edge.key, { vertices });
        if (change) onLayoutChanged?.(change);
    };

    // The drop saves the vertex that holds the nearest side (spec 12.4).
    const dragEnd = (
        event: PointerEvent<Element>,
        edge: EdgeLine,
        end: "source" | "target",
    ) => {
        const id = end === "source" ? edge.sourceId : edge.targetId;
        const box = drawn?.elements.find((element) => element.id === id);
        if (!box) return;
        gesture(event, (at) => {
            const side = nearestSide(box, at);
            const length = isHorizontal(side) ? box.width : box.height;
            const vertices = sideChange(
                edge,
                box,
                end,
                at,
                guideReach(flow.getZoom()),
            );
            return {
                guides: [],
                side: {
                    from: sidePoint(box, side, 0),
                    to: sidePoint(box, side, length),
                },
                change: changeRoute(edge.key, { vertices }),
            };
        });
    };

    // In editing a double-click activates, as a click does when reading (spec 10.3).
    const onDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
        if (!__RENDERIZR_EDIT_MODE__ || !editable || !graph) return;
        const anchor = { x: event.clientX, y: event.clientY };
        const id = elementNodeId(event.target);
        const element = graph.elements.find((each) => each.id === id);
        if (element) {
            if (element.targets.length > 0)
                onActivate("element", element.id, anchor);
            return;
        }
        // Spec 12.3.
        const found = edgeAt(event);
        if (found && !found.label) {
            const { edge } = found;
            const { point } = snapVertex(
                edge.key,
                -1,
                flow.screenToFlowPosition(anchor),
            );
            const change = changeRoute(edge.key, {
                vertices: withVertex(edge, point),
            });
            if (change) onLayoutChanged?.(change);
            return;
        }
        const label =
            event.target instanceof Element
                ? event.target.closest<HTMLElement>("[data-relationship-label]")
                      ?.dataset.relationshipLabel
                : undefined;
        const edge = graph.edges.find((each) => each.id === label);
        if (edge && edge.targets.length > 0)
            onActivate("relationship", edge.id, anchor);
    };

    const onFocus = (event: FocusEvent<HTMLDivElement>) => {
        if (pointing.current) return;
        const item = (event.target as HTMLElement).dataset?.focusItem;
        const box = item ? focusable.get(item)?.box : undefined;
        if (!box) return;
        const panned = panIntoView(flow.getViewport(), box, size);
        if (!panned) return;
        moved.current = true;
        flow.setViewport(panned);
    };

    // A held button pans, marquees or drags: the hover waits for release.
    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (event.buttons !== 0) return;
        const id = elementAt(
            hoverable,
            flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }),
        );
        if (id === hovered) return;
        setHover(id === undefined ? null : { view: viewKey, id });
    };

    return (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset groups form controls; the canvas is one focusable region that pans and zooms (spec 6.2)
        <div
            ref={wrapper}
            data-view-key={key ?? ""}
            data-ready={readyFor(key, readyKey) ? "true" : "false"}
            role="group"
            aria-label={graph?.title}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: the canvas is one Tab stop that pans, zooms and walks its items by key (spec 6.2)
            tabIndex={0}
            className={styles.canvas}
            onKeyDown={onKeyDown}
            onPointerDownCapture={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerLeave={() => setHover(null)}
            onPointerUpCapture={
                __RENDERIZR_EDIT_MODE__ && editable ? onPointerUp : undefined
            }
            onDoubleClick={editable ? onDoubleClick : undefined}
            onFocus={onFocus}
            style={
                {
                    width: "100%",
                    height: "100%",
                    background: graph?.background,
                    fontFamily: family,
                    "--diagram-font": family,
                    "--focus-ring": graph?.color,
                    // `--zoom` keeps the selection outline's screen width;
                    // off the canvas shades toward the text color (spec 14).
                    ...(__RENDERIZR_EDIT_MODE__ &&
                        editable && {
                            "--zoom": zoom,
                            "--canvas-background": graph?.background,
                            background: `color-mix(in srgb, ${graph?.color} 15%, ${graph?.background})`,
                        }),
                } as CSSProperties
            }
        >
            <Activate.Provider value={onActivate}>
                <EntityToggle.Provider value={flipEntity}>
                    <Editing.Provider value={editable}>
                        <CanvasBackground.Provider
                            value={graph?.background ?? "#ffffff"}
                        >
                            {graph?.error ? (
                                <ViewError graph={graph} />
                            ) : (
                                <ReactFlow
                                    nodes={nodes}
                                    edges={edges}
                                    nodeTypes={nodeTypes}
                                    edgeTypes={edgeTypes}
                                    nodeOrigin={nodeOrigin}
                                    connectionMode={ConnectionMode.Loose}
                                    nodesDraggable={editable}
                                    onNodesChange={
                                        editable ? onNodesChange : undefined
                                    }
                                    nodesConnectable={false}
                                    nodesFocusable={false}
                                    edgesFocusable={false}
                                    // Spec 10.1. React Flow's selection key would
                                    // turn a Shift-click into a marquee.
                                    elementsSelectable={editable}
                                    selectionOnDrag={editable}
                                    selectionKeyCode={
                                        editable ? null : undefined
                                    }
                                    onSelectionStart={
                                        editable ? startMarquee : undefined
                                    }
                                    onSelectionEnd={
                                        editable ? endMarquee : undefined
                                    }
                                    onPaneClick={
                                        editable
                                            ? () => select(NONE)
                                            : undefined
                                    }
                                    // The canvas owns the keys (spec 6.2).
                                    disableKeyboardA11y
                                    panOnDrag={
                                        editable ? EDIT_PAN_BUTTONS : true
                                    }
                                    panOnScroll
                                    zoomOnScroll={false}
                                    zoomOnPinch
                                    zoomOnDoubleClick={false}
                                    zoomActivationKeyCode={zoomKeys}
                                    minZoom={floor}
                                    maxZoom={ceiling}
                                    colorMode={state.scheme}
                                    proOptions={proOptions}
                                    onMoveStart={(event) => {
                                        // Only the reader's moves carry an event.
                                        if (event) moved.current = true;
                                    }}
                                >
                                    {editable &&
                                        drag &&
                                        drag.key === viewKey && (
                                            <Guides guides={drag.guides} />
                                        )}
                                    {editable && graph && (
                                        <EdgeMarks
                                            graph={graph}
                                            stepState={stepState}
                                            selected={selection.edge?.key}
                                            side={drag?.side}
                                            zoom={zoom}
                                            onVertex={dragVertex}
                                            onRemove={removeVertex}
                                            onEnd={dragEnd}
                                        />
                                    )}
                                </ReactFlow>
                            )}
                        </CanvasBackground.Provider>
                    </Editing.Provider>
                </EntityToggle.Provider>
            </Activate.Provider>
        </div>
    );
}

const NO_OVERRIDES: Readonly<Record<string, boolean>> = {};

/**
 * For this visit only; a new `entitiesCollapsed` starts a generation, so an old override
 * never comes back (spec: ERD entities).
 */
function useEntityOverrides(viewKey: string, stored: Labels) {
    const preference = useRef({
        collapsed: stored.entitiesCollapsed,
        generation: 0,
    });
    if (preference.current.collapsed !== stored.entitiesCollapsed)
        preference.current = {
            collapsed: stored.entitiesCollapsed,
            generation: preference.current.generation + 1,
        };
    const { generation } = preference.current;
    const [overrides, setOverrides] = useState({
        key: viewKey,
        generation,
        ids: NO_OVERRIDES,
        toggled: 0,
    });
    const current =
        overrides.key === viewKey && overrides.generation === generation;
    const ids = current ? overrides.ids : NO_OVERRIDES;
    const labels = useMemo(
        () =>
            ids === NO_OVERRIDES ? stored : { ...stored, entityOverrides: ids },
        [stored, ids],
    );
    const toggleEntity = useCallback(
        (id: string) =>
            setOverrides((before) => {
                const kept =
                    before.key === viewKey && before.generation === generation
                        ? before.ids
                        : NO_OVERRIDES;
                const collapsed = kept[id] ?? stored.entitiesCollapsed ?? true;
                return {
                    key: viewKey,
                    generation,
                    ids: { ...kept, [id]: !collapsed },
                    toggled: before.toggled + 1,
                };
            }),
        [viewKey, generation, stored.entitiesCollapsed],
    );
    return { labels, toggleEntity, toggled: overrides.toggled, generation };
}

export function Island(props: IslandProps) {
    return (
        <ReactFlowProvider>
            <Canvas {...props} />
        </ReactFlowProvider>
    );
}
