# 34. Draw deployment views in provider styles

Date: 2026-12-16

## Status

Amended

Amended by [35. Host an AWS theme built from the AWS Architecture Icons](0035-host-an-aws-theme-built-from-the-aws-architecture-icons.md).

Amends [4. Use Dagre for automatic layout](0004-use-dagre-for-automatic-layout.md): group-first layout replaces compound mode in a view with a provider style.

Amends [9. Derive boundaries from their children](0009-derive-boundaries-from-their-children.md): collapsed nodes, and where a boundary's name band sits.

References [2. Draw diagrams from workspace semantics](0002-draw-diagrams-from-workspace-semantics.md): the workspace asks for the style, and the author's own styles win over it.

References [17. Save layout the way Structurizr reads and writes it](0017-save-layout-the-way-structurizr-reads-and-writes-it.md): stored coordinates keep their meaning.

References [21. Build exports from the view's geometry as a pure SVG](0021-build-exports-from-the-views-geometry-as-a-pure-svg.md): exports follow the band and tile geometry with no change of their own.

References [22. Read branding from renderizr workspace properties](0022-read-branding-from-renderizr-workspace-properties.md): the `renderizr.` property prefix.

References [33. Host themes at release tags on jsDelivr](0033-host-themes-at-release-tags-on-jsdelivr.md): the OpenShift and self-hosted themes ship as hosted themes.

## Context

Structurizr deployment views draw every element as a box with an icon and its name inside, and every deployment node as the same plain boundary. Infrastructure platforms draw their own architecture diagrams differently: AWS, Google Cloud, Microsoft Azure, Oracle Cloud Infrastructure, Kubernetes and OpenShift draw a service as a large icon with its name below and no box, and nest regions, networks, zones and clusters as boundaries that each carry their own border, fill and corner icon. Authors want that look from the same workspace, and Structurizr should still open it as a plain deployment view.

Themes already give elements icons and colors, but a theme only holds tag styles: it cannot draw an element without its box, put a boundary's name on top, or fold a service node into the one element it runs. Tag styles alone get about two thirds of the way. No diagrams-as-code tool takes a Structurizr deployment view to a provider's look: awslabs `diagram-as-code` draws AWS only and writes PNG, and D2 needs hand-written group styles and its own layout.

Prototypes for all seven platforms (the six above and self-hosted infrastructure) drew each look in the React Flow engine from one catalog per platform, with no change to the island, the renderers or the export. Structurizr's themes spell the same group differently from one version to the next, and tag no region, zone or subnet for most providers. Where a provider publishes no group catalog (Azure, OpenShift, self-hosted), the catalog follows the closest published diagrams. Icon-only elements sized to their name lay out poorly in Dagre's compound mode: centered boxes bend edges, and sibling subnets stack instead of sitting side by side.

## Decision

A deployment view asks for a provider style with the view property `renderizr.style`: one name, or a comma-separated list, from `aws`, `google-cloud`, `azure`, `oracle-cloud`, `kubernetes`, `openshift` and `self-hosted`. A name Renderizr doesn't know prints a warning that names it and lists the valid names, and the view draws with the names that remain, or as before when none remain. The property on any view other than a deployment view prints a warning and changes nothing. A view without it draws as before.

Each provider style has a catalog: the tag prefixes it claims, its boundary styles (border, dash, fill per color scheme, corners, where the name sits and its color), and the colors of text, lines and edges. A catalog accepts every spelling a version of the provider's Structurizr themes uses for a boundary style, plus suffixes of our own under the provider's prefix for kinds no theme tags. A deployment node takes the boundary style of the first listed provider style whose prefix one of its tags carries, or else the one its technology names; a tag wins. The first listed provider style gives text, lines and edges. A node's colors rank theme styles below the catalog, and the catalog below the workspace's own element styles.

Under a provider style:

- **Elements draw icon-only**: a large icon with the name below, no box, edges ending on the icon. An element with no icon draws a bundled fallback icon for its element type, and the build prints one notice per view that names those elements.
- **Collapsed nodes**: a deployment node with a provider service tag that wraps exactly one drawn child that is not a boundary draws as that child, and an untagged runtime node that is its only child collapses with it. The element keeps its name, takes the innermost tagged node's icon when it has none, names the nodes in its description line and shows `×N` from the outermost instance count. A relationship that ends at a collapsed node moves to its element, and one that becomes a self-loop drops.
- **Boundaries** derive their box from their children as [9. Derive boundaries from their children](0009-derive-boundaries-from-their-children.md) says, and put the name band where their boundary style says, on top for most.
- **Automatic layout is group-first**: Dagre lays out each boundary's children on their own, deepest first, and the boundary joins its parent's layout as one node, lined up on icons. This replaces compound mode, and the router draws every edge.
- **Stored layout**: `x` and `y` stay the top-left of the element's box. The style fixes the box (full text-column width, icon centered a fixed gap below the top, name below), so equal `y` lines up icons. A collapsed node's element holds the coordinates. A style change reads coordinates as they are.

On every view, an icon on the dark scheme takes the workspace's `colorScheme: "Dark"` icon first. Otherwise an SVG drawn in `currentColor` takes the element's text color, and an SVG whose colors are all dark sits unaltered on a light tile.

Ship the OpenShift and self-hosted themes as hosted themes, since Structurizr publishes none: OpenShift's with Red Hat's `@rhds/icons` and no logo, self-hosted's with Tabler Icons.

## Consequences

- A deployment view reads like the provider's own diagram from the same workspace, and Structurizr still opens it as a plain deployment view.
- One workspace can draw an environment in the C4 look and in a provider style through two deployment views, each with its own stored layout.
- A provider view hides nodes the workspace nests: the description line and `×N` are all that is left of them, and ownership edges between collapsed workloads vanish.
- Each catalog follows a provider's published look. Where none exists (Azure, OpenShift, self-hosted), our choice stands until an author overrides it, and each new theme spelling means a catalog change.
- A misspelled style name draws the view in the C4 look with a warning, and the build goes on.
- Provider views lay out apart from every other view, so a fix to Dagre's compound layout doesn't reach them, nor the reverse.
- Exports and the CLI draw the same geometry with no change.
- Icons in `currentColor` and all-dark icons read on the dark scheme in every view, C4 included.

## Alternatives considered

- Hand the deployment model to awslabs `diagram-as-code` or D2. `diagram-as-code` draws AWS only and writes PNG; D2 needs hand-written group styles and drops Structurizr's layout.
- Themes alone. They can't draw icon-only elements, put bands on top or collapse nodes.
- Turn the style on wherever provider tags appear. Existing workspaces would change without asking.
- A page toggle between the C4 look and the provider look. One view would have two layouts to store.

## Reference links

- [AWS reference architecture diagrams](https://docs.aws.amazon.com/reference-architecture-diagrams/)
- [awslabs diagram-as-code](https://github.com/awslabs/diagram-as-code)
- [Kubernetes community icons](https://github.com/kubernetes/community/tree/master/icons)
- [Red Hat icons](https://github.com/RedHat-UX/red-hat-icons)
- [Tabler Icons](https://tabler.io/icons)
