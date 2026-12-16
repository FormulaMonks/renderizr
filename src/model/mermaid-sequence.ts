/**
 * A Mermaid sequence diagram as a resolved view and its styles (ADR 24,
 * spec: Sequence diagrams).
 */

import {
    type MermaidResolution,
    mermaidEdgeId,
    mermaidNodeId,
    sequenceOf,
} from "./mermaid";
import {
    MERMAID_EDGE_TAGS,
    MERMAID_GROUP_TAGS,
    MERMAID_NODE_TAGS,
    type MermaidEdgeStyle,
    mermaidPrimaryColor,
    shiftChannels,
} from "./mermaid-styles";
import {
    type ElementStyle,
    explicitElementStyle,
    explicitRelationshipStyle,
    findElementStyle,
    findRelationshipStyle,
    findTaggedGroupStyle,
    shadeColor,
} from "./styles";
import type {
    ColorScheme,
    MermaidMessage,
    MermaidParticipant,
    MermaidParticipantShape,
    MermaidParticipantType,
    MermaidSequencePalette,
    ModelElement,
    ModelRelationship,
    ModelView,
} from "./types";
import type { WorkspaceModel } from "./workspace";

/** A little smaller than a flowchart node's (spec: Sequence diagrams). */
export const PARTICIPANT_FONT_SIZE = 14;

/** Mermaid's 16 px, scaled by 1.25. */
export const SEQUENCE_FONT_SIZE = 20;

export const PARTICIPANT_SHAPES: Record<
    MermaidParticipantType,
    MermaidParticipantShape
> = {
    participant: "Box",
    actor: "Person",
    database: "Cylinder",
    queue: "Pipe",
};

export function resolveSequence(
    view: ModelView,
): MermaidResolution | undefined {
    const diagram = sequenceOf(view);
    if (!diagram) return undefined;
    const elements = diagram.participants.map((participant) => {
        const id = mermaidNodeId(participant.id);
        const element: ModelElement = {
            id,
            type: "Custom",
            name: participant.label,
            tags: MERMAID_NODE_TAGS.join(","),
            properties: {},
            perspectives: [],
        };
        return { id, x: 0, y: 0, element };
    });
    const relationships = diagram.items.flatMap((item) => {
        if (item.kind !== "message") return [];
        const id = mermaidEdgeId(item.id);
        const relationship: ModelRelationship = {
            id,
            sourceId: mermaidNodeId(item.from),
            destinationId: mermaidNodeId(item.to),
            description: item.label,
            tags: MERMAID_EDGE_TAGS.join(","),
            properties: {},
            perspectives: [],
        };
        return [{ id, relationship }];
    });
    return {
        elements,
        relationships,
        boundaries: [],
        // Never read: the script lays the diagram out.
        automaticLayout: {
            implementation: "Dagre",
            rankDirection: "TopBottom",
            rankSeparation: 0,
            nodeSeparation: 0,
            edgeSeparation: 0,
            vertices: false,
        },
        sequence: diagram,
    };
}

/**
 * In dark mode, what draws straight on the canvas follows the scheme unless
 * the palette is dark (spec: Styling).
 */
export const sequenceOnCanvas = (
    palette: MermaidSequencePalette | undefined,
    scheme: ColorScheme,
): palette is MermaidSequencePalette =>
    palette !== undefined && (palette.dark || scheme === "Light");

/** A source's `fontSize` scales `base` and replaces the workspace's `size`. */
const scaled = (
    size: number,
    base: number,
    palette: MermaidSequencePalette | undefined,
) => (palette?.fontSize === undefined ? size : (base * palette.fontSize) / 16);

/** `index` picks a `redux-color` participant's own colors. */
export function participantStyle(
    model: WorkspaceModel,
    participant: MermaidParticipant,
    scheme: ColorScheme,
    palette?: MermaidSequencePalette,
    index = 0,
): ElementStyle {
    const primary = mermaidPrimaryColor(scheme);
    const {
        width: _width,
        height: _height,
        shape: _shape,
        ...workspace
    } = explicitElementStyle(model, MERMAID_NODE_TAGS, scheme);
    const style: ElementStyle = {
        ...findElementStyle(model, { type: "Custom", tags: "" }, scheme),
        fontSize: PARTICIPANT_FONT_SIZE,
        background: primary,
        stroke: shiftChannels(primary, -50),
        color: "#ffffff",
    };
    Object.assign(style, workspace);
    // A fill with no stroke takes one 10% darker, not the stroke beneath.
    if (workspace.background !== undefined && workspace.stroke === undefined)
        style.stroke = shadeColor(workspace.background, -10);
    if (palette) {
        const { colors } = palette;
        const own = palette.participants?.[index];
        style.background = own?.background ?? colors.actorBkg;
        style.stroke = own?.stroke ?? colors.actorBorder;
        style.color = colors.actorTextColor;
        style.fontSize = scaled(style.fontSize, PARTICIPANT_FONT_SIZE, palette);
    }
    return {
        ...style,
        tags: [...MERMAID_NODE_TAGS],
        shape: PARTICIPANT_SHAPES[participant.type],
        strokeWidth: Math.min(10, Math.max(1, style.strokeWidth ?? 2)),
        metadata: false,
        description: false,
    };
}

export function messageStyle(
    model: WorkspaceModel,
    message: MermaidMessage,
    scheme: ColorScheme,
    palette?: MermaidSequencePalette,
): MermaidEdgeStyle {
    const style: MermaidEdgeStyle = {
        ...findRelationshipStyle(model, { tags: "" }, scheme),
        fontSize: SEQUENCE_FONT_SIZE,
        ...explicitRelationshipStyle(model, MERMAID_EDGE_TAGS, scheme),
    };
    if (sequenceOnCanvas(palette, scheme)) {
        style.color = palette.colors.signalColor;
        style.labelColor = palette.colors.signalTextColor;
    }
    style.fontSize = scaled(style.fontSize, SEQUENCE_FONT_SIZE, palette);
    const line = message.line === "dotted" ? "Dotted" : "Solid";
    return {
        ...style,
        tags: [...MERMAID_EDGE_TAGS],
        style: line,
        dashed: line !== "Solid",
        thickness: Math.min(10, Math.max(1, style.thickness)),
        metadata: false,
    };
}

export const sequenceBoxStyle = (
    model: WorkspaceModel,
    scheme: ColorScheme,
): ElementStyle => findTaggedGroupStyle(model, MERMAID_GROUP_TAGS, scheme);
