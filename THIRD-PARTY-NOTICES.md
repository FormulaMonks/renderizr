# Third-party notices

Renderizr itself is MIT-licensed (see [`LICENSE`](LICENSE)), and that license covers only the code written for this project. It does not cover the third-party code Renderizr bundles, or the parts of Renderizr derived from Structurizr's Apache-2.0 code (the model layer in `src/model/`). `LICENSE` says nothing about any of that on purpose: GitHub identifies a project's license by matching that file against a known template, and a single extra sentence in it makes the repository read as "Other" rather than MIT. This file is where the rest belongs. It lists every component Renderizr bundles and inlines, with its version, its license, its copyright line as it appears on disk, and whether it ends up inside the pages Renderizr renders or only runs while the build runs.

Last verified: **2026-10-05**, against the working tree at that date. Every copyright line below was copied from a file on disk in `node_modules/` or from the Structurizr source the model layer derives from; none of it is inferred from a package name. For all but one, that file is the component's own `LICENSE`. The exception:

- **Structurizr**: the repository's `LICENSE` (reproduced at `licenses/Apache-2.0.txt`) is the stock Apache-2.0 boilerplate and still carries the unfilled `Copyright [yyyy] [name of copyright owner]` placeholder at line 189, so it names nobody. `Structurizr` is taken from the `<organization>` element of the repository's `pom.xml`.

---

## Read this first

Four things a reader needs to know before trusting the list. **None of them is a license incompatibility**: nothing in this tree conflicts with anything else in it, or with Renderizr's MIT license, and no copyleft component remains in the output. Two of them are obligations that are easy to miss, one is a limit on what this project can promise, and one is about what the published package carries.

### 1. The build strips every license header. This file is the notice.

Renderizr bundles through Rolldown and minifies through esbuild with no legal-comment preservation configured. Verified by building the Big Bank plc example and searching the output: **no license banner or copyright line of any component listed below survives**.

The practical consequence: **a Renderizr-generated page, distributed on its own, does not carry the copyright and permission notices that MIT, ISC, BSD-2-Clause and BSD-3-Clause require.** Handing someone the HTML file and nothing else is a compliance gap, not a technicality.

The fix is attribution that reaches the reader of the page rather than only the reader of this repository. [`docs/licensing.md`](https://github.com/FormulaMonks/renderizr/blob/main/docs/licensing.md) describes the routes, from the zero-effort one (ship `NOTICE` next to the output) to the thorough one (a colophon inside the page). That one link is absolute rather than repo-relative on purpose: `docs/` is not in `package.json`'s `files` array, so it is the one document referenced here that an installed copy of this package does not contain. See [finding 4](#4-the-release-tarball-carries-the-notices-the-page-they-link-to-is-not-in-it).

### 2. The model layer is a derivative of Structurizr's Apache-2.0 code

`src/model/` ports Structurizr's workspace model, finders and style resolution to TypeScript. Each ported file carries an Apache-2.0 header that names the upstream files it came from and states that Renderizr modified it, as section 4(b) requires, and the Apache-2.0 text travels with the package at `licenses/Apache-2.0.txt`, as section 4(a) requires. The port ships, minified, inside every rendered page, so Structurizr appears in the table below as "portions derived from" rather than as a bundled component. Structurizr ships no NOTICE file, so nothing is owed under section 4(d).

### 3. Fonts embedded with `--font` are outside Renderizr's knowledge

`--font <family>` makes `scripts/assets.js` fetch a family from Google Fonts at build time and inline the woff2 files as data URIs. Renderizr never reads that family's license and cannot: Google Fonts hosts families under SIL OFL 1.1, Apache License 2.0 and the Ubuntu Font License, and the API does not return the license with the CSS.

**The font embedded in your output is your attribution obligation, not Renderizr's.** Check the family's license at fonts.google.com before shipping. OFL 1.1 in particular forbids selling the font on its own and requires the Reserved Font Name to be respected. Neither is a problem for an embedded subset in a web page, but the copyright notice still has to be reproduced somewhere the recipient can find it.

Builds run without `--font` embed no font at all and use the system stack.

### 4. The release tarball carries the notices; the page they link to is not in it

The source tarball attached to each GitHub Release **does** contain this file. It is built with `npm pack`, which honors the `files` array. Verified with `npm pack --dry-run` against the current `package.json`: 99 files, of which the four that matter here are all present:

```
LICENSE
NOTICE
THIRD-PARTY-NOTICES.md
licenses/Apache-2.0.txt
```

`LICENSE` is there because npm always includes it; the other three because `NOTICE`, `THIRD-PARTY-NOTICES.md` and `licenses` are named in `package.json`'s `files` array. So a consumer who installs `@formula-monks/renderizr` from a registry gets the Apache-2.0, MIT, ISC and BSD notices for everything the tool bundles, without cloning anything. Reproduce it with:

```bash
npm pack --dry-run --json |
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
    const f=JSON.parse(s)[0].files.map(x=>x.path);
    for (const n of ["LICENSE","NOTICE","THIRD-PARTY-NOTICES.md","licenses/Apache-2.0.txt"])
      console.log(f.includes(n) ? "in   " + n : "OUT  " + n);
  })'
```

**The one real residue is `docs/`.** It is not in the `files` array, so `docs/licensing.md` is not in the tarball, and a repo-relative link to it from [finding 1](#1-the-build-strips-every-license-header-this-file-is-the-notice) above would resolve to nothing inside an installed package. That link is therefore written as an absolute URL to the copy on GitHub, which is readable from anywhere. If `docs` is later added to `files`, the absolute link keeps working and can be turned back into a relative one at leisure.

This file's own obligations do not depend on that: everything a redistributor is required to reproduce is _in this file_, not behind the link. `docs/licensing.md` explains how to route attribution into rendered output, which is guidance rather than a notice.

---

## How this list was produced

Not from `package.json`. The runtime dependency block there is a poor guide to what ships: React Flow pulls in `@xyflow/system`, `zustand`, `classcat` and eight `d3-*` modules that `package.json` never names, and zustand pulls in `use-sync-external-store`.

The list of components that reach the bundle was taken from the bundler itself, by running the real `--single-file` build of the Big Bank plc example with a plugin that records the `node_modules` package of every module the bundler parses, and of every `?raw` import it loads:

```js
cfg.plugins.push({
    name: "scan",
    moduleParsed(info) {
        /* record info.id when it is under node_modules */
    },
    load(id) {
        /* record ?raw imports under node_modules too */
    },
});
```

That produced exactly the eighteen npm packages in the table below. Everything else in `node_modules` (a few hundred transitive build dependencies) never enters the output.

To re-verify after a dependency change, repeat that scan and diff it against this table.

---

## Ships in the rendered output

Everything in this section is present, minified, inside every `index.html` Renderizr writes, in both the multi-file and the `--single-file` build. Versions are the resolved versions actually bundled, not the ranges declared.

| Component                                                                                          | Version                                                                                                         | License      | Copyright line as shipped                                                      |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------ |
| [Structurizr](https://github.com/structurizr/structurizr) (portions derived from, in `src/model/`) | ported from `structurizr-workspace.js`, `structurizr-ui.js`, `structurizr-util.js` and `structurizr-diagram.js` | Apache-2.0   | Structurizr; no per-file header; repository `LICENSE` and `pom.xml`            |
| [Preact](https://github.com/preactjs/preact) (`preact`, with `preact/compat`)                      | 11.1.1                                                                                                          | MIT          | Copyright (c) 2015-present Jason Miller                                        |
| [use-sync-external-store](https://github.com/facebook/react)                                       | 1.7.0                                                                                                           | MIT          | Copyright (c) Meta Platforms, Inc. and affiliates.                             |
| [@xyflow/react](https://github.com/xyflow/xyflow) (React Flow)                                     | 12.12.0                                                                                                         | MIT          | Copyright (c) 2019-2025 webkid GmbH                                            |
| [@xyflow/system](https://github.com/xyflow/xyflow)                                                 | 0.0.83                                                                                                          | MIT          | Copyright (c) 2019-2025 webkid GmbH                                            |
| [zustand](https://github.com/pmndrs/zustand)                                                       | 4.5.7                                                                                                           | MIT          | Copyright (c) 2019 Paul Henschel                                               |
| [classcat](https://github.com/jorgebucaran/classcat)                                               | 5.0.5                                                                                                           | MIT          | Copyright © Jorge Bucaran <<https://jorgebucaran.com>>                         |
| [d3-color](https://github.com/d3/d3-color)                                                         | 3.1.0                                                                                                           | ISC          | Copyright 2010-2022 Mike Bostock                                               |
| [d3-dispatch](https://github.com/d3/d3-dispatch)                                                   | 3.0.1                                                                                                           | ISC          | Copyright 2010-2021 Mike Bostock                                               |
| [d3-drag](https://github.com/d3/d3-drag)                                                           | 3.0.0                                                                                                           | ISC          | Copyright 2010-2021 Mike Bostock                                               |
| [d3-ease](https://github.com/d3/d3-ease)                                                           | 3.0.1                                                                                                           | BSD-3-Clause | Copyright 2010-2021 Mike Bostock; Copyright 2001 Robert Penner                 |
| [d3-interpolate](https://github.com/d3/d3-interpolate)                                             | 3.0.1                                                                                                           | ISC          | Copyright 2010-2021 Mike Bostock                                               |
| [d3-selection](https://github.com/d3/d3-selection)                                                 | 3.0.0                                                                                                           | ISC          | Copyright 2010-2021 Mike Bostock                                               |
| [d3-timer](https://github.com/d3/d3-timer)                                                         | 3.0.1                                                                                                           | ISC          | Copyright 2010-2021 Mike Bostock                                               |
| [d3-transition](https://github.com/d3/d3-transition)                                               | 3.0.1                                                                                                           | ISC          | Copyright 2010-2021 Mike Bostock                                               |
| [d3-zoom](https://github.com/d3/d3-zoom)                                                           | 3.0.0                                                                                                           | ISC          | Copyright 2010-2021 Mike Bostock                                               |
| [@dagrejs/dagre](https://github.com/dagrejs/dagre)                                                 | 3.1.1                                                                                                           | MIT          | Copyright (c) 2012-2014 Chris Pettitt                                          |
| [@dagrejs/graphlib](https://github.com/dagrejs/graphlib)                                           | 4.0.5                                                                                                           | MIT          | Copyright (c) 2012-2014 Chris Pettitt                                          |
| [Bootstrap Icons](https://github.com/twbs/icons) (`bootstrap-icons`)                               | 1.13.2, 57 icons                                                                                                | MIT          | Copyright (c) 2019-2024 The Bootstrap Authors                                  |
| [Tabler Icons](https://github.com/tabler/tabler-icons) (`@tabler/icons`)                           | 3.59.0, 5 outline icons                                                                                         | MIT          | Copyright (c) 2020-2026 Paweł Kuna                                             |
| [history](https://github.com/remix-run/history)                                                    | 5.3.0                                                                                                           | MIT          | Copyright (c) React Training 2016-2020; Copyright (c) Remix Software 2020-2021 |
| [Temml](https://github.com/ronkok/Temml) (`Temml-Local.css` and `Temml.woff2`)                     | 0.14.0                                                                                                          | MIT          | Copyright (c) 2020 Ron Kok                                                     |

### Details worth having

**Structurizr (portions derived from)**: `src/model/` is a typed port of the workspace model, the finders and the style resolution in four files of `structurizr-application/src/main/resources/static/static/js/` in [structurizr/structurizr](https://github.com/structurizr/structurizr). Each ported file names the upstream files it came from in its header. Renderizr **modified** that code, stated here as Apache-2.0 section 4(b) requires: it ported it to typed TypeScript, made it side-effect free and took the color scheme as an input to style resolution; at build time, esbuild minifies it and `scripts/escapes.js` rewrites escape sequences in the bundle that a Claude artifact upload rejects. The upstream repository contains **no NOTICE file**, so nothing is owed under section 4(d). Renderizr no longer ships any of Structurizr's code verbatim. `submodules/structurizr` stays as a checkout of the upstream repository for the acceptance fixtures only.

**Preact and React Flow**: React Flow (`@xyflow/react`) draws every diagram inside a root that Preact renders through `preact/compat`, which the build puts in place of React and React DOM. `@xyflow/system` is React Flow's framework-independent core, `zustand` holds its store, `classcat` builds its class names, and the eight `d3-*` modules handle panning, zooming, dragging and the transitions between viewports. zustand brings `use-sync-external-store`. React Flow's "React Flow" attribution badge is turned off; the footer of every page credits React Flow by name instead.

**dagre / graphlib**: imported by `src/engine/layout/automatic.ts` for automatic layout, at the exact version of dagre `package.json` pins. Dagre's build bundles graphlib, at the version Dagre depends on. `src/engine/layout/dagre-order.ts` also ports the pieces of Dagre's ordering step that `automatic.ts` runs itself, and carries Dagre's MIT notice in its header.

**Bootstrap Icons**: the SVGs the page imports from the `bootstrap-icons` package by Vite's `?raw` imports, so the SVG markup is embedded directly in the JavaScript, and the five alert icons the build writes into the documentation it renders (`scripts/documentation/alerts.js`), so they ride in the workspace payload of a workspace whose documentation holds an alert. Every file carries the `class="bi bi-<name>"` marker.

**Tabler Icons**: one entry covers every Tabler icon Renderizr ships. The page bundles five outline icons (`user`, `box`, `container`, `puzzle` and `server`) that `src/engine/react-flow/fallback-icons.ts` carries as SVG markup, which an element of a view with a provider style draws when no style gives it an icon; each keeps the `class="icon icon-tabler icons-tabler-outline icon-tabler-<name>"` marker and draws in `currentColor`. `themes/self-hosted.json` carries eight more from the same release (`building`, `wall`, `load-balancer`, `router`, `server`, `stack-2`, `network` and `server-2`), which ship only in a page whose workspace names that theme. The copyright line comes from the package's `LICENSE`.

**history**: `history/hash` only. Its optional `@babel/runtime` dependency is not pulled into the bundle.

**Temml**: its stylesheet, `temml/dist/Temml-Local.css`, and the font it loads, `Temml.woff2`, ride in the documentation runtime (`src/components/math-stylesheet.ts`), so a render with no documentation or decisions leaves them out. The stylesheet keeps Temml's header comment, which says `Temml.woff2` is a clone of KaTeX's Script font with its code points moved; it ships as part of the `temml` package, under Temml's MIT license. Temml itself writes the MathML in the build and is listed under build-time below.

---

## Ships in a page that names a hosted theme

The package carries thirteen hosted themes in `themes/`, and a build folds a theme's styles into the page of each workspace that names it. `purple.json`, `orange.json`, `magenta.json` and `gray.json` are Renderizr's own. `openshift.json`, `self-hosted.json` and `aws-2026-07-31.json` are Renderizr's own too, and carry the icons listed under [Icon sets](#icon-sets). `default.json` copies a Structurizr theme, and five adapt Scaffoldizr's:

| Component                                                                                                                                                                    | Version                                                                                                                                                | License    | Copyright line as shipped                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------- |
| [Structurizr default theme](https://github.com/structurizr/themes) (`themes/default.json`)                                                                                   | `default/theme.json`, with its name and description changed                                                                                            | Apache-2.0 | Copyright 2022 Structurizr Limited                            |
| [Scaffoldizr themes](https://github.com/FormulaMonks/scaffoldizr) (`themes/shapes.json`, `themes/status.json`, `themes/red.json`, `themes/yellow.json`, `themes/green.json`) | `scaffoldizr-shapes.json`, `scaffoldizr-status.json`, `scaffoldizr-red.json`, `scaffoldizr-yellow.json` and `scaffoldizr-green.json` in `docs/assets/` | MIT        | Copyright (c) 2024-2025 Andrés Zorro <andres.zorro@monks.com> |

The copyright line comes from the license section of the README of [structurizr/themes](https://github.com/structurizr/themes), which licenses every `theme.json` in that repository under Apache-2.0. Renderizr **modified** the file, as section 4(b) requires stating: `themes/default.json` keeps every style as published and changes the theme's name and description, which names the source. The repository ships no NOTICE file, so nothing is owed under section 4(d).

The Scaffoldizr copyright line comes from that repository's `LICENSE`. `shapes.json` and `status.json` keep Scaffoldizr's styles and change each theme's name and description. `red.json`, `yellow.json` and `green.json` keep Scaffoldizr's fills, switch to black text where white text reads under 4.5:1, and add boundary styles for each color scheme.

## Icon sets

The hosted provider themes carry their icons inline. The Tabler Icons in `themes/self-hosted.json` come from the same release as the bundled fallback icons, so the [Tabler Icons entry above](#ships-in-the-rendered-output) covers them. The OpenShift and AWS themes' icons come from these sets:

| Component                                                                                               | Version       | License                   | Copyright line as shipped                     |
| ------------------------------------------------------------------------------------------------------- | ------------- | ------------------------- | --------------------------------------------- |
| [Red Hat icons](https://github.com/RedHat-UX/red-hat-icons) (`@rhds/icons`, in `themes/openshift.json`) | 2.3.1         | CC-BY-4.0                 | © Red Hat, Inc. CC-BY-4.0 licensed            |
| [AWS Architecture Icons](https://aws.amazon.com/architecture/icons/) (in `themes/aws-2026-07-31.json`)  | July 31, 2026 | AWS's terms for the icons | © Amazon Web Services, Inc. or its affiliates |

**Red Hat icons**: `themes/openshift.json` carries `ui/build`, `standard/cluster`, `standard/container-image`, `standard/operator` and `ui/route`. Each SVG file in the package opens with the comment quoted as its copyright line, which licenses the artwork under [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/); the package's own `LICENSE` puts its code under MIT, `Copyright 2022 Red Hat, Inc.`. Renderizr **modified** the icons, as CC-BY-4.0 asks to be indicated: the theme holds each one minified, without that comment, as a data URI. The theme's description credits Red Hat and names the license. The themes carry no Red Hat or OpenShift logo, since Red Hat's trademarks fall outside that license.

**AWS Architecture Icons**: `themes/aws-2026-07-31.json` carries 852 icons from the package AWS published on July 31, 2026: each service icon at 64, each resource icon at 48 with its dark variant where AWS ships one, each category icon and each group icon. AWS's page lets customers and partners use the icons to create architecture diagrams, which is what the theme does, and publishes no other license for them. Renderizr keeps each SVG file **unmodified** and only encodes it as a data URI. The theme leaves out the AWS logo, since AWS's trademarks fall outside that grant. `pnpm themes:aws` rebuilds the theme from an unzipped package. It takes the tag names from Structurizr's three AWS themes, which are Apache-2.0, and adds a tag for each icon they lack.

## Build-time only

These run on the machine performing the build. None of their code appears in the rendered output, so none of them creates an attribution obligation for anyone distributing a Renderizr-generated page. They are listed because distributing this _repository_ distributes the manifest that pulls them in.

| Component                                                                                            | Version | License           | Copyright line                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------- | ------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Vite](https://github.com/vitejs/vite)                                                               | 8.3.6   | MIT               | Copyright (c) 2019-present, VoidZero Inc. and Vite contributors                                                                                     |
| [Rolldown](https://github.com/rolldown/rolldown)                                                     | 1.2.16  | MIT               | Copyright (c) 2024-present VoidZero Inc. & Contributors                                                                                             |
| [esbuild](https://github.com/evanw/esbuild)                                                          | 0.28.2  | MIT               | Copyright (c) 2020 Evan Wallace                                                                                                                     |
| [TypeScript](https://github.com/microsoft/TypeScript)                                                | 5.9.3   | Apache-2.0        | Microsoft Corporation                                                                                                                               |
| [Biome](https://github.com/biomejs/biome)                                                            | 1.9.4   | MIT OR Apache-2.0 | Copyright (c) 2023 Biome Developers and Contributors                                                                                                |
| [@commitlint/cli](https://github.com/conventional-changelog/commitlint)                              | 20.5.3  | MIT               | Mario Nebl                                                                                                                                          |
| [@commitlint/config-conventional](https://github.com/conventional-changelog/commitlint)              | 20.5.3  | MIT               | Mario Nebl                                                                                                                                          |
| [czg](https://github.com/Zhengqbbb/cz-git)                                                           | 1.14.0  | MIT               | Zhengqbbb                                                                                                                                           |
| [husky](https://github.com/typicode/husky)                                                           | 9.1.7   | MIT               | typicode                                                                                                                                            |
| [lint-staged](https://github.com/lint-staged/lint-staged)                                            | 16.4.0  | MIT               | Andrey Okonetchnikov                                                                                                                                |
| [fast-check](https://github.com/dubzzz/fast-check)                                                   | 4.10.2  | MIT               | Copyright (c) 2017 Nicolas DUBIEN                                                                                                                   |
| [pngjs](https://github.com/pngjs/pngjs)                                                              | 7.0.0   | MIT               | Copyright (c) 2015 Luke Page & Original Contributors; Copyright (c) 2012 Kuba Niegowski                                                             |
| [@types/markdown-it](https://github.com/DefinitelyTyped/DefinitelyTyped)                             | 14.2.0  | MIT               | DefinitelyTyped contributors                                                                                                                        |
| [@types/node](https://github.com/DefinitelyTyped/DefinitelyTyped)                                    | 22.20.5 | MIT               | DefinitelyTyped contributors                                                                                                                        |
| [@types/react](https://github.com/DefinitelyTyped/DefinitelyTyped)                                   | 19.3.0  | MIT               | DefinitelyTyped contributors                                                                                                                        |
| [@types/react-dom](https://github.com/DefinitelyTyped/DefinitelyTyped)                               | 19.3.0  | MIT               | DefinitelyTyped contributors                                                                                                                        |
| [Mermaid](https://github.com/mermaid-js/mermaid) (portions bundled into `scripts/mermaid/parser.js`) | 12.2.0  | MIT               | Copyright (c) 2014 - 2022 Knut Sveidqvist                                                                                                           |
| [js-yaml](https://github.com/nodeca/js-yaml) (bundled into `scripts/mermaid/parser.js`)              | 5.4.3   | MIT               | Copyright (C) 2011-2015 by Vitaly Puzrin                                                                                                            |
| [khroma](https://github.com/fabiospampinato/khroma) (bundled into `scripts/mermaid/parser.js`)       | 2.1.0   | MIT               | Copyright (c) 2019-present Fabio Spampinato, Andrew Maney                                                                                           |
| [highlight.js](https://github.com/highlightjs/highlight.js)                                          | 11.12.0 | BSD-3-Clause      | Copyright (c) 2006, Ivan Sagalaev. All rights reserved.                                                                                             |
| [markdown-it](https://github.com/markdown-it/markdown-it)                                            | 14.3.2  | MIT               | Copyright (c) 2014 Vitaly Puzrin, Alex Kocharin                                                                                                     |
| [markdown-it-anchor](https://github.com/valeriangalliat/markdown-it-anchor)                          | 9.2.1   | Unlicense         | Public domain dedication; no copyright asserted                                                                                                     |
| [markdown-it-shift-headings](https://github.com/juliendargelos/markdown-it-shift-headings)           | 1.0.2   | MIT               | Copyright (c) 2019 Julien Dargelos                                                                                                                  |
| [markdown-it-footnote](https://github.com/markdown-it/markdown-it-footnote)                          | 4.0.0   | MIT               | Copyright (c) 2014-2015 Vitaly Puzrin, Alex Kocharin.                                                                                               |
| [markdown-it-emoji](https://github.com/markdown-it/markdown-it-emoji)                                | 3.1.0   | MIT               | Copyright (c) 2014 Vitaly Puzrin.                                                                                                                   |
| [asciidoctor.js](https://github.com/asciidoctor/asciidoctor.js) (`@asciidoctor/core`)                | 4.2.1   | MIT               | Dan Allen, Guillaume Grossetie (the `authors` of its `package.json`; the package ships no license file)                                             |
| [entities](https://github.com/fb55/entities)                                                         | 4.5.0   | BSD-2-Clause      | Copyright (c) Felix Böhm. All rights reserved.                                                                                                      |
| [linkify-it](https://github.com/markdown-it/linkify-it)                                              | 5.0.2   | MIT               | Copyright (c) 2015 Vitaly Puzrin                                                                                                                    |
| [mdurl](https://github.com/markdown-it/mdurl)                                                        | 2.0.0   | MIT               | Copyright (c) 2015 Vitaly Puzrin, Alex Kocharin; `.parse()` derived from Joyent's node.js `url`, Copyright Joyent, Inc. and other Node contributors |
| [punycode.js](https://github.com/mathiasbynens/punycode.js)                                          | 2.3.1   | MIT               | Copyright Mathias Bynens, https://mathiasbynens.be/                                                                                                 |
| [uc.micro](https://github.com/markdown-it/uc.micro)                                                  | 2.1.0   | MIT               | Copyright Mathias Bynens, https://mathiasbynens.be/                                                                                                 |
| [js-xss](https://github.com/leizongmin/js-xss) (`xss`)                                               | 1.0.17  | MIT               | Copyright (c) 2012-2018 Zongmin Lei(雷宗民) <leizongmin@gmail.com>                                                                                  |
| [cssfilter](https://github.com/leizongmin/js-css-filter)                                             | 0.0.10  | MIT               | Copyright (c) 2015 老雷                                                                                                                             |
| [Temml](https://github.com/ronkok/Temml) (`temml`)                                                   | 0.14.0  | MIT               | Copyright (c) 2020 Ron Kok                                                                                                                          |
| [asciimath2tex](https://github.com/christianp/asciimath2tex)                                         | 1.5.0   | Apache-2.0        | Christian Lawson-Perfect (the `author` of its `package.json`)                                                                                       |
| [wawoff2](https://github.com/fontello/wawoff2)                                                       | 2.0.1   | MIT               | Copyright (c) 2013-2017 by the WOFF2 Authors.                                                                                                       |
| [harfbuzzjs](https://github.com/harfbuzz/harfbuzzjs)                                                 | 1.6.4   | MIT               | Copyright (c) 2019-2026 The harfbuzzjs project authors                                                                                              |
| [fontkit](https://github.com/foliojs/fontkit)                                                        | 2.0.4   | MIT               | Devon Govett (the `author` of its `package.json`; the package ships no license file)                                                                |
| [resvg-js](https://github.com/yisibl/resvg-js) (`@resvg/resvg-js`)                                   | 2.6.2   | MPL-2.0           | yisibl and the resvg-js contributors (the package ships the MPL-2.0 text and names no copyright holder)                                             |

**Mermaid, js-yaml and khroma** reach this repository and the published package inside one generated file, `scripts/mermaid/parser.js`, which the build runs to read the Mermaid source an image view carries. It holds Mermaid's flowchart, ERD and sequence grammars and db classes, its frontmatter and directive reader and its theme code, with js-yaml for the frontmatter and khroma for the themes. The file opens with Mermaid's MIT notice in full and ends with js-yaml's license line. None of it reaches a rendered page: the page draws from the plain model the build hands it. `mermaid` itself is never a dependency; `pnpm mermaid:parser` installs it and the bundling tools into a temporary folder to write the file.

**highlight.js, markdown-it and asciidoctor.js** render every documentation section and decision to HTML in the build (`scripts/documentation/`, [ADR 31](architecture/decisions/0031-render-documentation-in-the-build.md)), so none of them reaches the page: the page receives the HTML they write. asciidoctor.js renders the AsciiDoc ones and has no runtime dependencies of its own; its optional highlight.js peer is the highlight.js above. `entities`, `linkify-it`, `mdurl`, `punycode.js` and `uc.micro` are markdown-it's runtime dependencies. **markdown-it-footnote** reads Markdown footnotes in the same build step and has no runtime dependencies of its own. **markdown-it-emoji** turns emoji shortcodes into Unicode emoji in the same build step. **js-xss** sanitizes the raw HTML an author writes in a section or decision, in the same build step, and `cssfilter` is its runtime dependency. js-xss also installs `commander` for its command-line tool, which Renderizr never runs. highlight.js runs with every language grammar it ships, plus a Structurizr DSL grammar written for this project from Structurizr's DSL language reference (`scripts/documentation/structurizr.js`), which copies no existing grammar. No highlight.js stylesheet ships: the syntax colors in `src/components/markdown-renderer.module.css` are written for this project and only reuse highlight.js's public `hljs-*` class names, which is interface rather than copied theme code.

**Temml and asciimath2tex** render the math in documentation sections and decisions in the same build step: Temml writes each expression as MathML, which the page shows as it is, and asciimath2tex turns AsciiMath into the LaTeX Temml reads. Neither has runtime dependencies. Temml's stylesheet and font ship in the rendered output, as [Temml](#details-worth-having) above says.

**wawoff2 and harfbuzzjs** turn the woff2 faces `--font` fetches into the static TrueType faces the build caches and the CLI's PNG export draws with: wawoff2 decompresses each face and harfbuzzjs pins a variable face's weight. Both are WebAssembly builds that load only when a font is set, and neither reaches the page, which embeds the woff2 as fetched. wawoff2 also installs `argparse` (Python-2.0) for its command-line tool, which Renderizr never runs.

**fontkit** measures the text of `renderizr export` on those same static faces ([ADR 32](architecture/decisions/0032-export-views-from-the-cli-in-node.md)). It loads only in the export subcommand and never reaches the page. `brotli`, `clone`, `dfa`, `fast-deep-equal`, `restructure`, `tiny-inflate`, `unicode-properties` and `unicode-trie` (MIT) and `@swc/helpers` (Apache-2.0) are its runtime dependencies.

**resvg-js** draws the PNG of `renderizr export` from the SVG it writes, with those same static faces ([ADR 32](architecture/decisions/0032-export-views-from-the-cli-in-node.md)). It loads only when the export writes a PNG and never reaches the page. It installs one prebuilt native binary for the machine's platform (`@resvg/resvg-js-<platform>`, MPL-2.0 as well). MPL-2.0 is a per-file copyleft: Renderizr uses the package unmodified, so it owes nothing beyond keeping the license with the package, which ships its full text in `node_modules/@resvg/resvg-js/LICENSE`, and pointing at its source, linked above. **pngjs** reads PNGs in the CLI export parity test only.

Vite bundles PostCSS and its plugins inside its own distribution; their licenses are reproduced in `node_modules/vite/LICENSE.md`, which Vite ships for exactly this purpose. Rolldown and esbuild are packages of their own, each with its own license file. TypeScript ships `node_modules/typescript/ThirdPartyNoticeText.txt` covering its own dependencies. Biome is dual-licensed and may be taken under either MIT or Apache-2.0; nothing here depends on the choice, since Biome only lints.

`test/__fixtures__/big-bank-plc.json`, `test/__fixtures__/groups.json` and `test/__fixtures__/amazon-web-services.json` are unmodified copies of the workspaces in `structurizr-export/src/test/resources/` of the Apache-2.0 [structurizr/structurizr](https://github.com/structurizr/structurizr) repository, at commit `9ff16634`. The tests render them. The build never reads them, and `package.json` leaves `test/` out of the package.

`scripts/__fixtures__/fonts/arimo-variable.woff2` and `arimo-static-400.woff2` are Arimo, from Google Fonts under Apache-2.0, cut down to four glyphs, the second also pinned at weight 400. Renderizr **modified** them so, stated here as Apache-2.0 section 4(b) requires. The tests read them, and `package.json` leaves `scripts/__fixtures__` out of the package.

`test/__fixtures__/enterprise-dsl/remote/big-bank-plc/workspace.json` is a copy of `test/__fixtures__/big-bank-plc.json` that Renderizr **modified**, stated here as Apache-2.0 section 4(b) requires: it sets `configuration.scope` to `SoftwareSystem`, so a set can follow it as the workspace of the Internet Banking System. The tests fetch it by its URL on GitHub, and the build never reads it.

---

## Not third-party, and not Renderizr's to license

**Your workspace.** The workspace JSON, its documentation, its decision records, and any theme, element icon or branding logo it references are embedded verbatim into the output. They belong to whoever wrote them. Renderizr claims nothing over them and applies no license to them.

**Your logo and font.** `--logo` embeds an image you supply. `--font` embeds a Google Fonts family; see finding 3.

**Project assets.** `public/favicon.png` and everything under `src/` and `scripts/` are original to this project and covered by `LICENSE`, except the Structurizr-derived files in `src/model/` described above.

---

## Full license texts

### MIT License

Applies to Preact, use-sync-external-store, @xyflow/react, @xyflow/system, zustand, classcat, dagre, graphlib, Bootstrap Icons, Tabler Icons, history, markdown-it, markdown-it-shift-headings, markdown-it-footnote, markdown-it-emoji, asciidoctor.js, Temml, linkify-it, mdurl, punycode.js, uc.micro, js-xss, cssfilter, and the build-time components marked MIT above. The text is identical in each case; substitute the copyright line from the tables.

```
Copyright (c) <year> <copyright holders>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### BSD 3-Clause License: highlight.js

```
BSD 3-Clause License

Copyright (c) 2006, Ivan Sagalaev.
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

* Neither the name of the copyright holder nor the names of its
  contributors may be used to endorse or promote products derived from
  this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### ISC License: d3-color, d3-dispatch, d3-drag, d3-interpolate, d3-selection, d3-timer, d3-transition, d3-zoom

The text is identical in each case; substitute the copyright line from the table (`Copyright 2010-2022 Mike Bostock` for d3-color, `Copyright 2010-2021 Mike Bostock` for the rest).

```
Copyright 2010-2021 Mike Bostock

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```

### BSD 3-Clause License: d3-ease

```
Copyright 2010-2021 Mike Bostock
Copyright 2001 Robert Penner
All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

* Neither the name of the author nor the names of contributors may be used to
  endorse or promote products derived from this software without specific prior
  written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### BSD 2-Clause License: entities

```
Copyright (c) Felix Böhm
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

Redistributions of source code must retain the above copyright notice, this
list of conditions and the following disclaimer.

Redistributions in binary form must reproduce the above copyright notice, this
list of conditions and the following disclaimer in the documentation and/or
other materials provided with the distribution.

THIS IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### The Unlicense: markdown-it-anchor

```
This is free and unencumbered software released into the public domain.

Anyone is free to copy, modify, publish, use, compile, sell, or
distribute this software, either in source code form or as a compiled
binary, for any purpose, commercial or non-commercial, and by any
means.

In jurisdictions that recognize copyright laws, the author or authors
of this software dedicate any and all copyright interest in the
software to the public domain. We make this dedication for the benefit
of the public at large and to the detriment of our heirs and
successors. We intend this dedication to be an overt act of
relinquishment in perpetuity of all present and future rights to this
software under copyright law.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS BE LIABLE FOR ANY CLAIM, DAMAGES OR
OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE,
ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.

For more information, please refer to <http://unlicense.org/>
```

### Apache License 2.0: Structurizr, the Structurizr default theme, TypeScript, asciimath2tex

The full text is 11,357 bytes and is reproduced verbatim in this repository at [`licenses/Apache-2.0.txt`](licenses/Apache-2.0.txt), which is included in the published package. It is byte-identical to the `LICENSE` of [structurizr/structurizr](https://github.com/structurizr/structurizr) and is also available at <https://www.apache.org/licenses/LICENSE-2.0>.

The modifications made to the Apache-2.0 licensed Structurizr code, as section 4(b) requires them to be stated, are described under [Details worth having](#details-worth-having) above, and those made to the Structurizr default theme under [Ships in a page that names a hosted theme](#ships-in-a-page-that-names-a-hosted-theme).

### SIL Open Font License 1.1 / Apache-2.0 / Ubuntu Font License: fonts

Not reproduced here, because Renderizr cannot know which one applies to your build. See finding 3.
