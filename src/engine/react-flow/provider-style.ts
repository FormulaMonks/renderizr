/**
 * Provider styles (ADR 34): a deployment view that asks for one with the
 * view property `renderizr.style` draws each deployment node in the
 * boundary style its tags or its technology name, from one catalog per
 * provider style. The view's first listed provider style gives the text,
 * lines and edges. Everything happens while the engine builds the view's
 * geometry, so the island, the renderers and the exports draw it with no
 * change of their own.
 *
 * A catalog's colors rank between the styles of themes and the workspace's
 * own: an author's style for a tag beats the catalog, and the catalog beats
 * the theme that tags it.
 */
import type {
    ColorScheme,
    ElementStyle,
    ModelElement,
    ModelRelationship,
    RelationshipStyle,
    ResolvedBoundary,
    ResolvedView,
    WorkspaceModel,
} from "../../model/index";
import { ownElementStyle, ownRelationshipStyle } from "../../model/index";
import { parseViewStyle, STYLE_PROPERTY } from "../../model/view-style.js";

type Scheme = ColorScheme;

/** The look a provider style gives a boundary for one kind of infrastructure. */
export type BoundaryStyle = {
    /** A color, the scheme's foreground, or the boundary style's own fill. */
    stroke: string | "foreground" | "fill";
    border: "Solid" | "Dashed" | "Dotted";
    /**
     * A fill per scheme. A boundary style with a fill and no `stroke` of its
     * own draws its border in the fill, so it shows none.
     */
    fill?: Record<Scheme, string>;
    /** The boundary's name, when it has a color of its own. */
    text?: Record<Scheme, string>;
    /** Rounded corners, square when unset. */
    rounded?: boolean;
    /** The icon and name centered at the top, not at the left. */
    centered?: boolean;
};

/** What a provider style is made of, keyed by the tags its themes use. */
type Catalog = {
    /** Tag prefixes of the provider's themes, one per theme family. */
    prefixes: string[];
    /** Boundary styles by the tag suffix after a prefix. */
    boundaryStyles: Record<string, BoundaryStyle>;
    /** What a service node of the provider's that stays a boundary draws as. */
    otherBoundary?: BoundaryStyle;
    /** Text and lines of elements. */
    foreground: Record<Scheme, string>;
    /** A boundary's name; the foreground when unset. */
    boundaryText?: Record<Scheme, string>;
    /** Edges; the foreground when unset. */
    edge?: Record<Scheme, string>;
};

/* ---------- AWS ---------- */

const AWS_CLOUD: BoundaryStyle = { stroke: "foreground", border: "Solid" };
const AWS_REGION: BoundaryStyle = { stroke: "#00A4A6", border: "Dashed" };
const AWS_ZONE: BoundaryStyle = { stroke: "#00A4A6", border: "Dashed" };
const AWS_VPC: BoundaryStyle = { stroke: "#8C4FFF", border: "Solid" };
const AWS_PUBLIC: BoundaryStyle = { stroke: "#7AA116", border: "Solid" };
const AWS_PRIVATE: BoundaryStyle = { stroke: "#00A4A6", border: "Solid" };
const AWS_SCALING: BoundaryStyle = { stroke: "#ED7100", border: "Dashed" };

/**
 * AWS boundary styles by the tag suffix Structurizr's themes give them. The
 * themes spell some differently from one version to the next, and none has
 * an availability zone, so `Availability Zone` is ours.
 */
const AWS: Catalog = {
    prefixes: ["Amazon Web Services - "],
    boundaryStyles: {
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

/* ---------- Google Cloud ---------- */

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
const zone = (light: string, hue: string): BoundaryStyle => ({
    stroke: "fill",
    border: "Solid",
    fill: { Light: light, Dark: mix(DARK_CANVAS, hue, DARK_TINT) },
});

const GC_PROJECT = zone("#F6F6F6", "#9E9E9E");
const GC_LOGICAL = zone("#E3F2FD", "#2196F3");

/**
 * Google Cloud boundary styles. Google's icon kit ("GCP icons and sample
 * diagrams", as draw.io's `mxgraph.gcp2` zones carry it) draws zones as
 * filled rectangles with 2px corners, no border, no shadow and a gray name
 * at the top left. Structurizr's Google Cloud themes tag only services, so
 * every name here is ours. The kit has no VPC network zone; it draws as a
 * logical grouping.
 */
const GOOGLE_CLOUD: Catalog = {
    prefixes: ["Google Cloud - ", "Google Cloud Platform - "],
    boundaryStyles: {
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
    otherBoundary: GC_LOGICAL,
    foreground: { Light: "#424242", Dark: "#E0E0E0" },
    boundaryText: { Light: "#757575", Dark: "#BDBDBD" },
    // The kit's primary path.
    edge: { Light: "#4284F3", Dark: "#4284F3" },
};

/* ---------- Microsoft Azure ---------- */

/**
 * An Azure boundary style: a border and, when the reference fills it, a fill. Azure
 * defines no dark scheme either, so a dark fill mixes the border's hue at a
 * fifth over the dark canvas, the way Google Cloud's do.
 */
const azureGroup = (
    stroke: string,
    border: BoundaryStyle["border"],
    light?: string,
): BoundaryStyle => ({
    stroke,
    border,
    ...(light && {
        fill: { Light: light, Dark: mix(DARK_CANVAS, stroke, DARK_TINT) },
    }),
});

const AZ_SCALE = azureGroup("#0078D4", "Dashed");
const AZ_PANEL = azureGroup("#D8D8D8", "Solid", "#ECF3FB");

/**
 * Microsoft Azure boundary styles. Microsoft publishes no boundary catalog: the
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
    boundaryStyles: {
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
    otherBoundary: AZ_PANEL,
    foreground: { Light: "#000000", Dark: "#F2F2F2" },
};

/* ---------- Oracle Cloud Infrastructure ---------- */

const OCI_NEUTRAL_3 = "#9E9892";
const OCI_SIENNA = "#AE562C";

/**
 * An OCI boundary style: a border, a fill and, on dark (which Oracle does not
 * define), the fill as Neutral 3 at `dark` over the dark canvas. OCI's
 * fills are all neutrals, so a hue per boundary style would leave them alike; the
 * amount keeps the region, availability domain and fault domain apart.
 */
const ociGroup = (
    stroke: string,
    border: BoundaryStyle["border"],
    rest: {
        light?: string;
        dark?: number;
        rounded?: boolean;
        sienna?: boolean;
    },
): BoundaryStyle => ({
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
 * Oracle Cloud Infrastructure boundary styles, from the style guide of Oracle's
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
    boundaryStyles: {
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
    otherBoundary: OCI_OTHER,
    // Bark on light; Neutral 1 on dark.
    foreground: { Light: "#312D2A", Dark: "#F5F4F2" },
};

/* ---------- Kubernetes ---------- */

/** The Kubernetes logo's blue, which every community icon is drawn in. */
const K8S_BLUE = "#326CE5";

const K8S_NODE: BoundaryStyle = {
    stroke: "#9E9E9E",
    border: "Solid",
    rounded: true,
};

/**
 * Kubernetes boundary styles, from the community icon set's usage example
 * (`kubernetes/community`, `icons/docs/k8s-exposed-pod.png`): a cluster is
 * a rounded frame in the logo's blue with the logo on its corner, a
 * namespace a rounded frame dashed in black with the `ns` icon on its
 * border, no boundary has a fill, and text and traffic edges are black. The
 * set defines no dark scheme and draws no node. Structurizr's
 * `kubernetes-v0.3` theme tags `ns`, `node` and `master` (the control
 * plane's old name); `cluster` is ours. A workload that stays a boundary,
 * such as a deployment with two pods, draws dashed in the blue.
 */
const KUBERNETES: Catalog = {
    prefixes: ["Kubernetes - "],
    boundaryStyles: {
        cluster: { stroke: K8S_BLUE, border: "Solid", rounded: true },
        ns: { stroke: "foreground", border: "Dashed", rounded: true },
        node: K8S_NODE,
        master: K8S_NODE,
        "control-plane": K8S_NODE,
    },
    otherBoundary: { stroke: K8S_BLUE, border: "Dashed", rounded: true },
    foreground: { Light: "#000000", Dark: "#FFFFFF" },
};

/* ---------- Red Hat OpenShift ---------- */

const RH_CANVAS = "#FFFFFF";
const RH_ZONE_HUE = "#4CB6D6";

/**
 * A Red Hat boundary style: a fill and a border on light, and on dark (which Red Hat
 * does not define) the same hues mixed over the dark canvas. Red Hat draws
 * its zones translucent (`#4CB6D6` at a tenth, its border at a fifth), so
 * each is mixed over white here: a boundary nests on an opaque box.
 */
const redHatGroup = (
    light: { fill?: string; stroke: string },
    dark: { fill?: string; stroke: string },
    border: BoundaryStyle["border"] = "Solid",
): BoundaryStyle => ({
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
 * Red Hat OpenShift boundary styles, from the Schematic library of the Red Hat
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
    boundaryStyles: {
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
    otherBoundary: RH_ZONE,
    foreground: { Light: "#595959", Dark: "#D0D0D0" },
    boundaryText: { Light: "#4C4C4C", Dark: "#E0E0E0" },
    // Red Hat's data lines.
    edge: { Light: "#4C4C4C", Dark: "#BDBDBD" },
};

/* ---------- Self-hosted infrastructure ---------- */

/** AWS's corporate data center and generic group gray. */
const SH_GRAY = "#7D8998";
/** mingrammer `diagrams`' neutral cluster border and its depth fills. */
const SH_NEUTRAL = "#ADB5BD";

const SH_SITE: BoundaryStyle = { stroke: SH_GRAY, border: "Solid" };
const SH_ZONE: BoundaryStyle = { stroke: SH_GRAY, border: "Dashed" };
const SH_HARDWARE: BoundaryStyle = {
    stroke: SH_NEUTRAL,
    border: "Solid",
    rounded: true,
    fill: { Light: "#F1F3F5", Dark: mix(DARK_CANVAS, "#F1F3F5", 0.1) },
};
/** A server or virtual machine with several things on it. */
const SH_HOST: BoundaryStyle = {
    stroke: SH_NEUTRAL,
    border: "Solid",
    rounded: true,
    fill: { Light: "#F8F9FA", Dark: mix(DARK_CANVAS, "#F8F9FA", 0.06) },
};

/**
 * Self-hosted boundary styles. No vendor owns this style: sites follow AWS's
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
    boundaryStyles: {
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
    otherBoundary: SH_HOST,
    foreground: { Light: "#232F3E", Dark: "#E6E6E6" },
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

/** The provider styles a view asks for, as their names and catalogs. */
export type ProviderStyle = {
    /** Known names only, in the order the view lists them. */
    names: string[];
    catalogs: Catalog[];
};

/**
 * The provider style a deployment view asks for, if it names any style
 * Renderizr knows. Any other view takes none, whatever it says; the build
 * warns of both (`viewStyleWarnings`).
 */
export function providerStyleOf(
    view: Pick<ResolvedView, "type" | "view">,
): ProviderStyle | undefined {
    if (view.type !== "Deployment") return undefined;
    const { names } = parseViewStyle(view.view.properties?.[STYLE_PROPERTY]);
    if (!names.length) return undefined;
    return { names, catalogs: names.map((name) => CATALOGS[name]) };
}

/** The size a provider boundary's name draws at, in place of 24. */
const BOUNDARY_FONT_SIZE = 18;

/** The room a provider boundary keeps around its children, in place of 50. */
export const PROVIDER_BOUNDARY_PADDING = 25;

const tagsOf = (element: Partial<ModelElement>) =>
    (element.tags ?? "").split(",").map((tag) => tag.trim());

/** Every catalog, for the rule that any provider tag stops a technology match. */
const ALL_CATALOGS = Object.values(CATALOGS);

/** The suffix of a tag after one of `catalog`'s prefixes, if it carries one. */
const suffixOf = (catalog: Catalog, tag: string) => {
    const prefix = catalog.prefixes.find((p) => tag.startsWith(p));
    return prefix === undefined ? undefined : tag.slice(prefix.length);
};

/** Whether `element` carries a tag under any catalog's prefix. */
const hasProviderTag = (catalogs: Catalog[], element: Partial<ModelElement>) =>
    tagsOf(element).some((tag) =>
        catalogs.some((catalog) => suffixOf(catalog, tag) !== undefined),
    );

/**
 * The catalog that claims `element`: the first listed provider style whose
 * prefix one of its tags carries.
 */
const claimingCatalog = (
    provider: ProviderStyle,
    element: Partial<ModelElement>,
) => {
    const tags = tagsOf(element);
    return provider.catalogs.find((catalog) =>
        tags.some((tag) => suffixOf(catalog, tag) !== undefined),
    );
};

/**
 * The boundary style `element` matches. By tag, within the catalog that
 * claims it only: one of its prefixes followed by a suffix it knows. A
 * later catalog never answers for a node an earlier one claims. With no
 * provider tag at all, by a technology that equals a suffix, in any case.
 */
function matchedStyle(
    provider: ProviderStyle,
    element: Partial<ModelElement>,
): BoundaryStyle | undefined {
    const catalog = claimingCatalog(provider, element);
    if (catalog) {
        for (const tag of tagsOf(element)) {
            const suffix = suffixOf(catalog, tag);
            if (
                suffix !== undefined &&
                Object.hasOwn(catalog.boundaryStyles, suffix)
            )
                return catalog.boundaryStyles[suffix];
        }
        return undefined;
    }
    const technology = element.technology?.trim().toLowerCase();
    if (!technology || hasProviderTag(ALL_CATALOGS, element)) return undefined;
    for (const candidate of provider.catalogs) {
        const suffix = Object.keys(candidate.boundaryStyles).find(
            (name) => name.toLowerCase() === technology,
        );
        if (suffix) return candidate.boundaryStyles[suffix];
    }
    return undefined;
}

/**
 * The boundary style a deployment node draws in under `provider`: the one
 * it matches, else the fallback boundary style of the catalog that claims
 * it (a deployment node whose provider tag names no boundary style and that
 * stays a boundary), else none.
 */
export function boundaryStyleOf(
    provider: ProviderStyle,
    element: Partial<ModelElement>,
): BoundaryStyle | undefined {
    return (
        matchedStyle(provider, element) ??
        claimingCatalog(provider, element)?.otherBoundary
    );
}

/** Whether `element` carries a tag under a prefix of a style `provider` lists. */
export const hasListedTag = (
    provider: ProviderStyle,
    element: Partial<ModelElement>,
) => hasProviderTag(provider.catalogs, element);

/**
 * Whether `element` is a service node under `provider`: it carries a tag
 * under a listed style's prefix, and matches no boundary style.
 */
export const isServiceNode = (
    provider: ProviderStyle,
    element: Partial<ModelElement>,
) => hasListedTag(provider, element) && !matchedStyle(provider, element);

/** The boundary style a boundary of the view draws in, if any. */
const styleFor = (provider: ProviderStyle, boundary: ResolvedBoundary) =>
    boundary.kind === "Element"
        ? boundaryStyleOf(provider, boundary.element)
        : undefined;

/** Whether a boundary's boundary style centers its name in the band. */
export const centersName = (
    provider: ProviderStyle,
    boundary: ResolvedBoundary,
) => Boolean(styleFor(provider, boundary)?.centered);

/** The keys of `layer` set in `own`, taken from `own`. */
function ownWins<T extends object>(layer: Partial<T>, own: Partial<T>) {
    const result: Partial<T> = { ...layer };
    for (const key of Object.keys(layer) as (keyof T)[]) {
        if (own[key] !== undefined) result[key] = own[key];
    }
    return result;
}

/**
 * A boundary's style under `provider`: `style`, its theme and workspace
 * styles resolved, with no metadata line and the provider's name size. A
 * boundary with a boundary style also takes the catalog's look (its
 * stroke, border and fill, no fill when it has none, its name color, the
 * foreground's name color otherwise), under what the workspace's own
 * styles set for its tags. A boundary with none keeps its theme fill and
 * colors.
 */
export function providerBoundaryStyle(
    model: WorkspaceModel,
    boundary: ResolvedBoundary,
    style: ElementStyle,
    scheme: Scheme,
    provider: ProviderStyle,
): ElementStyle {
    const own =
        boundary.kind === "Element"
            ? ownElementStyle(
                  model,
                  model.getAllTagsForElement(boundary.element),
                  scheme,
              )
            : {};
    const band = { metadata: false, fontSize: BOUNDARY_FONT_SIZE };
    const matched = styleFor(provider, boundary);
    if (!matched) return { ...style, ...ownWins(band, own) };
    const [first] = provider.catalogs;
    const fill = matched.fill?.[scheme];
    const stroke =
        matched.stroke === "foreground"
            ? first.foreground[scheme]
            : matched.stroke === "fill"
              ? fill
              : matched.stroke;
    const catalog: Partial<ElementStyle> = {
        stroke,
        border: matched.border,
        // No fill unless the provider fills its boundaries: AWS's show the
        // canvas, light or dark; Google Cloud's are tinted zones.
        background: fill ?? "none",
        ...(matched.rounded && { shape: "RoundedBox" }),
        strokeWidth: 2,
        color: (matched.text ?? first.boundaryText ?? first.foreground)[scheme],
        ...band,
    };
    return { ...style, ...ownWins(catalog, own) };
}

/**
 * An edge's style under `provider`: orthogonal, solid and thin, in the
 * first listed provider style's edge color, else its foreground, under what
 * the workspace's own styles set for the relationship's tags.
 */
export function providerEdgeStyle<T extends RelationshipStyle>(
    model: WorkspaceModel,
    relationship: Partial<ModelRelationship>,
    style: T,
    scheme: Scheme,
    provider: ProviderStyle,
): T {
    const [first] = provider.catalogs;
    const catalog: Partial<RelationshipStyle> = {
        routing: "Orthogonal",
        style: "Solid",
        dashed: false,
        color: (first.edge ?? first.foreground)[scheme],
        thickness: 2,
    };
    const own = ownRelationshipStyle(
        model,
        model.getAllTagsForRelationship(relationship),
        scheme,
    );
    return { ...style, ...ownWins(catalog, own) };
}
