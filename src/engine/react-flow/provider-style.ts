/**
 * Prototype (#397): draw a deployment view in a cloud provider's style.
 *
 * A view opts in with the view property `renderizr.style` set to `aws`.
 * Then:
 *
 * - a deployment node tagged as an AWS group kind (Cloud, Region, VPC,
 *   availability zone, subnet, Auto Scaling group) draws as a provider
 *   boundary: the group's border color and dash, its name and icon at the
 *   top left, no metadata line;
 * - a deployment node tagged as any other AWS service that wraps one drawn
 *   child collapses into that child, which takes the node's icon and names
 *   the node under its own name;
 * - every element draws icon-only: the icon with the name below, no box;
 * - every edge routes orthogonally, solid, in the text color.
 *
 * The group catalog follows the presets of awslabs `diagram-as-code`
 * (`definition-for-aws-icons-light.yaml`), keyed by the tags of
 * Structurizr's AWS themes. The color scheme follows the dark mode of
 * awslabs `aws-icons-for-plantuml` (`AWSCommon.puml`): text and lines in
 * the foreground color (squid ink on light, white on dark), the AWS Cloud
 * border in the foreground color too, every other group border in its
 * category color on both, and no group fill, so groups show the canvas.
 */
import type {
    ElementStyle,
    ModelElement,
    RelationshipStyle,
    ResolvedBoundary,
    ResolvedView,
    WorkspaceModel,
} from "../../model/index";
import { findElementStyle } from "../../model/index";
import { type MeasureText, wrapLines } from "../geometry/boundary";
import {
    ICON_SIZE,
    ICON_TOP_GAP,
    LINE_HEIGHT,
    METADATA_SCALE,
    NAME_GAP,
    NAME_SCALE,
    SIDE_PADDING,
    textSize,
} from "../geometry/label";

export type Provider = "aws";

/** The view property a view opts in with. */
export const STYLE_PROPERTY = "renderizr.style";

const AWS_PREFIX = "Amazon Web Services - ";

type Scheme = "Light" | "Dark";

/** The foreground: text, lines and the AWS Cloud border. */
const FOREGROUND: Record<Scheme, string> = {
    Light: "#232F3E",
    Dark: "#FFFFFF",
};

type GroupStyle = {
    /** A category color, or the scheme's foreground. */
    stroke: string | "foreground";
    border: "Solid" | "Dashed";
};

const CLOUD: GroupStyle = { stroke: "foreground", border: "Solid" };
const REGION: GroupStyle = { stroke: "#00A4A6", border: "Dashed" };
const ZONE: GroupStyle = { stroke: "#00A4A6", border: "Dashed" };
const VPC: GroupStyle = { stroke: "#8C4FFF", border: "Solid" };
const PUBLIC: GroupStyle = { stroke: "#7AA116", border: "Solid" };
const PRIVATE: GroupStyle = { stroke: "#00A4A6", border: "Solid" };
const SCALING: GroupStyle = { stroke: "#ED7100", border: "Dashed" };

/**
 * AWS group kinds by the tag suffix Structurizr's themes give them. The
 * themes spell some differently from one version to the next, and none has
 * an availability zone, so `Availability Zone` is ours.
 */
const AWS_GROUPS: Record<string, GroupStyle> = {
    Cloud: CLOUD,
    Region: REGION,
    "Availability Zone": ZONE,
    VPC: VPC,
    "Virtual private cloud VPC": VPC,
    "VPC Virtual private cloud VPC": VPC,
    "VPC subnet public": PUBLIC,
    "VPC subnet private": PRIVATE,
    "Auto Scaling": SCALING,
    "EC2 Auto Scaling": SCALING,
};

/** The provider a view asks for, if any. */
export function providerOf(view: ResolvedView): Provider | undefined {
    return view.view.properties?.[STYLE_PROPERTY] === "aws" ? "aws" : undefined;
}

const tagsOf = (element: ModelElement) =>
    (element.tags ?? "").split(",").map((tag) => tag.trim());

/** The AWS group an element is tagged as, if any. */
function groupOf(element: ModelElement): GroupStyle | undefined {
    for (const tag of tagsOf(element)) {
        if (!tag.startsWith(AWS_PREFIX)) continue;
        const group = AWS_GROUPS[tag.slice(AWS_PREFIX.length)];
        if (group) return group;
    }
    return undefined;
}

/** Whether an element carries an AWS service tag that is not a group. */
const isService = (element: ModelElement) =>
    !groupOf(element) &&
    tagsOf(element).some((tag) => tag.startsWith(AWS_PREFIX));

/** What collapsing service nodes leaves: the view, and each leaf's nodes. */
export type ProviderView = {
    view: ResolvedView;
    /** The service nodes each element stands for, outermost first. */
    services: Map<string, ModelElement[]>;
};

/**
 * Collapse every service deployment node that wraps exactly one drawn child
 * into that child, innermost first, so `Amazon RDS > MySQL > Database
 * Schema` draws as one element. Relationships to a collapsed node go.
 */
export function collapseServices(
    view: ResolvedView,
    { keepSpacing = false }: { keepSpacing?: boolean } = {},
): ProviderView {
    const boundaries = new Map(
        view.boundaries.map((b) => [b.id, { ...b, children: [...b.children] }]),
    );
    const services = new Map<string, ModelElement[]>();
    const removed = new Set<string>();
    for (const boundary of [...view.boundaries].reverse()) {
        const current = boundaries.get(boundary.id)!;
        if (current.kind !== "Element") continue;
        if (!isService(current.element) || current.children.length !== 1)
            continue;
        const [child] = current.children;
        // A child that is itself still a boundary keeps the node.
        if (boundaries.has(child)) continue;
        services.set(child, [current.element, ...(services.get(child) ?? [])]);
        const parent = current.parent && boundaries.get(current.parent);
        if (parent) {
            parent.children = parent.children.map((id) =>
                id === current.id ? child : id,
            );
        }
        boundaries.delete(current.id);
        removed.add(current.id);
    }
    // Depth counts the boundaries left around each one.
    const depthOf = (b: ResolvedBoundary): number =>
        b.parent && boundaries.has(b.parent)
            ? depthOf(boundaries.get(b.parent)!) + 1
            : 0;
    const kept = view.boundaries
        .filter((b) => boundaries.has(b.id))
        .map((b) => {
            const current = boundaries.get(b.id)!;
            return { ...current, depth: depthOf(current) };
        });
    return {
        view: {
            ...view,
            ...(!keepSpacing && {
                automaticLayout: tighter(view.automaticLayout),
            }),
            boundaries: kept,
            elements: view.elements.filter((e) => !removed.has(e.id)),
            relationships: view.relationships.filter(
                ({ relationship }) =>
                    !removed.has(relationship.sourceId) &&
                    !removed.has(relationship.destinationId),
            ),
        },
        services,
    };
}

/**
 * How big an icon-only element is: room for the icon and two short lines.
 * Prototype (#398): 240 wide, not 200, so a bold name in Inter keeps a word
 * like "Application" on one line; at 200 the column is 140 wide, the word
 * breaks mid-word and the label fit drops the icon.
 */
const LEAF = { width: 240, height: 170, fontSize: 18 };

/** The element width the separations scale to: #397's 200. */
const SCALED_WIDTH = 120;

/**
 * The room a provider group keeps around its children, in place of
 * `BOUNDARY_PADDING`'s 50: the same shrink as the separations, so nested
 * groups do not pile up margins around small icons.
 */
export const GROUP_PADDING = 25;

/** The width of a default C4 box, which Structurizr's separations suit. */
const C4_WIDTH = 450;

/**
 * Automatic layout's separations, scaled to icon-only elements: the gaps
 * Structurizr's defaults leave between 450-wide boxes, shrunk as much as
 * the elements shrink. Edge labels still get their own room from Dagre.
 */
function tighter(
    settings: ResolvedView["automaticLayout"],
): ResolvedView["automaticLayout"] {
    const scale = SCALED_WIDTH / C4_WIDTH;
    return {
        ...settings,
        rankSeparation: Math.round(settings.rankSeparation * scale),
        nodeSeparation: Math.round(settings.nodeSeparation * scale),
        edgeSeparation: Math.round(settings.edgeSeparation * scale),
    };
}

/**
 * An element's style, icon-only: the box drawn at zero opacity, so only the
 * icon and text show; the icon of the innermost service node it stands for.
 */
export function leafStyle(
    model: WorkspaceModel,
    style: ElementStyle,
    services: ModelElement[] | undefined,
    scheme: Scheme,
): ElementStyle {
    const service = services?.at(-1);
    const icon = service
        ? findElementStyle(model, service, scheme, []).icon
        : undefined;
    return {
        ...style,
        ...LEAF,
        icon: icon ?? style.icon,
        // Any shape draws as a box nobody sees; a cylinder's lids would
        // squeeze out the icon.
        shape: "Box",
        iconPosition: "Top",
        opacity: 0,
        color: FOREGROUND[scheme],
        metadata: Boolean(services?.length),
        description: false,
    };
}

/** Room left around an icon-only element's icon and text, past the text column's padding. */
const LEAF_SLACK = 6;

/**
 * Prototype (#398): an icon-only element's box, fitted to what it draws:
 * as wide as its icon or its widest line, wrapped in `LEAF`'s column, and
 * as tall as its icon, name and metadata. Layout, the router and edit
 * mode's selection then see the icon and its name, not a box nobody sees.
 */
export function leafSize(
    leaf: { name: string; metadata: string; icon: boolean },
    measure: MeasureText,
): { width: number; height: number } {
    const column = LEAF.width - 2 * SIDE_PADDING;
    const nameSize = textSize(LEAF.fontSize * NAME_SCALE);
    const metadataSize = textSize(LEAF.fontSize * METADATA_SCALE);
    const nameLines = wrapLines(leaf.name, column, nameSize, true, measure);
    const metadataLines = leaf.metadata
        ? wrapLines(leaf.metadata, column, metadataSize, false, measure)
        : [];
    const widest = Math.max(
        leaf.icon ? ICON_SIZE : 0,
        ...nameLines.map((line) => measure(line, nameSize, true)),
        ...metadataLines.map((line) => measure(line, metadataSize, false)),
    );
    const block =
        (leaf.icon ? ICON_SIZE + ICON_TOP_GAP : 0) +
        nameLines.length * nameSize * LINE_HEIGHT +
        (metadataLines.length
            ? NAME_GAP + metadataLines.length * metadataSize * LINE_HEIGHT
            : 0);
    return {
        // The text column keeps its padding; the slack keeps a browser's
        // slightly wider text on the same lines.
        width: Math.ceil(
            Math.min(widest, column) + 2 * SIDE_PADDING + LEAF_SLACK,
        ),
        height: Math.ceil(block + 2 * LEAF_SLACK),
    };
}

/** What an icon-only element says under its name: the nodes it stands for. */
export const leafMetadata = (services: ModelElement[] | undefined) =>
    services?.map((node) => node.name).join(" / ") ?? "";

/** A boundary's style as a provider group, when its element is tagged one. */
export function groupStyle(
    boundary: ResolvedBoundary,
    style: ElementStyle,
    scheme: Scheme,
): ElementStyle {
    const group =
        boundary.kind === "Element" ? groupOf(boundary.element) : undefined;
    return {
        ...style,
        ...(group && {
            stroke:
                group.stroke === "foreground"
                    ? FOREGROUND[scheme]
                    : group.stroke,
            border: group.border,
        }),
        // No fill: a group shows the canvas, light or dark.
        background: "none",
        strokeWidth: 2,
        color: FOREGROUND[scheme],
        metadata: false,
        fontSize: LEAF.fontSize,
    };
}

/** An edge's style: orthogonal, solid and thin, in the foreground color. */
export const edgeStyle = (
    style: RelationshipStyle,
    scheme: Scheme,
): RelationshipStyle => ({
    ...style,
    routing: "Orthogonal",
    style: "Solid",
    dashed: false,
    color: FOREGROUND[scheme],
    thickness: 2,
    fontSize: 16,
});

/**
 * Where an icon-only element's icon sits, relative to its box: the label
 * block (icon, gap, name, metadata) is centered in the content area, with
 * the name wrapped the way `measure` estimates. Edges end on this rect, so
 * they touch the icon and not the box nobody sees.
 */
export function iconRect(
    box: {
        content: { x: number; y: number; width: number; height: number };
        name: string;
        metadata: string;
        fontSize: number;
    },
    measure: MeasureText,
) {
    const width = box.content.width - 2 * SIDE_PADDING;
    const nameSize = textSize(box.fontSize * NAME_SCALE);
    const metadataSize = textSize(box.fontSize * METADATA_SCALE);
    const nameLines = wrapLines(box.name, width, nameSize, true, measure);
    const metadataLines = box.metadata
        ? wrapLines(box.metadata, width, metadataSize, false, measure)
        : [];
    const block =
        ICON_SIZE +
        ICON_TOP_GAP +
        nameLines.length * nameSize * LINE_HEIGHT +
        (metadataLines.length
            ? NAME_GAP + metadataLines.length * metadataSize * LINE_HEIGHT
            : 0);
    return {
        x: box.content.x + (box.content.width - ICON_SIZE) / 2,
        y: box.content.y + (box.content.height - block) / 2,
        width: ICON_SIZE,
        height: ICON_SIZE,
    };
}
