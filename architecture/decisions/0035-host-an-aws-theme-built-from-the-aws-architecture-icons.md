# 35. Host an AWS theme built from the AWS Architecture Icons

Date: 2026-12-17

## Status

Accepted

Amends [34. Draw deployment views in provider styles](0034-draw-deployment-views-in-provider-styles.md): a hosted theme for AWS, though Structurizr publishes some.

References [33. Host themes at release tags on jsDelivr](0033-host-themes-at-release-tags-on-jsdelivr.md): each AWS icon release ships as a theme file of its own.

## Context

The `aws` provider style draws an element with the icon a theme gives its `Amazon Web Services - ` tag. Structurizr's AWS themes end at `amazon-web-services-2023.01.31`, which predates every service AWS has added since, such as Amazon Bedrock, so those elements draw the fallback icon. Its host, `static.structurizr.com`, no longer resolves either; the themes remain on GitHub.

AWS publishes the AWS Architecture Icons a few times a year, as SVG and PNG files in a zip. Its page lets customers and partners use them to create architecture diagrams and gives no other license. Structurizr's themes and AWS's own `aws-icons-for-plantuml` redistribute them.

## Decision

Host an AWS theme with every icon of an AWS Architecture Icons release, built by a script and committed.

- **One file per icon release.** The theme is `themes/aws-<release date>.json`, starting with `aws-2026-07-31.json`. A later release ships as a new file, since a redrawn icon restyles a tag and [33. Host themes at release tags on jsDelivr](0033-host-themes-at-release-tags-on-jsdelivr.md) lets a published theme only grow.
- **Structurizr's tags.** The theme keeps every `Amazon Web Services - ` tag of Structurizr's 2020.04.30, 2022.04.30 and 2023.01.31 AWS themes whose service still has an icon, so a workspace switches theme URLs and keeps its tags. A table maps the tags of services AWS renamed to their icon. Each icon those themes lack takes a tag the way the 2023.01.31 theme names one: `Amazon Web Services - Bedrock`.
- **Icons only, unmodified.** Each style sets an icon, as the OpenShift and self-hosted themes do, and the provider style keeps the boundary styles. Each SVG keeps AWS's bytes and is only encoded as a data URI. A dark variant AWS ships becomes a `colorScheme: "Dark"` style. The theme leaves out the AWS logo, a trademark.
- **Built by a script.** `pnpm themes:aws <unzipped package> <release date>` reads the zip a maintainer downloads and Structurizr's themes at a pinned commit, and writes the file. The package leaves the script out.

## Consequences

- An element tagged for a service AWS added since January 2023 draws its icon in Renderizr and in Structurizr, at a release tag that carries the theme.
- A tag whose service AWS dropped from the icons, such as an EC2 instance type, gets no icon from this theme. A workspace that needs one names Structurizr's theme before this one.
- The theme carries every icon, so a page whose workspace names it grows several times over. The build folds in every style of a theme, used or not.
- Each icon release adds a generated file to the repository and the package, larger than every other hosted theme together.
- Redistribution rests on AWS's grant to use the icons in architecture diagrams. If AWS narrows it, the theme stops at its last file.

## Alternatives considered

- **Minify each icon**, as the OpenShift theme does. It would shrink the file, but AWS gives no license to modify the icons, and `aws-icons-for-plantuml` ships them under CC BY-ND 2.0, which allows no derivatives.
- **Keep only the icons Structurizr's tags name, plus the new services.** It saves little, and a later workspace would miss the icons in between.
- **Rebuild `aws.json` in place each release.** It restyles every workspace that names it, which [33. Host themes at release tags on jsDelivr](0033-host-themes-at-release-tags-on-jsdelivr.md) rules out.
- **Point workspaces at Structurizr's themes on GitHub.** They resolve, but they still lack every service since January 2023.

## Reference links

- [AWS Architecture Icons](https://aws.amazon.com/architecture/icons/)
- [awslabs/aws-icons-for-plantuml](https://github.com/awslabs/aws-icons-for-plantuml)
- [structurizr/themes](https://github.com/structurizr/themes)
