# Provider styles

A provider style draws a deployment view the way an infrastructure platform draws its own architecture diagrams: each element as a large icon with its name below, and each deployment node as a boundary in the border, fill and corner icon of the kind of infrastructure it stands for. Renderizr draws seven: `aws`, `google-cloud`, `azure`, `oracle-cloud`, `kubernetes`, `openshift` and `self-hosted`. [34. Draw deployment views in provider styles](../architecture/decisions/0034-draw-deployment-views-in-provider-styles.md) records the decision, and `src/engine/react-flow/provider-style.ts` holds every catalog this page describes.

## Opt in

Set the view property `renderizr.style` on a deployment view:

```structurizr
views {
    deployment onlineStore live "LiveOnAws" {
        include *
        autoLayout lr
        properties {
            renderizr.style "aws, kubernetes"
        }
    }
}
```

- **One name or a list.** Give one name, or a comma-separated list with spaces around the commas allowed. A deployment node takes the boundary style of the first listed provider style whose prefix one of its tags carries. The first listed provider style gives the text, the lines and the edges.
- **Deployment views only.** The property on any other view prints a warning and changes nothing. No workspace property or tag turns a provider style on, and provider tags alone change nothing.
- **Unknown names warn.** A name Renderizr doesn't know prints a warning that names it and lists the valid names. The view draws with the names that remain, or as it would with no provider style when none remain. Neither warning fails the build. [Provider style warnings](../architecture/docs/04-reference.md#provider-style-warnings) quotes both.
- **One look per view.** To show an environment in the C4 look and in a provider style, write two deployment views with the same scope and environment. Each keeps its own stored layout.
- **Structurizr opens the workspace as it is.** It reads `renderizr.style` as an ordinary property and draws a plain deployment view.

## What changes in a view

- **Elements draw icon-only.** Each element draws its icon on top and its name below in the provider style's text color, with no box, no description and any shape drawn as a box. Edges end on the icon. The name wraps in a column 180 wide, and breaks after a hyphen as well as at a space, so a kebab-case name keeps its icon.
- **Fallback icons.** An element with no icon draws a bundled Tabler icon in its text color: `user` for a person, `box` for a software system or software system instance, `container` for a container or container instance, `puzzle` for a component and `server` for an infrastructure node or a deployment node drawn as an element. The build prints one notice per view that names those elements, and edit mode prints it too. Give the element an icon through a theme or an element style to replace it.
- **Boundary styles.** Each deployment node drawn as a boundary takes a boundary style from its tags or its technology (see [Matching](#matching)). Its name band sits at the top, at the left or centered where the boundary style says, with no `[Deployment Node]` line. Each boundary keeps 25 around its children.
- **Collapsed nodes.** A deployment node draws as the one element it wraps (see [Collapsed nodes](#collapsed-nodes)).
- **Edges** route at right angles, solid and thin, in the provider style's edge color, else its text color.
- **Layout.** Automatic layout lays out each boundary's children on their own, deepest first, and lines neighbors up on their icons. Rank, node and edge separations scale by 120/450, so the default 300 becomes 80. A stored layout keeps `x` and `y` as the top left of the element's box, which is 240 wide with its icon centered a fixed gap below the top, so equal `y` lines up icons. In edit mode, middle align, the middle snapping guide and vertical distribute work on icon centers.
- **Colors.** A deployment node's stroke, border, fill and text color, an element's text color and an edge's style come from the themes and the workspace's styles on Structurizr's built-in tags (`Element`, `Deployment Node`, `Infrastructure Node`, `Container Instance`, `Software System Instance`, `Relationship` and the rest Structurizr adds) first, then from the catalog, then from the workspace's styles on your own tags. A style on a tag you gave wins over the catalog; a style on `Element` or `Relationship` does not.

Every other view draws as before. On every view, C4 included, an icon on the dark scheme takes a `colorScheme: "Dark"` icon first; else an SVG drawn in `currentColor` takes the element's text color, and an SVG drawn in dark colors only sits on a light tile.

## Matching

- **By tag.** A tag matches when it is a catalog prefix followed by a suffix the catalog knows: `Amazon Web Services - Region`. A catalog accepts the suffix every version of the provider's Structurizr themes uses for a kind, and suffixes of Renderizr's own, under the same prefix, for kinds no theme tags.
- **By technology.** An untagged deployment node whose technology equals a suffix, in any case, takes that boundary style: a node with technology `Rack` draws as a rack in the self-hosted style. A node with any provider tag never matches by technology.
- **A tag wins** over the technology, and the first listed provider style wins over the ones after it.
- **Service tags.** A tag under a catalog prefix whose suffix names no boundary style, such as `Amazon Web Services - RDS` or `Self-hosted - Server`, marks a node that collapses (see [Collapsed nodes](#collapsed-nodes)).

## Collapsed nodes

- **What collapses.** A deployment node with a service tag of a listed provider style, and exactly one drawn child that is not itself a boundary, draws as that child. An untagged runtime node that is its only child collapses with it: `Cloud SQL > PostgreSQL 16 > Orders Database` draws as `Orders Database`.
- **What stays a boundary.** A node with a service tag and several drawn children stays a boundary in its catalog's fallback boundary style, with its service icon in the band.
- **The element** keeps its own name. Its description line names the nodes it stands for, outermost first, joined by a slash with a space on each side (`Amazon RDS / MySQL`). It keeps its own icon, else takes the innermost tagged node's icon. When a node it stands for has more than one instance, `×N` follows its name, from the outermost node with a count.
- **Relationships** that end at a collapsed node move to its element. One that would loop back to the same element drops.
- **Interaction.** The element keeps its own activation targets. A collapsed node offers none, as a boundary offers none.
- **Stored layout.** The element holds the coordinates. When a view stops collapsing a node, the element keeps its place and the boundary forms around it.

## AWS

Style `aws`, prefix `Amazon Web Services - `. Text and lines `#232F3E` on light and `#FFFFFF` on dark, after `aws-icons-for-plantuml`. No boundary fills, so a boundary shows the canvas in either scheme.

| Suffix                                                              | Look                           |
| ------------------------------------------------------------------- | ------------------------------ |
| `Cloud`                                                             | Solid border in the text color |
| `Region`                                                            | Dashed `#00A4A6`               |
| `Availability Zone` (ours)                                          | Dashed `#00A4A6`               |
| `VPC`, `Virtual private cloud VPC`, `VPC Virtual private cloud VPC` | Solid `#8C4FFF`                |
| `VPC subnet public`                                                 | Solid `#7AA116`                |
| `VPC subnet private`                                                | Solid `#00A4A6`                |
| `Auto Scaling`, `EC2 Auto Scaling`                                  | Dashed `#ED7100`               |

- **Fallback boundary style**: none. A node with a service tag and several children keeps a plain boundary, its name in the text color.
- **Collapses**: every other `Amazon Web Services - ` tag, such as `EC2`, `RDS` or `Elastic Load Balancing`.
- **Source**: the group styles of the AWS Architecture Icons and the AWS reference architecture diagrams. AWS's Structurizr themes spell the VPC and auto scaling groups differently from one version to the next, and none tags an availability zone.
- **Icons**: name the [hosted AWS theme](#hosted-aws-theme) for the AWS Architecture Icons of July 31, 2026, Bedrock included, or one of Structurizr's AWS themes.

## Google Cloud

Style `google-cloud`, prefixes `Google Cloud - ` and `Google Cloud Platform - `. Text and lines `#424242` on light and `#E0E0E0` on dark, boundary names `#757575` and `#BDBDBD`, edges `#4284F3`. Every boundary style is ours, since Google's Structurizr themes tag only services. Each zone is a pastel fill with no border; on dark, its Material 500 hue at 20% over the dark canvas.

| Suffix                              | Light fill                       | Dark hue  |
| ----------------------------------- | -------------------------------- | --------- |
| `Google Cloud`, `Project`           | `#F6F6F6`                        | `#9E9E9E` |
| `Account`                           | `#E8EAF6`                        | `#3F51B5` |
| `Region`                            | `#ECEFF1`                        | `#607D8B` |
| `Zone`                              | `#FFF3E0`                        | `#FF9800` |
| `VPC Network`, `Logical Grouping`   | `#E3F2FD`                        | `#2196F3` |
| `Subnetwork`                        | `#EDE7F6`                        | `#673AB7` |
| `Firewall`                          | `#FBE9E7`                        | `#FF5722` |
| `Kubernetes Cluster`                | `#FCE4EC`                        | `#E91E63` |
| `Pod`                               | `#E8F5E9`                        | `#4CAF50` |
| `Instance Group`                    | `#F9FBE7`                        | `#CDDC39` |
| `Replica Pool`                      | `#E0F7FA`                        | `#00BCD4` |
| `Infrastructure System`             | `#F3E5F5`                        | `#9C27B0` |
| `On-Premises`                       | `#EFEBE9`                        | `#795548` |
| `External SaaS Providers`           | `#FFEBEE`                        | `#F44336` |
| `External Data Sources`             | `#FFF8E1`                        | `#FFC107` |
| `External Infrastructure 1st Party` | `#E1F5FE`                        | `#03A9F4` |
| `External Infrastructure 3rd Party` | `#E0F2F1`                        | `#009688` |
| `Optional Component`                | No fill, dotted `#4284F3` border | None      |

- **Fallback boundary style**: the logical grouping, so a `Kubernetes Engine` node with several workloads reads as one.
- **Collapses**: every other `Google Cloud - ` or `Google Cloud Platform - ` tag, such as `Cloud SQL` or `Compute Engine`.
- **Source**: the zones of Google's "GCP icons and sample diagrams" kit, as draw.io's `mxgraph.gcp2` shapes carry them: filled rectangles with no border and a gray name at the top left. The kit has no VPC network zone, so it draws as a logical grouping.

## Microsoft Azure

Style `azure`, prefix `Microsoft Azure - `. Text and lines `#000000` on light and `#F2F2F2` on dark. A filled boundary style mixes its border's hue at 20% over the dark canvas on dark.

| Suffix                                                                         | Look                             |
| ------------------------------------------------------------------------------ | -------------------------------- |
| `Microsoft Azure` (ours)                                                       | Solid border in the text color   |
| `Management Groups`                                                            | Solid `#7F7F7F`                  |
| `Subscriptions`                                                                | Solid `#0078D4`                  |
| `Resource Groups`                                                              | Dotted `#A5A5A5`                 |
| `Region` (ours)                                                                | Solid `#BFBFBF`, fill `#F2F2F2`  |
| `Availability Zone` (ours)                                                     | Solid `#FFD965`, fill `#FAFAFA`  |
| `Virtual Networks`, `Virtual Networks (Classic)`, `Virtual Networks - Classic` | Dashed `#1490DF`                 |
| `Subnet` (ours before the 2023.01.24 theme)                                    | Dashed `#7F7F7F`, fill `#FFFFFF` |
| `Availability Sets`, `VM Scale Sets`                                           | Dashed `#0078D4`                 |
| `On-Premises` (ours)                                                           | Solid `#7F7F7F`, fill `#F2F2F2`  |

- **Fallback boundary style**: a pale blue panel, solid `#D8D8D8` with fill `#ECF3FB`, as an AKS cluster with several workloads draws.
- **Collapses**: every other `Microsoft Azure - ` tag, such as `App Services` or `SQL Database`.
- **Source**: Microsoft publishes no boundary catalog, so the colors follow three Azure Architecture Center diagrams: the hub-spoke topology, the baseline AKS cluster and the zone-redundant App Service baseline. Square corners throughout.

## Oracle Cloud Infrastructure

Style `oracle-cloud`, prefix `Oracle Cloud Infrastructure - `. Text and lines Bark `#312D2A` on light and Neutral 1 `#F5F4F2` on dark. On dark, a filled boundary style mixes Neutral 3 `#9E9892` over the dark canvas by its own amount, so the region, availability domains and fault domains stay apart. Location groups, the region, domains and other groups round their corners and center their names.

| Suffix                                                                                                                                                            | Look                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `Oracle Cloud` (ours), `Region` (ours), `OnPremises Data Center`, `Data Center`, `Customer DataCenter`, `Internet Cloud`, `Other Cloud Services`, `Private Cloud` | Solid Neutral 3, fill Neutral 1 `#F5F4F2` (15% on dark), rounded, centered |
| `Tenancy` (ours), `Compartments`                                                                                                                                  | Dashed Neutral 3, no fill                                                  |
| `Availability Domain` (ours)                                                                                                                                      | Solid Neutral 3, fill Neutral 2 `#DFDCD8` (30% on dark), rounded, centered |
| `Fault Domain` (ours)                                                                                                                                             | Solid Neutral 3, fill Air `#FCFBFA` (8% on dark), rounded, centered        |
| `VCN`, `Virtual Cloud Network`, `Subnet` (ours), `Public Subnet` (ours), `Private Subnet` (ours)                                                                  | Dashed Sienna `#AE562C`, name in Sienna (`#D9895F` on dark), no fill       |
| `Instance Pools`, `Autoscaling`, `AutoScale`                                                                                                                      | Dashed Neutral 3, fill Air (8% on dark), rounded, centered                 |

- **Fallback boundary style**: Oracle's other group, as an OKE cluster with several workloads draws.
- **Collapses**: every other `Oracle Cloud Infrastructure - ` tag, such as `Autonomous Database` or `Load Balancer`.
- **Source**: the style guide of Oracle's OCI architecture diagram toolkit and the draw.io files Oracle publishes with its reference architectures. Oracle's Structurizr themes spell the VCN and on-premises data centers more than one way.

## Kubernetes

Style `kubernetes`, prefix `Kubernetes - `. Text and lines `#000000` on light and `#FFFFFF` on dark. No boundary has a fill, and every corner is rounded.

| Suffix                                   | Look                             |
| ---------------------------------------- | -------------------------------- |
| `cluster` (ours)                         | Solid `#326CE5`, the logo's blue |
| `ns`                                     | Dashed in the text color         |
| `node`, `master`, `control-plane` (ours) | Solid `#9E9E9E`                  |

- **Fallback boundary style**: dashed `#326CE5`, as a deployment with two pods draws.
- **Collapses**: every other `Kubernetes - ` tag, such as `pod`, `deploy` or `svc`.
- **Source**: the usage example of the Kubernetes community icon set. The `kubernetes-v0.3` Structurizr theme tags `ns`, `node` and `master`, the control plane's earlier name.

## OpenShift

Style `openshift`, prefixes `OpenShift - ` and `Kubernetes - `, so a namespace, node or cluster tagged for Kubernetes draws the Red Hat way in an OpenShift view. Text `#595959` on light and `#D0D0D0` on dark, boundary names `#4C4C4C` and `#E0E0E0`, edges `#4C4C4C` and `#BDBDBD`. Square corners. Every `OpenShift - ` suffix is ours, since no Structurizr theme covers OpenShift. On dark, Red Hat's hues mix over the dark canvas.

| Suffix                                    | Look                                                            |
| ----------------------------------------- | --------------------------------------------------------------- |
| `Cluster`, `cluster`                      | The gray platform box, fill `#E6E6E6` with no border of its own |
| `Control Plane`                           | White, with no border of its own                                |
| `Zone`, `node`, `master`, `control-plane` | `#4CB6D6` at a tenth over white, its border at a fifth          |
| `Project`, `ns`                           | Solid `#1D4174` (`#5B84C4` on dark), no fill                    |
| `Cloud`, `Data Center`                    | Solid `#AAAAAA` (`#6A6A6A` on dark), no fill                    |
| `Physical`                                | Solid `#CFCFCF` (`#4A4A4A` on dark), no fill                    |
| `Virtualized`                             | Dashed `#CFCFCF` (`#4A4A4A` on dark), no fill                   |

- **Fallback boundary style**: the zone.
- **Collapses**: every other `OpenShift - ` or `Kubernetes - ` tag, such as `OpenShift - Route`, `OpenShift - Build Config` or `Kubernetes - pod`.
- **Source**: the Schematic library of the Red Hat Portfolio Architecture Center and its published example diagrams. Red Hat has no convention for projects; one example borders a project in `#1D4174`, which this follows.

## Self-hosted

Style `self-hosted`, prefix `Self-hosted - `. Text and lines `#232F3E` on light and `#E6E6E6` on dark. Every suffix is ours, since no Structurizr theme covers self-hosted infrastructure, and an untagged node whose technology names a kind, such as `DMZ` or `Rack`, needs no tag.

| Suffix                                                          | Look                                     |
| --------------------------------------------------------------- | ---------------------------------------- |
| `Data Center`, `Office`, `Server Room`                          | Solid `#7D8998`, no fill                 |
| `Network Zone`, `DMZ`, `Internal Network`, `Management Network` | Dashed `#7D8998`, no fill                |
| `Rack`, `Cluster`                                               | Solid `#ADB5BD`, fill `#F1F3F5`, rounded |

- **Fallback boundary style**: a server or virtual machine with several things on it, solid `#ADB5BD` with fill `#F8F9FA`, rounded.
- **Collapses**: every other `Self-hosted - ` tag, such as `Server` and `Virtual Machine`.
- **Source**: sites follow the corporate data center group of the AWS Architecture Icons, and network zones its generic group. Racks and servers follow the neutral clusters of mingrammer `diagrams`.

## Hosted themes for OpenShift and self-hosted

Structurizr publishes no theme for OpenShift or self-hosted infrastructure, so Renderizr hosts two at each release tag. Name them by URL, after any other theme, with the tag of the release you want:

<!-- Every release tag on this page is an example, written once. Leave them as they are on every release. -->

```structurizr
theme https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/openshift.json
theme https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/self-hosted.json
```

| Theme                                                                                             | Tags and icons                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`openshift.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/openshift.json)     | `OpenShift - ` `Build Config` (the build wrench), `Cluster`, `Image Stream` (the container image), `Operator` and `Route`, with Red Hat's icons from `@rhds/icons` under CC-BY-4.0. It carries no OpenShift logo, a Red Hat trademark                                   |
| [`self-hosted.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/self-hosted.json) | `Self-hosted - ` `Data Center` and `Office` (`building`), `Firewall` (`wall`), `Load Balancer` (`load-balancer`), `Router` (`router`), `Server` (`server`), `Storage` (`stack-2`), `Switch` (`network`) and `Virtual Machine` (`server-2`), with Tabler Icons under MIT |

- Each theme holds its icons as inline SVGs, so the build reads the package's copy of the theme and needs no network, as for every [hosted theme](../architecture/docs/02-usage.md#hosted-themes).
- The Tabler icons draw in `currentColor`, so they take the element's text color in both schemes. Red Hat's draw in black, so on the dark scheme they sit on a light tile.
- `Server` and `Virtual Machine` are service tags: a server or virtual machine that runs one thing collapses into it.
- The themes set icons only. The boundary styles come from the provider style, so a view without `renderizr.style` draws these icons on ordinary boxes and boundaries.

## Hosted AWS theme

Structurizr's AWS themes end at `amazon-web-services-2023.01.31`, which predates every service AWS has added since, such as Amazon Bedrock, so Renderizr hosts one built from the AWS Architecture Icons of July 31, 2026. Name it by URL in place of Structurizr's AWS theme, with the tag of a release that carries it:

<!-- Every release tag on this page is an example, written once. Leave them as they are on every release. -->

```structurizr
theme https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.6.0/themes/aws-2026-07-31.json
```

- **Same tags.** The theme keeps the `Amazon Web Services - ` tags of Structurizr's 2020.04.30, 2022.04.30 and 2023.01.31 AWS themes, so a workspace switches theme URLs and keeps its tags. A tag whose service AWS renamed takes the renamed service's icon: `QuickSight` draws Amazon Quick, `Elasticsearch Service` draws Amazon OpenSearch Service.
- **New services.** Each icon Structurizr's themes lack takes a tag the way the 2023.01.31 theme names one: `Amazon Web Services - Bedrock`, `Amazon Web Services - Bedrock AgentCore`.
- **Retired services.** A Structurizr tag whose service AWS dropped from the icons, such as `OpsWorks` or an EC2 instance type, gets no icon. Name Structurizr's theme before this one to keep those icons: this theme restyles every tag both style.
- **Icons only.** Each style sets an icon as an inline SVG, so the build needs no network. AWS's resource icons drawn in black also carry a `colorScheme: "Dark"` icon in white. The boundary styles come from the provider style, so a view without `renderizr.style` draws these icons on ordinary boxes and boundaries.
- **Weight.** The theme holds every AWS icon, so it makes each page whose workspace names it several times heavier.
- **One file per icon release.** A later AWS release ships as a theme file with its own date, so a redrawn icon restyles no workspace.
- **Source.** `pnpm themes:aws <unzipped-package> <release-date>` rebuilds it from a downloaded [AWS Architecture Icons](https://aws.amazon.com/architecture/icons/) package. `THIRD-PARTY-NOTICES.md` records the terms.
