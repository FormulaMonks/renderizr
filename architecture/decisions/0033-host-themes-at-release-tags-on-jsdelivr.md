# 33. Host themes at release tags on jsDelivr

Date: 2026-12-15

## Status

Accepted

Referenced by [34. Draw deployment views in provider styles](0034-draw-deployment-views-in-provider-styles.md).

Referenced by [35. Host an AWS theme built from the AWS Architecture Icons](0035-host-an-aws-theme-built-from-the-aws-architecture-icons.md).

## Context

Renderizr's own workspace, and every workspace Scaffoldizr generates, name three Structurizr themes on Scaffoldizr's GitHub Pages site: a copy of Structurizr's default theme, a shapes theme and a status theme. Each Scaffoldizr release redeploys that site, so a change to a theme lands at the same URL and restyles every workspace that names it.

Renderizr folds a theme into the page at build time, so a rendered site keeps the styles it read. Structurizr fetches each theme URL every time it opens the workspace, so its diagrams change with no edit to the workspace. The themes describe how diagrams look, which is Renderizr's concern, and we want to add colors to them.

A theme has to stay addressed by a URL, so the DSL still opens in Structurizr. Renderizr ships no package to a registry: the GitHub Release is the whole distribution channel, and people run it with `npx github:FormulaMonks/renderizr`. jsDelivr serves any file of a public GitHub repository at a tag, and caches a tagged file for good.

## Decision

Commit the themes to `themes/` and publish each at a release tag on jsDelivr.

- **Ship the themes in the package.** `themes/default.json`, `themes/shapes.json` and `themes/status.json` live in the repository, with color themes (`red.json`, `yellow.json`, `green.json`, `purple.json`, `orange.json`, `magenta.json` and `gray.json`) that recolor the default theme's C4 tags, and `package.json`'s `files` carries the folder. `default.json` copies Structurizr's default theme under its Apache-2.0 license, `shapes.json`, `status.json`, `red.json`, `yellow.json` and `green.json` adapt Scaffoldizr's themes under its MIT license, and `NOTICE` and `THIRD-PARTY-NOTICES.md` record both.
- **Address a theme by its release tag.** A workspace names `https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v<version>/themes/<name>.json`. A release tag never moves, so Structurizr draws the workspace the same way until its author names a later tag. The first release that carries `themes/` is the first tag that serves them.
- **Only add to a theme.** A release may add element and relationship tags to a theme, or add a theme file. A change that restyles or removes a tag a theme already styles ships as a theme file with a name of its own, and the published file stays as it is.
- **Read the package's copy in the build.** The CLI recognizes a theme URL of this repository on jsDelivr at any release tag, and reads the copy in its own package, with no network. Since themes only grow, that copy styles every element and relationship tag an earlier release's copy styles, the same way. A branch, a version range or a theme name the package does not ship downloads like any other theme.
- **Name the hosted themes in Renderizr's own workspace.** `architecture/workspace.dsl` names them at the release tag its `VERSION` constant sets. release-please bumps the constant on each release pull request, and `release.yml` carries it into `architecture/workspace.json` with `pnpm architecture:themes`, since Structurizr writes the resolved URLs there. A theme URL in the documentation is an example, and keeps the release it names. `test/__fixtures__/renderizr-themes.json` draws every status the status theme styles and every shape the shapes theme draws, and `test/__fixtures__/color-themes/` holds a workspace on each color theme.

## Consequences

- A rendered site and Structurizr draw a workspace that names a hosted theme the same way, and a later Renderizr release restyles neither.
- A build that names only hosted themes and no remote icon needs no network for its styles.
- A workspace that names an earlier release tag and uses an element tag a later release styles gets that style in Renderizr and none in Structurizr, until its author names the later release tag.
- A restyle costs a theme file of its own and another URL in each workspace that wants it.
- The hosted themes depend on jsDelivr staying up and serving GitHub tags. Renderizr's own builds do not, since they read the package's copy.
- Scaffoldizr needs a release that writes these URLs, and its own copies stay up for the workspaces that already name them.

## Alternatives considered

- A versioned path on Renderizr's Pages site, such as `themes/v1/status.json`. The URL belongs to the project, but `pages.yml` replaces the whole site on each release, so every build would have to copy every published version back in.
- The npm CDN at `cdn.jsdelivr.net/npm/renderizr@3/…`. Renderizr publishes no package to npm.
- A ref that moves, such as `@main` or the range `@v3`. jsDelivr caches it for hours or days and serves different files over time, which brings back the restyling under a fixed URL.
- Keeping the themes on Scaffoldizr's site. Each Scaffoldizr release keeps restyling every workspace that names them.

## Reference links

- [jsDelivr: GitHub](https://www.jsdelivr.com/documentation#id-github)
- [Structurizr themes](https://github.com/structurizr/themes)
