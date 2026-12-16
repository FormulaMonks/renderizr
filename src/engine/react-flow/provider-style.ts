/**
 * Prototype (#397): draw a deployment view in a cloud provider's style.
 *
 * A view opts in with the view property `renderizr.style` set to a
 * provider: `aws`, `google-cloud` since #399, `azure` since #400 or
 * `oracle-cloud` since #401, `kubernetes` since #402, `openshift` since
 * #403 or `self-hosted` since #404. Since #402 the
 * property may name several, comma-separated (`aws, kubernetes`): a tag
 * takes the group of the first style whose prefix it carries, and the
 * first style gives text, lines and edges. Each provider has a
 * catalog of group kinds keyed by its themes' tag prefixes. Then (AWS
 * named below; Google Cloud works the same with its own catalog):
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

/**
 * The style a view asks for: one provider, or since #402 several,
 * comma-separated, such as `aws, kubernetes`.
 */
export type Provider = string;

/** The view property a view opts in with. */
export const STYLE_PROPERTY = "renderizr.style";

type Scheme = "Light" | "Dark";

type GroupStyle = {
    /** A category color, the scheme's foreground, or the group's own fill. */
    stroke: string | "foreground" | "fill";
    border: "Solid" | "Dashed" | "Dotted";
    /**
     * Prototype (#399): a fill per scheme. A group with a fill and no
     * `stroke` of its own draws its border in the fill, so it shows none.
     */
    fill?: Record<Scheme, string>;
    /** Prototype (#401): the group's name, when it has a color of its own. */
    text?: Record<Scheme, string>;
    /** Prototype (#401): rounded corners, square when unset. */
    rounded?: boolean;
    /** Prototype (#401): the icon and name centered at the top, not at the left. */
    centered?: boolean;
};

/** What a provider's style is made of, keyed by the tags its themes use. */
type Catalog = {
    /** Tag prefixes of the provider's themes, one per theme family. */
    prefixes: string[];
    /** Group kinds by the tag suffix after a prefix. */
    groups: Record<string, GroupStyle>;
    /** What a boundary of the provider's that is no group kind draws as. */
    otherGroup?: GroupStyle;
    /** Text and lines of elements. */
    foreground: Record<Scheme, string>;
    /** A group's name; the foreground when unset. */
    groupText?: Record<Scheme, string>;
    /** Edges; the foreground when unset. */
    edge?: Record<Scheme, string>;
    /**
     * Prototype (#404): a deployment node whose technology names a group
     * kind (`Rack`, `DMZ`) draws as that group with no tag at all, so a
     * workspace with no theme still reads as infrastructure.
     */
    byTechnology?: boolean;
};

/* ---------- AWS (#397) ---------- */

const AWS_CLOUD: GroupStyle = { stroke: "foreground", border: "Solid" };
const AWS_REGION: GroupStyle = { stroke: "#00A4A6", border: "Dashed" };
const AWS_ZONE: GroupStyle = { stroke: "#00A4A6", border: "Dashed" };
const AWS_VPC: GroupStyle = { stroke: "#8C4FFF", border: "Solid" };
const AWS_PUBLIC: GroupStyle = { stroke: "#7AA116", border: "Solid" };
const AWS_PRIVATE: GroupStyle = { stroke: "#00A4A6", border: "Solid" };
const AWS_SCALING: GroupStyle = { stroke: "#ED7100", border: "Dashed" };

/**
 * AWS group kinds by the tag suffix Structurizr's themes give them. The
 * themes spell some differently from one version to the next, and none has
 * an availability zone, so `Availability Zone` is ours.
 */
const AWS: Catalog = {
    prefixes: ["Amazon Web Services - "],
    groups: {
        Cloud: AWS_CLOUD,
        Region: AWS_REGION,
        "Availability Zone": AWS_ZONE,
        VPC: AWS_VPC,
        "Virtual private cloud VPC": AWS_VPC,
        "VPC Virtual private cloud VPC": AWS_VPC,
        "VPC subnet public": AWS_PUBLIC,
        "VPC subnet private": AWS_PRIVATE,
        "Auto Scaling": AWS_SCALING,
        "EC2 Auto Scaling": AWS_SCALING,
    },
    foreground: { Light: "#232F3E", Dark: "#FFFFFF" },
};

/* ---------- Google Cloud (#399) ---------- */

/** The dark canvas the dark fills are mixed over: `SCHEME_DEFAULTS.Dark`. */
const DARK_CANVAS = "#111111";

/** How much of a hue a dark fill takes over the dark canvas. */
const DARK_TINT = 0.2;

/** `#rrggbb` mixed `amount` of the way from `base` to `hue`. */
function mix(base: string, hue: string, amount: number): string {
    const channels = (c: string) =>
        [1, 3, 5].map((at) => Number.parseInt(c.slice(at, at + 2), 16));
    const [b, h] = [channels(base), channels(hue)];
    return `#${b
        .map((value, i) =>
            Math.round(value + (h[i] - value) * amount)
                .toString(16)
                .padStart(2, "0"),
        )
        .join("")}`;
}

/**
 * A Google Cloud zone: the pastel fill of Google's icon kit on light, no
 * border, and on dark (which Google does not define) its Material hue at a
 * fifth over the dark canvas.
 */
const zone = (light: string, hue: string): GroupStyle => ({
    stroke: "fill",
    border: "Solid",
    fill: { Light: light, Dark: mix(DARK_CANVAS, hue, DARK_TINT) },
});

const GC_PROJECT = zone("#F6F6F6", "#9E9E9E");
const GC_LOGICAL = zone("#E3F2FD", "#2196F3");

/**
 * Google Cloud group kinds. Google's icon kit ("GCP icons and sample
 * diagrams", as draw.io's `mxgraph.gcp2` zones carry it) draws zones as
 * filled rectangles with 2px corners, no border, no shadow and a gray name
 * at the top left. Structurizr's Google Cloud themes tag only services, so
 * every name here is ours. The kit has no VPC network zone; it draws as a
 * logical grouping.
 */
const GOOGLE_CLOUD: Catalog = {
    prefixes: ["Google Cloud - ", "Google Cloud Platform - "],
    groups: {
        "Google Cloud": GC_PROJECT,
        Project: GC_PROJECT,
        Account: zone("#E8EAF6", "#3F51B5"),
        Region: zone("#ECEFF1", "#607D8B"),
        Zone: zone("#FFF3E0", "#FF9800"),
        "VPC Network": GC_LOGICAL,
        Subnetwork: zone("#EDE7F6", "#673AB7"),
        Firewall: zone("#FBE9E7", "#FF5722"),
        "Kubernetes Cluster": zone("#FCE4EC", "#E91E63"),
        Pod: zone("#E8F5E9", "#4CAF50"),
        "Instance Group": zone("#F9FBE7", "#CDDC39"),
        "Replica Pool": zone("#E0F7FA", "#00BCD4"),
        "Logical Grouping": GC_LOGICAL,
        "Infrastructure System": zone("#F3E5F5", "#9C27B0"),
        "On-Premises": zone("#EFEBE9", "#795548"),
        "External SaaS Providers": zone("#FFEBEE", "#F44336"),
        "External Data Sources": zone("#FFF8E1", "#FFC107"),
        "External Infrastructure 1st Party": zone("#E1F5FE", "#03A9F4"),
        "External Infrastructure 3rd Party": zone("#E0F2F1", "#009688"),
        "Optional Component": { stroke: "#4284F3", border: "Dotted" },
    },
    // A service node that stays a boundary, such as a GKE cluster's
    // `Kubernetes Engine` node, reads as a logical grouping.
    otherGroup: GC_LOGICAL,
    foreground: { Light: "#424242", Dark: "#E0E0E0" },
    groupText: { Light: "#757575", Dark: "#BDBDBD" },
    // The kit's primary path.
    edge: { Light: "#4284F3", Dark: "#4284F3" },
};

/* ---------- Microsoft Azure (#400) ---------- */

/**
 * An Azure group: a border and, when the reference fills it, a fill. Azure
 * defines no dark scheme either, so a dark fill mixes the border's hue at a
 * fifth over the dark canvas, the way Google Cloud's do.
 */
const azureGroup = (
    stroke: string,
    border: GroupStyle["border"],
    light?: string,
): GroupStyle => ({
    stroke,
    border,
    ...(light && {
        fill: { Light: light, Dark: mix(DARK_CANVAS, stroke, DARK_TINT) },
    }),
});

const AZ_SCALE = azureGroup("#0078D4", "Dashed");
const AZ_PANEL = azureGroup("#D8D8D8", "Solid", "#ECF3FB");

/**
 * Microsoft Azure group kinds. Microsoft publishes no group catalog: the
 * Architecture Center draws its diagrams in Visio, each in its own way. The
 * colors here come from three of them: the hub-spoke topology (virtual
 * networks dashed in `#1490DF`), the baseline AKS cluster (subnets dashed
 * gray on white, the cluster a pale blue panel) and the zone-redundant App
 * Service baseline (the region a gray panel, zones bordered in yellow).
 * Square corners, Segoe UI and black text and lines throughout. Structurizr's
 * Azure themes tag `Virtual Networks`, `Subnet` (since 2023.01.24),
 * `Resource Groups`, `Subscriptions`, `Management Groups`,
 * `Availability Sets` and `VM Scale Sets`; `Microsoft Azure`, `Region`,
 * `Availability Zone` and `On-Premises` are ours.
 */
const AZURE: Catalog = {
    prefixes: ["Microsoft Azure - "],
    groups: {
        "Microsoft Azure": azureGroup("foreground", "Solid"),
        "Management Groups": azureGroup("#7F7F7F", "Solid"),
        Subscriptions: azureGroup("#0078D4", "Solid"),
        "Resource Groups": azureGroup("#A5A5A5", "Dotted"),
        Region: azureGroup("#BFBFBF", "Solid", "#F2F2F2"),
        "Availability Zone": azureGroup("#FFD965", "Solid", "#FAFAFA"),
        "Virtual Networks": azureGroup("#1490DF", "Dashed"),
        "Virtual Networks (Classic)": azureGroup("#1490DF", "Dashed"),
        "Virtual Networks - Classic": azureGroup("#1490DF", "Dashed"),
        Subnet: azureGroup("#7F7F7F", "Dashed", "#FFFFFF"),
        "Availability Sets": AZ_SCALE,
        "VM Scale Sets": AZ_SCALE,
        "On-Premises": azureGroup("#7F7F7F", "Solid", "#F2F2F2"),
    },
    // A service node that stays a boundary, such as an AKS cluster with
    // more than one workload, reads as the AKS baseline's pale blue panel.
    otherGroup: AZ_PANEL,
    foreground: { Light: "#000000", Dark: "#F2F2F2" },
};

/* ---------- Oracle Cloud Infrastructure (#401) ---------- */

const OCI_NEUTRAL_3 = "#9E9892";
const OCI_SIENNA = "#AE562C";

/**
 * An OCI group: a border, a fill and, on dark (which Oracle does not
 * define), the fill as Neutral 3 at `dark` over the dark canvas. OCI's
 * fills are all neutrals, so a hue per group would leave them alike; the
 * amount keeps the region, availability domain and fault domain apart.
 */
const ociGroup = (
    stroke: string,
    border: GroupStyle["border"],
    rest: {
        light?: string;
        dark?: number;
        rounded?: boolean;
        sienna?: boolean;
    },
): GroupStyle => ({
    stroke,
    border,
    ...(rest.light && {
        fill: {
            Light: rest.light,
            Dark: mix(DARK_CANVAS, OCI_NEUTRAL_3, rest.dark ?? DARK_TINT),
        },
    }),
    // Oracle centers the names of the groups it rounds: location groups,
    // the region, domains and other groups.
    ...(rest.rounded && { rounded: true, centered: true }),
    ...(rest.sienna && { text: { Light: OCI_SIENNA, Dark: "#D9895F" } }),
});

/** Oracle Cloud, on-premises, the Internet and other clouds. */
const OCI_LOCATION = ociGroup(OCI_NEUTRAL_3, "Solid", {
    light: "#F5F4F2",
    dark: 0.15,
    rounded: true,
});
const OCI_NETWORK = ociGroup(OCI_SIENNA, "Dashed", { sienna: true });
const OCI_SCOPE = ociGroup(OCI_NEUTRAL_3, "Dashed", {});
const OCI_OTHER = ociGroup(OCI_NEUTRAL_3, "Dashed", {
    light: "#FCFBFA",
    dark: 0.08,
    rounded: true,
});

/**
 * Oracle Cloud Infrastructure group kinds, from the style guide of Oracle's
 * OCI architecture diagram toolkit (`OCI_Icons.pptx`) and the `.drawio`
 * files Oracle commits in `oracle-devrel/technology-engineering`: location
 * groups and the region in Neutral 1 with a Neutral 3 border and small
 * rounded corners, availability domains in Neutral 2, fault domains in Air,
 * tenancies and compartments dashed Neutral 3 with no fill, VCNs and
 * subnets dashed Sienna with a Sienna name, text and lines in Bark and
 * Oracle Sans. Structurizr's OCI themes tag `Compartments`, the VCN (`VCN`
 * in 2020, `Virtual Cloud Network` since 2021), `Instance Pools`,
 * autoscaling and on-premises data centers (spelled three ways); `Oracle
 * Cloud`, `Tenancy`, `Region`, `Availability Domain`, `Fault Domain` and
 * the subnets are ours.
 */
const ORACLE_CLOUD: Catalog = {
    prefixes: ["Oracle Cloud Infrastructure - "],
    groups: {
        "Oracle Cloud": OCI_LOCATION,
        Tenancy: OCI_SCOPE,
        Region: OCI_LOCATION,
        Compartments: OCI_SCOPE,
        "Availability Domain": ociGroup(OCI_NEUTRAL_3, "Solid", {
            light: "#DFDCD8",
            dark: 0.3,
            rounded: true,
        }),
        "Fault Domain": ociGroup(OCI_NEUTRAL_3, "Solid", {
            light: "#FCFBFA",
            dark: 0.08,
            rounded: true,
        }),
        VCN: OCI_NETWORK,
        "Virtual Cloud Network": OCI_NETWORK,
        Subnet: OCI_NETWORK,
        "Public Subnet": OCI_NETWORK,
        "Private Subnet": OCI_NETWORK,
        "Instance Pools": OCI_OTHER,
        Autoscaling: OCI_OTHER,
        AutoScale: OCI_OTHER,
        "OnPremises Data Center": OCI_LOCATION,
        "Data Center": OCI_LOCATION,
        "Customer DataCenter": OCI_LOCATION,
        "Internet Cloud": OCI_LOCATION,
        "Other Cloud Services": OCI_LOCATION,
        "Private Cloud": OCI_LOCATION,
    },
    // A service node that stays a boundary, such as an OKE cluster with
    // more than one workload: Oracle's "other group".
    otherGroup: OCI_OTHER,
    // Bark on light; Neutral 1 on dark.
    foreground: { Light: "#312D2A", Dark: "#F5F4F2" },
};

/* ---------- Kubernetes (#402) ---------- */

/** The Kubernetes logo's blue, which every community icon is drawn in. */
const K8S_BLUE = "#326CE5";

const K8S_NODE: GroupStyle = {
    stroke: "#9E9E9E",
    border: "Solid",
    rounded: true,
};

/**
 * Kubernetes group kinds, from the community icon set's usage example
 * (`kubernetes/community`, `icons/docs/k8s-exposed-pod.png`): a cluster is
 * a rounded frame in the logo's blue with the logo on its corner, a
 * namespace a rounded frame dashed in black with the `ns` icon on its
 * border, no group has a fill, and text and traffic edges are black. The
 * set defines no dark scheme and draws no node. Structurizr's
 * `kubernetes-v0.3` theme tags `ns`, `node` and `master` (the control
 * plane's old name); `cluster` is ours. A workload that stays a boundary,
 * such as a deployment with two pods, draws dashed in the blue.
 */
const KUBERNETES: Catalog = {
    prefixes: ["Kubernetes - "],
    groups: {
        cluster: { stroke: K8S_BLUE, border: "Solid", rounded: true },
        ns: { stroke: "foreground", border: "Dashed", rounded: true },
        node: K8S_NODE,
        master: K8S_NODE,
        "control-plane": K8S_NODE,
    },
    otherGroup: { stroke: K8S_BLUE, border: "Dashed", rounded: true },
    foreground: { Light: "#000000", Dark: "#FFFFFF" },
};

/* ---------- Red Hat OpenShift (#403) ---------- */

const RH_CANVAS = "#FFFFFF";
const RH_ZONE_HUE = "#4CB6D6";

/**
 * A Red Hat group: a fill and a border on light, and on dark (which Red Hat
 * does not define) the same hues mixed over the dark canvas. Red Hat draws
 * its zones translucent (`#4CB6D6` at a tenth, its border at a fifth), so
 * each is mixed over white here: a group nests on an opaque box.
 */
const redHatGroup = (
    light: { fill?: string; stroke: string },
    dark: { fill?: string; stroke: string },
    border: GroupStyle["border"] = "Solid",
): GroupStyle => ({
    stroke: light.stroke,
    border,
    ...(light.fill &&
        dark.fill && { fill: { Light: light.fill, Dark: dark.fill } }),
});

const RH_ZONE = redHatGroup(
    {
        fill: mix(RH_CANVAS, RH_ZONE_HUE, 0.1),
        stroke: mix(RH_CANVAS, RH_ZONE_HUE, 0.2),
    },
    {
        fill: mix(DARK_CANVAS, RH_ZONE_HUE, 0.12),
        stroke: mix(DARK_CANVAS, RH_ZONE_HUE, 0.35),
    },
);
const RH_PLATFORM = redHatGroup(
    { fill: "#E6E6E6", stroke: "#E6E6E6" },
    {
        fill: mix(DARK_CANVAS, "#E6E6E6", 0.15),
        stroke: mix(DARK_CANVAS, "#E6E6E6", 0.15),
    },
);
const RH_PROJECT = redHatGroup({ stroke: "#1D4174" }, { stroke: "#5B84C4" });
const RH_LOCATION = redHatGroup({ stroke: "#AAAAAA" }, { stroke: "#6A6A6A" });
/** Red Hat's Detail level: physical boxes solid, virtualized dashed. */
const RH_PHYSICAL = { stroke: "#CFCFCF", dark: "#4A4A4A" };

/**
 * Red Hat OpenShift group kinds, from the Schematic library of the Red Hat
 * Portfolio Architecture Center (`osspa/osspa-tool`) and the 74 diagrams in
 * `osspa/portfolio-architecture-examples`: a cluster is the gray PLATFORM
 * box (`#E6E6E6`, no border of its own), zones, worker nodes and other
 * groupings are `#4CB6D6` at a tenth with a border at a fifth, the control
 * plane is white, corners are square, group names are bold `#4C4C4C` at the
 * top left, text is `#595959` and data lines are `#4C4C4C`. Red Hat has no
 * convention for projects (one diagram borders one in `#1D4174`, which this
 * follows) and no dark scheme. No Structurizr theme exists, so every
 * `OpenShift - ` tag is ours. The catalog also claims the Kubernetes theme's
 * prefix, so a namespace, node or cluster tagged for Kubernetes draws the
 * Red Hat way in an OpenShift view.
 */
const OPENSHIFT: Catalog = {
    prefixes: ["OpenShift - ", "Kubernetes - "],
    groups: {
        // OpenShift's own tags.
        Cluster: RH_PLATFORM,
        "Control Plane": redHatGroup(
            { fill: "#FFFFFF", stroke: "#FFFFFF" },
            {
                fill: mix(DARK_CANVAS, "#FFFFFF", 0.06),
                stroke: mix(DARK_CANVAS, "#FFFFFF", 0.06),
            },
        ),
        Zone: RH_ZONE,
        Project: RH_PROJECT,
        Cloud: RH_LOCATION,
        "Data Center": RH_LOCATION,
        Physical: redHatGroup(
            { stroke: RH_PHYSICAL.stroke },
            { stroke: RH_PHYSICAL.dark },
        ),
        Virtualized: redHatGroup(
            { stroke: RH_PHYSICAL.stroke },
            { stroke: RH_PHYSICAL.dark },
            "Dashed",
        ),
        // The Kubernetes theme's, drawn the Red Hat way.
        cluster: RH_PLATFORM,
        ns: RH_PROJECT,
        node: RH_ZONE,
        master: RH_ZONE,
        "control-plane": RH_ZONE,
    },
    otherGroup: RH_ZONE,
    foreground: { Light: "#595959", Dark: "#D0D0D0" },
    groupText: { Light: "#4C4C4C", Dark: "#E0E0E0" },
    // Red Hat's data lines.
    edge: { Light: "#4C4C4C", Dark: "#BDBDBD" },
};

/* ---------- Self-hosted infrastructure (#404) ---------- */

/** AWS's corporate data center and generic group gray. */
const SH_GRAY = "#7D8998";
/** mingrammer `diagrams`' neutral cluster border and its depth fills. */
const SH_NEUTRAL = "#ADB5BD";

const SH_SITE: GroupStyle = { stroke: SH_GRAY, border: "Solid" };
const SH_ZONE: GroupStyle = { stroke: SH_GRAY, border: "Dashed" };
const SH_HARDWARE: GroupStyle = {
    stroke: SH_NEUTRAL,
    border: "Solid",
    rounded: true,
    fill: { Light: "#F1F3F5", Dark: mix(DARK_CANVAS, "#F1F3F5", 0.1) },
};
/** A server or virtual machine with several things on it. */
const SH_HOST: GroupStyle = {
    stroke: SH_NEUTRAL,
    border: "Solid",
    rounded: true,
    fill: { Light: "#F8F9FA", Dark: mix(DARK_CANVAS, "#F8F9FA", 0.06) },
};

/**
 * Self-hosted group kinds. No vendor owns this style: sites follow AWS's
 * corporate data center group (solid `#7D8998`, no fill, the name at the
 * top left) and network zones its generic group (the same gray, dashed);
 * racks and servers follow the neutral clusters of mingrammer `diagrams`
 * (rounded, `#ADB5BD`, a gray fill a step darker per level), and servers
 * collapse like an AWS service node. No
 * Structurizr theme covers on-premises infrastructure, so every tag is
 * ours, and a node whose technology names a kind needs no tag at all.
 */
const SELF_HOSTED: Catalog = {
    prefixes: ["Self-hosted - "],
    groups: {
        "Data Center": SH_SITE,
        Office: SH_SITE,
        "Server Room": SH_SITE,
        "Network Zone": SH_ZONE,
        DMZ: SH_ZONE,
        "Internal Network": SH_ZONE,
        "Management Network": SH_ZONE,
        Rack: SH_HARDWARE,
        Cluster: SH_HARDWARE,
    },
    // A server or virtual machine is a service: with one thing on it, it
    // collapses into an icon (`Server`, `Virtual Machine`); with several it
    // stays a pale rounded box.
    otherGroup: SH_HOST,
    foreground: { Light: "#232F3E", Dark: "#E6E6E6" },
    byTechnology: true,
};

const CATALOGS: Record<string, Catalog> = {
    aws: AWS,
    "google-cloud": GOOGLE_CLOUD,
    azure: AZURE,
    "oracle-cloud": ORACLE_CLOUD,
    kubernetes: KUBERNETES,
    openshift: OPENSHIFT,
    "self-hosted": SELF_HOSTED,
};

/** The catalogs a style names, in order, skipping names nobody knows. */
const catalogsOf = (provider: Provider): Catalog[] =>
    provider
        .split(",")
        .map((name) => name.trim())
        .flatMap((name) => (CATALOGS[name] ? [CATALOGS[name]] : []));

/** The provider a view asks for, if any. */
export function providerOf(view: ResolvedView): Provider | undefined {
    const value = view.view.properties?.[STYLE_PROPERTY];
    return value && catalogsOf(value).length > 0 ? value : undefined;
}

const tagsOf = (element: ModelElement) =>
    (element.tags ?? "").split(",").map((tag) => tag.trim());

/**
 * The tags of an element that carry one of the styles' prefixes: each
 * suffix, with the catalog whose prefix it carries.
 */
const providerTags = (catalogs: Catalog[], element: ModelElement) =>
    tagsOf(element).flatMap((tag) => {
        for (const catalog of catalogs) {
            const prefix = catalog.prefixes.find((p) => tag.startsWith(p));
            if (prefix) return [{ catalog, suffix: tag.slice(prefix.length) }];
        }
        return [];
    });

/** The group an element is tagged as, if any. */
function groupOf(
    catalogs: Catalog[],
    element: ModelElement,
): GroupStyle | undefined {
    for (const { catalog, suffix } of providerTags(catalogs, element)) {
        const group = catalog.groups[suffix];
        if (group) return group;
    }
    // Prototype (#404): an untagged node named a kind by its technology.
    const technology = element.technology?.trim().toLowerCase();
    if (!technology || providerTags(catalogs, element).length > 0)
        return undefined;
    for (const catalog of catalogs) {
        if (!catalog.byTechnology) continue;
        const kind = Object.keys(catalog.groups).find(
            (name) => name.toLowerCase() === technology,
        );
        if (kind) return catalog.groups[kind];
    }
    return undefined;
}

/** Whether an element carries a service tag of the provider's that is not a group. */
const isService = (catalogs: Catalog[], element: ModelElement) =>
    !groupOf(catalogs, element) && providerTags(catalogs, element).length > 0;

/** What collapsing service nodes leaves: the view, and each leaf's nodes. */
export type ProviderView = {
    provider: Provider;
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
    provider: Provider,
    { keepSpacing = false }: { keepSpacing?: boolean } = {},
): ProviderView {
    const catalog = catalogsOf(provider);
    const boundaries = new Map(
        view.boundaries.map((b) => [b.id, { ...b, children: [...b.children] }]),
    );
    const services = new Map<string, ModelElement[]>();
    const removed = new Set<string>();
    for (const boundary of [...view.boundaries].reverse()) {
        const current = boundaries.get(boundary.id)!;
        if (current.kind !== "Element") continue;
        // Prototype (#399): an untagged node, such as `PostgreSQL 16` in
        // `Cloud SQL`, collapses too when it is a service node's only
        // child, so the service draws as one element.
        const parentElement = current.parent
            ? boundaries.get(current.parent)
            : undefined;
        const runtime =
            providerTags(catalog, current.element).length === 0 &&
            parentElement?.kind === "Element" &&
            isService(catalog, parentElement.element) &&
            parentElement.children.length === 1;
        if (
            !(isService(catalog, current.element) || runtime) ||
            current.children.length !== 1
        )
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
        provider,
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
    provider: Provider,
): ElementStyle {
    // The innermost node with an icon: an untagged runtime node has none.
    const icon = [...(services ?? [])]
        .reverse()
        .map((node) => findElementStyle(model, node, scheme, []).icon)
        .find(Boolean);
    return {
        ...style,
        ...LEAF,
        icon: icon ?? style.icon,
        // Any shape draws as a box nobody sees; a cylinder's lids would
        // squeeze out the icon.
        shape: "Box",
        iconPosition: "Top",
        opacity: 0,
        color: catalogsOf(provider)[0].foreground[scheme],
        metadata: Boolean(services?.length),
        description: false,
    };
}

/**
 * Prototype (#402): a name the way a browser may break it. A browser also
 * breaks after a hyphen, so `data-orders-db-0` wraps to two lines where a
 * split at spaces sees one; the box then comes out a line short and the
 * label fit drops the icon. Kubernetes names are kebab-case, so the
 * estimate breaks there too.
 */
const breakable = (name: string) => name.replace(/-(?=\S)/g, "- ");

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
    const nameLines = wrapLines(
        breakable(leaf.name),
        column,
        nameSize,
        true,
        measure,
    );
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

/**
 * The group a boundary draws as, if any: its group kind, or the other
 * group of the style its first service tag belongs to.
 */
function groupFor(
    catalogs: Catalog[],
    boundary: ResolvedBoundary,
): GroupStyle | undefined {
    const element = boundary.kind === "Element" ? boundary.element : undefined;
    if (!element) return undefined;
    return (
        groupOf(catalogs, element) ??
        providerTags(catalogs, element)[0]?.catalog.otherGroup
    );
}

/** Prototype (#401): whether a boundary's group centers its name. */
export const centersName = (boundary: ResolvedBoundary, provider: Provider) =>
    Boolean(groupFor(catalogsOf(provider), boundary)?.centered);

/** A boundary's style as a provider group, when its element is tagged one. */
export function groupStyle(
    boundary: ResolvedBoundary,
    style: ElementStyle,
    scheme: Scheme,
    provider: Provider,
): ElementStyle {
    const catalogs = catalogsOf(provider);
    const [catalog] = catalogs;
    const group = groupFor(catalogs, boundary);
    const fill = group?.fill?.[scheme];
    const stroke =
        group?.stroke === "foreground"
            ? catalog.foreground[scheme]
            : group?.stroke === "fill"
              ? fill
              : group?.stroke;
    return {
        ...style,
        ...(group && { stroke, border: group.border }),
        // No fill unless the provider fills its groups: AWS's show the
        // canvas, light or dark; Google Cloud's are tinted zones.
        background: fill ?? "none",
        // Prototype (#401): OCI rounds its location groups' corners.
        ...(group?.rounded && { shape: "RoundedBox" }),
        strokeWidth: 2,
        color: (group?.text ?? catalog.groupText ?? catalog.foreground)[scheme],
        metadata: false,
        fontSize: LEAF.fontSize,
    };
}

/** An edge's style: orthogonal, solid and thin, in the provider's line color. */
export const edgeStyle = (
    style: RelationshipStyle,
    scheme: Scheme,
    provider: Provider,
): RelationshipStyle => ({
    ...style,
    routing: "Orthogonal",
    style: "Solid",
    dashed: false,
    color: (catalogsOf(provider)[0].edge ?? catalogsOf(provider)[0].foreground)[
        scheme
    ],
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
    const nameLines = wrapLines(
        breakable(box.name),
        width,
        nameSize,
        true,
        measure,
    );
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
