/**
 * The shapes of a Structurizr workspace as the model layer sees them, once
 * `WorkspaceModel` has registered every element with its type and parent.
 */

import type { EndMarker } from "./end-markers";

export type ColorScheme = "Light" | "Dark";

export type ElementType =
    | "Custom"
    | "Person"
    | "SoftwareSystem"
    | "Container"
    | "Component"
    | "DeploymentNode"
    | "InfrastructureNode"
    | "SoftwareSystemInstance"
    | "ContainerInstance"
    | "Boundary"
    | "Group";

export type ElementLocation = "Internal" | "External" | "Unspecified";

export type ViewType =
    | "Custom"
    | "SystemLandscape"
    | "SystemContext"
    | "Container"
    | "Component"
    | "Dynamic"
    | "Deployment"
    | "Filtered"
    | "Image"
    | "Mermaid";

export type Perspective = {
    name: string;
    description?: string;
    value?: string;
    /** Dynamic perspectives are polled; the model ignores them. */
    url?: string;
};

export type ModelRelationship = {
    id: string;
    sourceId: string;
    destinationId: string;
    description?: string;
    technology?: string;
    tags?: string;
    url?: string;
    linkedRelationshipId?: string;
    properties: Record<string, string>;
    perspectives: Perspective[];
    [key: string]: unknown;
};

export type ModelElement = {
    id: string;
    type: ElementType;
    name: string;
    parentId?: string;
    description?: string;
    technology?: string;
    tags?: string;
    url?: string;
    metadata?: string;
    canonicalName?: string;
    environment?: string;
    /** A path when the model nests groups. */
    group?: string;
    /** Internal is inside the enterprise. */
    location?: ElementLocation;
    /** As written: `"4"`, `"0..N"`. */
    instances?: string | number;
    softwareSystemId?: string;
    containerId?: string;
    relationships?: ModelRelationship[];
    properties: Record<string, string>;
    perspectives: Perspective[];
    [key: string]: unknown;
};

export type AutomaticLayoutSettings = {
    implementation: "Dagre" | "Graphviz";
    rankDirection: "TopBottom" | "BottomTop" | "LeftRight" | "RightLeft";
    rankSeparation: number;
    nodeSeparation: number;
    edgeSeparation: number;
    vertices: boolean;
    applied?: boolean;
};

export type ElementView = { id: string; x?: number; y?: number };

export type Vertex = { x: number; y: number };

export type RelationshipView = {
    id: string;
    order?: string;
    description?: string;
    vertices?: Vertex[];
    routing?: string;
    /** Overrides the style's `jump` for this edge in this view. */
    jump?: boolean;
    position?: number;
    /** A dynamic view's step drawn from the destination back to the source. */
    response?: boolean;
    [key: string]: unknown;
};

/** One step of a static view's animation (spec 11). */
export type AnimationEntry = {
    order?: number;
    elements?: string[];
    relationships?: string[];
};

export type ModelView = {
    key: string;
    type: ViewType;
    title?: string;
    name?: string;
    description: string;
    order?: number;
    softwareSystemId?: string;
    containerId?: string;
    elementId?: string;
    environment?: string;
    baseViewKey?: string;
    mode?: string;
    tags?: string[];
    /** A URL, or a data URI once the build inlines it. */
    content?: string;
    contentLight?: string;
    contentDark?: string;
    /** Set by `scripts/mermaid/` for Mermaid source (ADR 24). */
    mermaid?: MermaidDiagram;
    /** Set by the build for a Mermaid block in documentation (ADR 31). */
    origin?: { title: string; address: string };
    enterpriseBoundaryVisible?: boolean;
    /** In any order (spec 11). */
    animations?: AnimationEntry[];
    properties?: Record<string, string>;
    /** In model units (spec 14). */
    dimensions?: { width: number; height: number };
    /** Applies only when `dimensions` is absent. */
    paperSize?: string;
    automaticLayout?: Partial<AutomaticLayoutSettings>;
    elements: ElementView[];
    relationships: RelationshipView[];
    [key: string]: unknown;
};

export type StyleDefinition = {
    tag: string;
    colorScheme?: ColorScheme;
    [key: string]: unknown;
};

export type Theme = {
    elements: StyleDefinition[];
    relationships: StyleDefinition[];
};

/* ------------------------------------------------------- Mermaid diagrams */

/** `TD` reads as `TB`. */
export type MermaidDirection = "TB" | "BT" | "LR" | "RL";

/** Every other shape falls back to `Box` (spec: Shapes). */
export type MermaidShape =
    | "Box"
    | "RoundedBox"
    | "Diamond"
    | "Circle"
    | "Cylinder"
    | "Hexagon";

export type MermaidNode = {
    id: string;
    label: string;
    shape: MermaidShape;
    parent?: string;
    /** `classDef` names, not tags. */
    classes: string[];
    /** As written: `fill:#f00`. */
    styles: string[];
    link?: string;
    linkTarget?: string;
    tooltip?: string;
};

export type MermaidEdge = {
    /** Its index among the links, as `linkStyle` counts them. */
    id: string;
    source: string;
    target: string;
    label: string;
    /**
     * `-->` is normal, `-.->` dotted and `==>` thick; an ERD's
     * non-identifying relationship is dashed.
     */
    line: "normal" | "dotted" | "thick" | "dashed";
    start: EndMarker;
    end: EndMarker;
    styles: string[];
};

export type MermaidSubgraph = {
    id: string;
    label: string;
    parent?: string;
    direction?: MermaidDirection;
    classes: string[];
    styles: string[];
};

export type MermaidConfig = {
    theme?: string;
    themeVariables?: Record<string, unknown>;
    layout?: string;
    flowchart?: {
        nodeSpacing?: number;
        rankSpacing?: number;
        curve?: string;
        [key: string]: unknown;
    };
    er?: { nodeSpacing?: number; rankSpacing?: number; [key: string]: unknown };
    [key: string]: unknown;
};

/** Derived with Mermaid's own theme code (spec: Styling). */
export type MermaidPalette = {
    /** A dark palette applies in both color schemes. */
    dark: boolean;
    node: { background: string; stroke: string; color: string };
    edge: { color: string; labelColor: string; labelBackground: string };
    group: { background: string; stroke: string; color: string };
    rows?: { odd?: string; even?: string };
    /** In Mermaid's px. */
    fontSize?: number;
    fontFamily?: string;
};

/** Parsed by the build (spec: Parsing in the build). */
export type MermaidFlowchart = {
    kind: "flowchart";
    direction: MermaidDirection;
    nodes: MermaidNode[];
    edges: MermaidEdge[];
    subgraphs: MermaidSubgraph[];
    classDefs: Record<string, string[]>;
    title?: string;
    config: MermaidConfig;
    /** Absent on a silent source (no `theme`, no `themeVariables`). */
    palette?: MermaidPalette;
    error?: undefined;
};

export type MermaidAttribute = {
    type: string;
    name: string;
    keys: string[];
    comment: string;
};

export type MermaidEntity = {
    id: string;
    label: string;
    attributes: MermaidAttribute[];
    classes: string[];
    styles: string[];
};

export type MermaidRelationship = {
    id: string;
    source: string;
    target: string;
    label: string;
    /** Identifying draws solid, non-identifying dashed. */
    identifying: boolean;
    start: EndMarker;
    end: EndMarker;
};

/** Parsed by the build (spec: ERD entities). */
export type MermaidErd = {
    kind: "er";
    direction: MermaidDirection;
    entities: MermaidEntity[];
    relationships: MermaidRelationship[];
    classDefs: Record<string, string[]>;
    title?: string;
    config: MermaidConfig;
    palette?: MermaidPalette;
    error?: undefined;
};

/** Every other type falls back to `participant`. */
export type MermaidParticipantType =
    | "participant"
    | "actor"
    | "database"
    | "queue";

export type MermaidParticipantShape = "Box" | "Person" | "Cylinder" | "Pipe";

export type MermaidParticipant = {
    /** The name the messages use. */
    id: string;
    /** Its alias, else its name. */
    label: string;
    type: MermaidParticipantType;
};

export type MermaidSequenceBox = {
    title: string;
    /** Absent for none or `transparent`. */
    fill?: string;
    participants: string[];
};

/** `par_over` reads as `par`. */
export type MermaidFragment =
    | "loop"
    | "alt"
    | "opt"
    | "par"
    | "critical"
    | "break"
    | "rect";

export type MermaidMessage = {
    kind: "message";
    id: string;
    from: string;
    to: string;
    label: string;
    line: "solid" | "dotted";
    start: EndMarker;
    end: EndMarker;
    wrap: boolean;
    /** Where a central connection draws its dot. */
    dots?: "start" | "end" | "both";
    creates?: string;
    destroys?: string[];
};

export type MermaidNote = {
    kind: "note";
    placement: "left" | "right" | "over";
    from: string;
    to: string;
    text: string;
    wrap: boolean;
};

export type MermaidSequenceItem =
    | MermaidMessage
    | MermaidNote
    | { kind: "activate" | "deactivate"; who: string }
    | {
          kind: "open";
          fragment: MermaidFragment;
          title: string;
          color?: string;
      }
    | { kind: "section"; title: string }
    | { kind: "close" }
    | {
          kind: "autonumber";
          /** Absent: numbering goes on from where it was. */
          start?: number;
          step?: number;
          visible: boolean;
      };

/**
 * Also the sequence script: the page lays its items out in order, in place
 * of placement and routing (spec: The view model).
 */
export type MermaidSequence = {
    kind: "sequence";
    participants: MermaidParticipant[];
    boxes: MermaidSequenceBox[];
    items: MermaidSequenceItem[];
    /** `showSequenceNumbers`: numbers every message, despite `autonumber`. */
    numbers: boolean;
    /** `mirrorActors`: the participants draw again below their lifelines. */
    mirror: boolean;
    rightAngles: boolean;
    title?: string;
    config: MermaidConfig;
    /** Absent on a silent source (no `theme`, no `themeVariables`). */
    palette?: MermaidSequencePalette;
    error?: undefined;
};

/** The theme variables its colors come from (spec: Sequence diagrams). */
export type MermaidSequenceColor =
    | "actorBkg"
    | "actorBorder"
    | "actorTextColor"
    | "actorLineColor"
    | "signalColor"
    | "signalTextColor"
    | "noteBkgColor"
    | "noteBorderColor"
    | "noteTextColor"
    | "labelBoxBkgColor"
    | "labelBoxBorderColor"
    | "labelTextColor"
    | "loopTextColor"
    | "activationBkgColor"
    | "activationBorderColor"
    | "sequenceNumberColor"
    | "rectBkgColor";

export type MermaidSequencePalette = {
    /** A dark palette's canvas colors apply in both color schemes. */
    dark: boolean;
    colors: Record<MermaidSequenceColor, string>;
    /**
     * Under `redux-color` and `redux-dark-color`: each participant's own
     * colors, in participant order.
     */
    participants?: { background?: string; stroke?: string }[];
    /** In Mermaid's px. */
    fontSize?: number;
    fontFamily?: string;
};

/** `error` is the reason the page shows. */
export type MermaidFailure = { kind: string; error: string };

export type MermaidSource = MermaidFlowchart | MermaidErd;

export type MermaidDiagram = MermaidSource | MermaidSequence | MermaidFailure;
