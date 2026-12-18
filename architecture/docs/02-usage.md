# Usage

```bash
npx github:FormulaMonks/renderizr <workspace>... [options]
npx github:FormulaMonks/renderizr edit [path] [options]
npx github:FormulaMonks/renderizr export <workspace>... [options]
```

The first form renders a workspace, or a [set](#render-a-set) of them. The second starts [edit mode](#edit-mode). The third writes an [export of every view](#export-from-the-cli). `renderizr --help`, `renderizr edit --help` and `renderizr export --help` print the same reference as text.

## Options

The one required argument is the workspace: a local path or an `http(s)` URL to a Structurizr `workspace.json`, or a `workspace.dsl`, which runs through [Structurizr's tools](04-reference.md#structurizrs-tools-for-a-dsl-session). Several workspaces, or a folder of them, make a [set](#render-a-set). Every flag is optional.

```bash
npx github:FormulaMonks/renderizr ./workspace.json \
  --single-file \
  --logo ./logo.svg \
  --font "Inter"
```

| Flag                      | Effect                                                                                                                                                                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-o, --out <dir>`         | Output directory, relative to the current directory. Default `structurizr-output`. The build empties it first                                                                                                                                                                                     |
| `--single-file`           | Emit one self-contained `index.html` with every asset inlined                                                                                                                                                                                                                                     |
| `--artifact`              | Emit a folder to publish as a [Claude artifact](#claude-artifact), with a `manifest.json` that lists each file. It fails with `--single-file`                                                                                                                                                     |
| `--base <path>`           | Base public path for the multi-file build. The default is empty, which emits relative URLs (`./assets/…`) that work from any folder. Set it to a path such as `/renderizr/` when the page must reference its assets absolutely. It means nothing with `--single-file` and fails with `--artifact` |
| `--logo <path\|url>`      | Image at the top left of the header: a path relative to the current directory, a URL or a `data:` URI. The build fetches it, minifies it when it is SVG, and embeds it as a data URI. It recognizes PNG, JPEG, GIF, WebP and SVG from their bytes, and rejects an SVG that holds a script         |
| `--logo-alt <text>`       | Alt text for the logo. Default empty. When it matches the workspace name, the logo stands in for the title in the header, so a logo that spells the name does not repeat it                                                                                                                       |
| `--logo-href <url>`       | Wraps the logo in a link                                                                                                                                                                                                                                                                          |
| `--font <family>`         | A [Google Fonts](https://fonts.google.com) family, such as `Inter` or `"Source Sans 3"`. The build downloads it from Google Fonts, its one font source, as woff2 and embeds it, diagram labels included                                                                                           |
| `--font-weights <list>`   | Comma-separated weights. Default `400,700`. The build prefers a variable font that covers the range when the family has one                                                                                                                                                                       |
| `--font-subsets <list>`   | Comma-separated subsets. Default `latin`                                                                                                                                                                                                                                                          |
| `--font-italic`           | Also embed the italic faces, which roughly doubles the font's weight                                                                                                                                                                                                                              |
| `--primary-color <color>` | A CSS color, such as `#e4572e` or `rgb(228 87 46)`, for links, the active page and view, edit mode's marks and the nodes of a [Mermaid diagram](#mermaid-diagrams) whose source sets no theme, in light and dark alike. Default is Renderizr's blue                                               |
| `-h, --help`              | Print the reference as text and exit                                                                                                                                                                                                                                                              |

A font is the one option with a real cost: an embedded family outweighs every other option together, and each extra weight, subset or italic face adds to it.

## Render a set

Structurizr's [enterprise pattern](https://docs.structurizr.com/workspaces/enterprise) keeps one software system scoped workspace for each team, and one landscape scoped workspace that maps every software system. Each workspace records its scope in `configuration.scope`. Renderizr renders such a set from one build: the landscape scoped workspace, where the reader lands, and the software system scoped workspaces it maps. You add nothing to the model: the scope picks the landscape, and the element links Structurizr already writes tie the set together.

```bash
npx github:FormulaMonks/renderizr ./landscape/workspace.json ./teams
```

### Inputs

- **Workspaces**: every argument is a `workspace.json` or `workspace.dsl` file, a URL or a folder, in any order. A folder gives the `*workspace.json` and `*workspace.dsl` files it holds, without recursing, the way `generate system-landscape -input` reads one.
- **A software system scoped workspace** is scoped to the one software system in its model with containers, as Structurizr's scope rules have it. Renderizr names the workspace after that software system: `Payment Service` gives the slug `payment-service`. Accents drop and the letters of every script stay, so `Café Crème` gives `cafe-creme` and `Straße` gives `straße`.
- **A lone workspace**, one argument whose links lead nowhere, builds as it always has, whatever its scope. The build warns of each `{workspace:N}` link in it, which leads nowhere.

### Following element links

The build follows a software system's element link when it is an absolute URL whose path ends in `workspace.json` or `workspace.dsl`, such as `https://example.com/payments/workspace.json` or `file:///work/payments/workspace.dsl`. It takes `http://` too, so a local server can serve a team's workspace. It reads these links on the software systems of every workspace in the set, skips a URL it already loaded and a software system that already has its workspace, and stops when a pass adds nothing. Every other link stays an ordinary link.

A workspace you name on the command line beats a link to the same software system, so you can render a local copy in place of a team's published file. The build prints the link it skipped.

A landscape that `generate system-landscape` writes links each software system with `{workspace:N}/diagrams`, where `N` is the workspace's id on a Structurizr server. Renderizr matches such a link to the workspace scoped to the software system of the same name, then to the one software system scoped workspace in the set whose id is `N`, when `N` is not 0. A workspace built from DSL without a server has id 0, so the name decides. A `{workspace:N}` link on any other element or on a relationship matches by `N` alone. A link that matches nothing gives its element or relationship no target.

### DSL in a build

The build exports each `workspace.dsl` with `export -format json` through the same tools edit mode runs, from an empty temporary folder. A followed DSL goes to the tools as its URL. A build of `workspace.json` files alone runs no tools and needs no Java.

The tools resolve a relative `!include` or `workspace extends` in a followed DSL against that empty folder, so such a DSL fails with Structurizr's own message. Keep a DSL that other teams link self-contained, or have it include by absolute URL. A published `workspace.json` always works.

### Failures and warnings

The build fails, and names the files, elements or URLs involved, when:

- the set holds no landscape scoped workspace, or more than one;
- a workspace of the set sets no scope;
- a software system scoped workspace has no software system with containers, or several;
- two workspaces are scoped to the same software system, or to two whose names give the same slug;
- the landscape scoped workspace doesn't name the software system a workspace is scoped to;
- a followed link fails: the fetch fails, the content isn't a workspace, the workspace isn't software system scoped, or it is scoped to a different software system than the element that carries the link;
- a `workspace.dsl` meets no tools, or the tools can't read it.

The build warns, and finishes, on a `{workspace:N}` link, on any element or relationship, that matches no workspace of the set, and on a link to a view, documentation or decisions its target workspace lacks.

### The site

One page holds the whole set. The build writes the landscape scoped workspace into the page, and each other workspace into `--out` as a JSON file named after its slug, such as `payments.json`. The page loads a workspace's file the first time the reader enters it, so a reader who stays on the landscape downloads no other workspace. Serve the folder over HTTP, since a browser won't load those files from `file://`. With `--single-file`, the one file holds every workspace and opens anywhere.

Each workspace keeps its own name and branding. When the reader enters a workspace, the page title becomes `<workspace name> | Structurizr`, and the header, the logo, the font and the primary color become that workspace's. Each workspace's file holds its logo and font, so the page reaches for no network to apply them.

## Branding from the workspace

Set the logo, the font and the primary color once in the workspace, and every run of `renderizr` and `renderizr edit` uses them without flags:

```structurizr
workspace {
    properties {
        "renderizr.logo" "logo.svg"
        "renderizr.logoAlt" "Acme"
        "renderizr.logoHref" "https://acme.example"
        "renderizr.font" "Inter"
        "renderizr.primaryColor" "#e4572e"
    }
}
```

| Property                 | Holds                                                                                                                            | Flag that overrides it |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `renderizr.logo`         | The header logo: a path relative to the workspace file, or to the workspace URL when you render from one, a URL or a `data:` URI | `--logo`               |
| `renderizr.logoAlt`      | The logo's alt text                                                                                                              | `--logo-alt`           |
| `renderizr.logoHref`     | The link around the logo                                                                                                         | `--logo-href`          |
| `renderizr.font`         | A Google Fonts family name, the value `--font` takes                                                                             | `--font`               |
| `renderizr.primaryColor` | A CSS color                                                                                                                      | `--primary-color`      |

- A flag overrides its property for that run. When a run passes a flag whose value differs from the workspace, Renderizr prints a `properties` block to paste into the workspace, with a logo path relative to the workspace file.
- Renderizr checks a property the way it checks its flag. An invalid value fails the build, or the start of edit mode, and the error names the property and the workspace.
- Renderizr reads these properties and never writes them. It skips Structurizr's `branding` block, and prints a notice when that block sets a logo or a font that no property sets.
- Edit mode applies branding when it starts. When you change a property while it runs, it asks you to restart `renderizr edit`.
- `--font-weights`, `--font-subsets` and `--font-italic` have no properties yet.

### Branding across a set

In a [set](#render-a-set), each value comes from its flag, then the workspace's own property, then the landscape scoped workspace's property, then the default. Set the branding once in the landscape scoped workspace, and it brands every workspace of the set that sets no value of its own.

- A flag brands every workspace of the set. `--font-weights`, `--font-subsets` and `--font-italic` apply to every font the set loads.
- When a flag differs from the workspaces, Renderizr prints one `properties` block, for the landscape scoped workspace.
- A relative `renderizr.logo` resolves beside the workspace file, or the workspace URL, that sets it.
- The build checks only the values it uses. An invalid one fails the build and names the property and the file that sets it, so a workspace's invalid property that a flag overrides goes unchecked.

## Themes

Name a Structurizr theme in `configuration.themes` by its URL, or by the path of a copy committed beside the workspace. A committed copy keeps the same tag styles and icons on every build, with no network and no dependence on the theme's host:

```text
workspace.json
themes/
  amazon-web-services/
    theme.json
    amazon-ec2.png
    amazon-rds.png
```

```json
"configuration": {
    "themes": ["themes/amazon-web-services/theme.json"]
}
```

- A path resolves against the workspace file's folder, the way the DSL reads `theme <file>`. A `file:` URL works too.
- A theme names its icons relative to itself, so keep them in the folder that holds `theme.json`. Download both from the theme's published folder.
- The build inlines the theme's styles and icons into the page like a remote theme's. A theme file that is missing or broken prints a warning, and the build goes on without it.
- The build keeps a theme's style only when an element or relationship carries its tag, or the engine applies the tag on its own (`Element`, `Relationship`, a type such as `Container`, a `Boundary` or `Group` style). It downloads and inlines the icons of those styles alone, so a large icon theme adds only the icons a workspace draws.
- A workspace rendered from a URL resolves a relative theme against that URL, and never reads a theme or an icon from disk.
- Edit mode reads a committed theme again each time it reloads the workspace, so an edited theme shows with the next save of the workspace.
- The build merges the themes in the order the workspace names them, as Structurizr does: a later theme restyles a tag an earlier one styles, and the workspace's own styles win over every theme.

### Hosted themes

Renderizr hosts thirteen themes at each release tag, served by jsDelivr. Name them by URL, with the tag of the release you want. The table below links each theme's source on GitHub:

<!-- Every release tag in this section is an example, written once. Leave them as they are on every release: the one theme version a release bumps is `VERSION` in architecture/workspace.dsl. -->

```text
themes "https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/default.json" "https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/shapes.json" "https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/status.json"
```

| Theme                                                                                                   | Styles                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [`default.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/default.json)               | Structurizr's default theme: the C4 blues for people, software systems, containers and components                                            |
| [`shapes.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/shapes.json)                 | Shapes by tag: `Database`, `Function`, `WebApp`, `MobileApp`, `Agent`, and `Broker`, `Bus`, `EventBus`, `MessageBroker` and `MessageBus`     |
| [`status.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/status.json)                 | Colors and borders by tag, for elements and relationships: `New`, `Deprecated`, `Inactive` and `External`                                    |
| [`red.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/red.json)                       | The default theme's people, software systems, containers, components and boundaries in red                                                   |
| [`yellow.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/yellow.json)                 | The same tags in yellow                                                                                                                      |
| [`green.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/green.json)                   | The same tags in green                                                                                                                       |
| [`purple.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/purple.json)                 | The same tags in purple                                                                                                                      |
| [`orange.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/orange.json)                 | The same tags in orange                                                                                                                      |
| [`magenta.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/magenta.json)               | The same tags in magenta                                                                                                                     |
| [`gray.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/gray.json)                     | The same tags in gray                                                                                                                        |
| [`openshift.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/openshift.json)           | Red Hat icons for the `OpenShift - ` tags of the [OpenShift provider style](#provider-styles)                                                |
| [`self-hosted.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/self-hosted.json)       | Tabler icons for the `Self-hosted - ` tags of the [self-hosted provider style](#provider-styles)                                             |
| [`aws-2026-07-31.json`](https://github.com/FormulaMonks/renderizr/blob/main/themes/aws-2026-07-31.json) | The AWS Architecture Icons of July 31, 2026, for the `Amazon Web Services - ` tags of Structurizr's AWS themes, and for services added since |

- A release tag never moves, so Structurizr draws the workspace the same way until you name a later tag.
- The build reads the copy of each hosted theme in its own package, whatever release tag the URL names, so it needs no network for them. A branch such as `@main`, or a version range such as `@v3`, downloads like any other theme.
- A release only adds element and relationship tags, or theme files. A restyle ships as a theme file with a name of its own.

#### Color themes

A color theme recolors the tags `default.json` styles, so name it after `default.json`, and name one color theme at most. `shapes.json` and `status.json` style other tags, so they combine with any color:

```text
themes "https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/default.json" "https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/purple.json" "https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/shapes.json" "https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/status.json"
```

Each color draws its text at a contrast of at least 4.5:1 on its fill, and its boundaries at 4.5:1 on the canvas of each color scheme, with lighter boundaries in the dark scheme. `red.json`, `yellow.json` and `green.json` keep the fills of Scaffoldizr's red, yellow and green themes, and switch to black text where white text reads under 4.5:1. `gray.json` shares its hue with the `External` tag of `status.json`, which stays a lighter gray.

## Provider styles

A deployment view can draw the way an infrastructure platform draws its own architecture diagrams: each element as a large icon with its name below, and each deployment node as a boundary in the look of the region, network, zone, cluster or rack it stands for. Ask for a provider style with the view property `renderizr.style`:

```structurizr
deployment onlineStore live "LiveOnAws" {
    include *
    autoLayout lr
    properties {
        renderizr.style "aws, kubernetes"
    }
}
```

- The names are `aws`, `google-cloud`, `azure`, `oracle-cloud`, `kubernetes`, `openshift` and `self-hosted`. A list gives each deployment node the boundary style of the first listed provider style whose prefix one of its tags carries, and the first listed provider style draws the text, the lines and the edges.
- A deployment node takes its boundary style from a provider tag, such as `Amazon Web Services - Region`, or, with no provider tag, from a technology that names a boundary style, such as `Rack`.
- A deployment node with a service tag that wraps one element draws as that element, a collapsed node, and the element's description line names the nodes it stands for.
- An element with no icon draws a bundled fallback icon for its element type, and the build prints a notice that names it.
- Your workspace's styles on your own tags win over the provider style's colors. Styles on Structurizr's built-in tags, such as `Element`, `Deployment Node` or `Relationship`, lose to them, as theme styles do.
- A name Renderizr doesn't know, or the property on a view other than a deployment view, prints a warning, and the build goes on. [Provider style warnings](04-reference.md#provider-style-warnings) lists them.
- A view without the property draws as before, and Structurizr opens every view as a plain deployment view.

[Provider styles](https://github.com/FormulaMonks/renderizr/blob/main/docs/provider-styles.md) lists every provider's prefixes, boundary styles and their looks, what collapses, the hosted OpenShift and self-hosted themes and where each look comes from.

## Default output

Without `--single-file` or `--artifact`, the build writes `index.html`, an `assets/` folder and a favicon, and for a set, one JSON file per software system scoped workspace. The files use relative URLs, so the site works from any folder of a static host such as GitHub Pages or S3. Use `--base` when a host needs absolute asset paths.

The footer of every page says what is on screen and which Renderizr built it: a C4 view is in C4 notation and drawn with React Flow, a Mermaid diagram comes from Mermaid source and is drawn with React Flow, a picture names only the workspace, and the documentation and decisions pages say whose they are.

### Documentation and decisions

Renderizr renders the documentation sections and decisions of every documentation scope: the workspace's, and those that `!docs` and `!adrs` written inside a software system, a container or a component give that element. The documentation page lists the workspace and each software system at the top of its menu, with a container under its software system and a component under its container, and opens the sections of one documentation scope at a time. An element's sections take addresses of their own, with the element's slug path in front of the section id: `?page=docs&section=internet-banking-system/api-application/01-overview`. A relative link in an element's documentation leads to a section of the same element first, then to one of the workspace's, and an image comes from the element's own images first, then from the workspace's. `pnpm dev` and edit mode update an element's documentation the way they update the workspace's.

Write `!docs` and `!adrs` inside an element's block, with a folder path relative to `workspace.dsl`, the same way you write them at the top of the workspace. A container or a component can carry decisions without sections:

```structurizr
workspace "Big Bank plc" {
    !docs docs
    !adrs adrs

    model {
        internetBanking = softwareSystem "Internet Banking System" {
            !docs internet-banking-system/docs
            !adrs internet-banking-system/adrs

            apiApplication = container "API Application" {
                !docs internet-banking-system/api-application/docs
                !adrs internet-banking-system/api-application/adrs

                signIn = component "Sign In Controller" {
                    !adrs internet-banking-system/api-application/sign-in-controller/adrs
                }
            }
        }
    }
}
```

Any folder layout works. Mirroring the model, one folder per element under its parent's, keeps each element's files beside the ones they belong with:

```
workspace.dsl
docs/01-introduction.md
adrs/0001-record-architecture-decisions.md
internet-banking-system/
├── docs/01-overview.md
├── docs/02-deployment.md
├── adrs/0001-render-the-web-on-the-server.md
└── api-application/
    ├── docs/01-endpoints.md
    ├── adrs/0001-version-the-api-in-the-path.md
    └── sign-in-controller/adrs/0001-lock-an-account-after-five-failed-sign-ins.md
```

`test/__fixtures__/element-documentation-dsl/` holds this workspace in full. Render it to see every documentation scope on the docs page and the decisions of all four on the decisions page. A DSL build needs Structurizr's tools, as [DSL in a build](#dsl-in-a-build) says:

```bash
pnpm render test/__fixtures__/element-documentation-dsl/workspace.dsl --single-file
```

#### Collapsed sections

A collapsed section is a block of documentation the reader opens and closes by its summary. Write it in Markdown with GitHub's `<details>` and `<summary>`, and add `open` to start it open. Leave a blank line after the summary so the Markdown inside renders; without one, the text that follows stays as written, as on GitHub:

```markdown
<details open>
<summary>Tips for collapsed sections</summary>

### You can add a heading

You can add text, an image or a code block.

</details>
```

In AsciiDoc, write a `[%collapsible]` example block, and `[%collapsible%open]` to start it open. Its `.Title` becomes the summary, and a block with no title reads "Details":

```asciidoc
.Tips for collapsible blocks
[%collapsible]
====
You can add text within a collapsible block.
====
```

Both syntaxes look the same: a triangle that turns, and the body indented under the summary. A heading as the summary, `<summary><h3>…</h3></summary>`, keeps its size and folds what sits under it. A heading inside a collapsed section opens no page and stays out of the documentation menu and the pager, and a link or a `?subsection=` address to it opens every collapsed section around it. Printing a page prints every collapsed section open.

#### Formatting

Write sections and decisions the way you write on GitHub. Renderizr renders these features, in Markdown and in AsciiDoc where AsciiDoc has a counterpart, and draws each one in both color schemes:

| Feature                             | Markdown                                                                             | AsciiDoc                                  | Renders as                                                                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Strikethrough                       | `~~two~~`, `~one~`, `<del>`, `<s>`                                                   | `[.line-through]#…#`                      | A line through the text                                                                                                                                            |
| Bare URLs, `www.` addresses, emails | `https://example.com`, `www.example.com`, `name@example.com`                         | `https://example.com`, `name@example.com` | Links, which resolve like any other link. Code stays as written                                                                                                    |
| Task lists                          | `- [ ]`, `- [x]`                                                                     | `* [ ]`, `* [x]`, `* [*]`                 | Read-only checkboxes with no bullet                                                                                                                                |
| Emoji                               | `:+1:` and every Unicode shortcode                                                   | No counterpart                            | The Unicode emoji. GitHub's image emoji (`:shipit:`, `:octocat:`) stay as text                                                                                     |
| Keys                                | `<kbd>Ctrl</kbd>`                                                                    | `kbd:[Ctrl+Shift+P]`, `menu:File[Save]`   | A key cap                                                                                                                                                          |
| Images in raw HTML                  | `<img>`, `<picture>`, `srcset`, paths with a fragment, `data:image/svg+xml`          | `image::`, `image:`                       | Images. A relative path resolves the way a Markdown image does                                                                                                     |
| Images that follow the color scheme | `#gh-dark-mode-only`, `#gh-light-mode-only`, `<picture>` with `prefers-color-scheme` | No counterpart                            | The image of the site's color scheme, which follows the theme toggle as well as the system                                                                         |
| Video                               | `<video>` in raw HTML                                                                | `video::`                                 | A video player, which needs the network for a remote file. A bare video URL becomes an ordinary link, and a YouTube or Vimeo `video::` becomes a link to the video |

`test/__fixtures__/github-formatting.json` shows each one:

```bash
pnpm dev -- test/__fixtures__/github-formatting.json
```

#### Math

The build writes math as MathML with [Temml](https://temml.org), and the browser draws it with its own math font, so it follows both color schemes and `--font` leaves it alone. A long display expression scrolls inside its own block.

| Math             | Markdown                                                                      | AsciiDoc                                                                      |
| ---------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Inline LaTeX     | `$\sqrt{2}$` or ``$`\sqrt{2}`$``, GitHub's; `` `$\sqrt{2}$` ``, Structurizr's | `latexmath:[\sqrt{2}]`, or `stem:[\sqrt{2}]` under `:stem: latexmath`         |
| Inline AsciiMath | None                                                                          | `asciimath:[sqrt(2)]`, or `stem:[sqrt(2)]` when the document sets no `:stem:` |
| A block          | `$$\sqrt{2}$$` as its own paragraph, or a ` ```math ` or ` ```katex ` fence   | `[stem]`, `[latexmath]` or `[asciimath]` over a `++++` block                  |

An inline `$…$` follows Pandoc's rule: no space just inside either dollar and no digit right after the closing one, so "$5 a month, or $50 a year" and "$5-$10" stay text. Write `\$` for a dollar that is never math. A dollar in code stays code. A formula that fails to parse stays as written, and the build warns once for it. `test/__fixtures__/github-formatting.json` shows every form:

```bash
pnpm dev -- test/__fixtures__/github-formatting.json
```

#### Footnotes

Sections and decisions render footnotes in both formats:

| Markdown                                                                        | AsciiDoc                                                                               |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `[^label]` where the reference goes, and `[^label]: …` anywhere in the document | `footnote:[…]`, or `footnote:name[…]` and then `footnote:name[]` to reference it again |

The footnotes of a section number from 1 in the order their references first appear, and take GitHub's ids, `fn-<label>` and `fnref-<label>`. An AsciiDoc footnote with no name takes its number as its label. Each page of a section that splits into pages lists, at its foot, the footnotes its own references use, with the numbers the whole section gave them, so a footnote referenced on two pages shows on both. A decision lists all its footnotes at its foot. A reference scrolls to its footnote, and a footnote's back link scrolls to the reference.

#### Embedded views

A section or a decision embeds a view of its workspace the way Structurizr reads it, and shows it as a **diagram card**: the view's type, its title as the diagrams page titles it and "Open in diagrams", which opens the view on the diagrams page. The documentation page draws no diagram.

| Form                                                          | Markdown                                                           | AsciiDoc                                                               |
| ------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| A view                                                        | `![](embed:SystemContext)`                                         | `image::embed:SystemContext[]`                                         |
| A view under a perspective                                    | `![](embed:SystemContext{perspective=Security})`                   | `image::embed:SystemContext{perspective=Security}[]`                   |
| A view as a graph or a tree, which opens as the page draws it | `![](embed:SystemContext{type=graph})`, `{type=tree}`              | `image::embed:SystemContext{type=graph}[]`                             |
| A published PNG of the same workspace                         | `![](https://structurizr.com/share/1234/images/SystemContext.png)` | `image::https://structurizr.com/share/1234/images/SystemContext.png[]` |

A key the workspace lacks shows a note that names it in the card's place. [Embedded views](04-reference.md#embedded-views) has the details.

#### Mermaid blocks

A Mermaid block in a section or a decision becomes a [Mermaid diagram](#mermaid-diagrams) on the diagrams page, and the section shows a diagram card in its place: the diagram's type, its title and "Open in diagrams". Write the block the way GitHub or Structurizr reads it:

| Form                                         | Markdown                                                     | AsciiDoc                                                                |
| -------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| A Mermaid block                              | A ` ```mermaid ` fence                                       | A `[mermaid]` block between `....` lines, or a `[source,mermaid]` block |
| The link Structurizr's Mermaid plugin writes | `![](https://mermaid.ink/svg/<encoded>)`, `/img/` or `/png/` | `image::https://mermaid.ink/svg/<encoded>[]`                            |

````markdown
## Order flow

```mermaid
flowchart LR
  Cart --> Checkout --> Payment
```
````

```asciidoc
== Order flow

[mermaid]
....
flowchart LR
  Cart --> Checkout --> Payment
....
```

A flowchart, an ERD or a sequence diagram draws, with the workspace's styles, both color schemes and export, like any Mermaid diagram. The diagram takes the source's own `title`, else the heading above the block, else the section's or decision's title, and a title that repeats within one section or decision takes " (2)", " (3)". It belongs to the element whose documentation holds it, and its subtitle on the diagrams page links back to the section, or decision, and the heading the block came from. The model gains no element.

Another Mermaid type, such as `pie` or `classDiagram`, shows a note that names it and the types Renderizr draws, with the first lines of its source fading out; a click opens the whole source. A block that fails to parse shows the same note with the parse error, and the build warns once for it. Neither adds a diagram. `pnpm dev` and edit mode reload a changed block on both pages. [Mermaid blocks](04-reference.md#mermaid-blocks) gives each card's address.

## Single file

`--single-file` inlines every stylesheet, script, font, icon and the workspace itself, or every workspace of a set, into one document that makes no network requests at all:

```bash
npx github:FormulaMonks/renderizr ./workspace.json --single-file
```

The build writes one file, `index.html`, that works anywhere a URL can point: GitHub Pages, S3, an email attachment, or straight off your disk over `file://`.

Pick the single file when a folder of files is hard to hand over. One file goes in a chat message, an email, a wiki attachment or a bucket with no build step, and it opens off a USB stick on a machine with no network.

The build fetches themes, element icons and a logo referenced by URL, reads the themes committed beside the workspace, and folds them all in. The page never reaches for the network, so it also works under a strict content security policy.

## Claude artifact

`--artifact` writes the page as a folder to publish as a Claude artifact. It splits the page into files by how often each one changes, so an agent that publishes it reads the code once per Renderizr version and sends only the workspace after that:

```bash
npx github:FormulaMonks/renderizr ./workspace.json --artifact
```

| File                                                   | What it holds                                                                                                                                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`                                           | The shell: the page that loads the rest, with the workspace's name as its title. It has no `<html>`, `<head>` or `<body>`, since the artifact host supplies the document                                                  |
| `renderizr.js`, `renderizr-vendor.js`, `renderizr.css` | The runtime, the same byte for byte for every workspace at a Renderizr version                                                                                                                                            |
| `renderizr-docs.js`                                    | The documentation runtime: the documentation and decisions pages. The build leaves it out when no documentation scope of any workspace has documentation or decisions                                                     |
| `workspace.json`                                       | The workspace payload of the landscape scoped workspace, or of a lone workspace, with its branding                                                                                                                        |
| `<slug>.json`                                          | The workspace payload of each other workspace of a [set](#render-a-set). A software system whose slug is `workspace` or `manifest` gets `<slug>--payload.json`, so it keeps clear of `workspace.json` and `manifest.json` |
| `branding.css`                                         | The embedded font faces, when the build embeds a font                                                                                                                                                                     |
| `manifest.json`                                        | The manifest: every file with its layer, size and hash, the Renderizr version that built the runtime, and the build date                                                                                                  |

Publish the whole folder, the manifest included: the page reads the build date from it. The page loads only files of its own folder, by relative paths, and never reaches for the network, so it opens under the artifact viewer's content security policy as the single file does. A browser refuses module scripts over `file://`, so serve the folder to open it locally.

The runtime makes up the bulk of a render with no documentation. The documentation runtime adds about two fifths of the runtime's weight, and a workspace payload grows with the model and its documentation. The whole folder weighs about what the single file does.

The [agent skill](#use-renderizr-from-an-ai-agent) publishes the folder for you, copies the runtime from an artifact of the same version instead of sending it again, and sends only the files whose hash changed when the workspace changes.

## Perspectives

A perspective lets a reader look at a diagram with one question in mind, such as security or ownership. Attach one to an element or a relationship in the DSL, with a name, a description and an optional value, as Structurizr defines it:

```structurizr
api = container "API" {
    perspectives {
        "Security" "Handles customer sessions" "High"
    }
}
```

The binoculars button in the diagram toolbar, after the label toggles, opens a menu with "No perspective" first and then each perspective the view's elements and relationships carry, sorted. `Alt+P` (`⌥P` on macOS) opens the same menu, and the button's title names the key. While a perspective is on, the button shows pressed with filled binoculars, and its title says `Perspective: <name>`. A view that carries no perspective has no button, and neither does a Mermaid diagram or an image view.

The view keeps every element and relationship that carries the perspective at full strength and fades the rest to 0.2, shape, text, icon and line together. A relationship that carries it stays at full strength even when both its ends fade. A software system or container instance carries the perspectives of what it instantiates, and an implied relationship carries those of the relationship it comes from. Boundaries and groups never fade and never carry one.

Write `Perspective:<name>` styles to color what carries a perspective, and `Perspective:<name>[value==X]` to color by value; the last matching value style replaces the last plain one. Elements take `background`, `color` and `stroke`, and relationships take `color`. Without such styles, the fade alone shows the perspective.

```structurizr
styles {
    element "Perspective:Security" {
        background #b91c1c
        color #ffffff
    }
    element "Perspective:Security[value==High]" {
        background #7f1d1d
    }
}
```

The address holds the choice as `?perspective=<name>` beside `view`, so a shared link reopens it, and no setting stores it. The perspective stays on as the reader moves between views. A view that carries none of it draws as usual and hides the button, and the perspective comes back on the next view that carries it. A crossing into another workspace of a set keeps the perspective when that workspace has it, and drops it otherwise. A link naming a perspective the workspace lacks opens with none, and a notice says so; a link that opens a view carrying none of its perspective says that once.

An [export](#export) draws the perspective as the reader sees it, and its title block adds `Perspective: <name>` under the description.

Renderizr leaves out two parts of Structurizr's perspectives: the tooltip that shows a perspective's description and value, and the polling of a dynamic perspective's `url`. A dynamic perspective counts as carried and takes no value style.

## Export

Two buttons at the end of the diagram toolbar save the view on screen as a file: **Export view as PNG** and **Export view as SVG**. Every build has them, single file or not, and every view the engine draws has them, a [Mermaid diagram](#mermaid-diagrams) included; an image view that shows a picture has none.

An export shows the view as drawn: the diagram color scheme, the animation step and the description and technology toggles the reader has on. The view's canvas frames it: its `dimensions`, else its paper size, else the content with 200 pixels of room on each side. A title block runs below the canvas, in the diagram's font and colors:

1. The view's title in bold, when it has one.
2. The view's description, wrapped to the canvas width and cut to four lines, when it has one.
3. "Author:" and the author the view's description names after `Author:`, email address included, else the workspace's `lastModifiedUser`, else its `lastModifiedAgent`.
4. "Last updated:" and the workspace's `lastModifiedDate`, else the date of the build, in the reader's locale.
5. "Created with Renderizr" and the version that built the site, smaller and lighter than the lines above it.

Every export carries the author, date and credit lines. Each one prints "Unknown" only when neither the view nor the workspace gives it a value.

The SVG keeps every label as real text and embeds the page's font, so it stays sharp at any size and fetches nothing. The PNG is twice the size of the SVG, and lowers its scale for a large canvas so it holds at most 16,777,216 pixels, which every browser can draw.

The file takes the workspace's name and the view's key in kebab-case, then the perspective, the step and the scheme when they apply: `big-bank-plc-system-context.png` for the full view in light, `big-bank-plc-sign-in-step-2-dark.svg` for step 2 of a dynamic view in dark, `big-bank-plc-containers-security.svg` for the containers view under the Security perspective. While an export runs, its button shows busy; when one fails, the toolbar says "Couldn't export this view".

In edit mode, an export shows the layout as you left it, saved or not, without the selection, guides or canvas fill.

Inside a Claude artifact, the page saves an export through the artifact viewer's `downloads` capability, which asks the reader to confirm each file. A save the reader declines ends quietly. An artifact published without `downloads` can't save a file, so its toolbar shows no export buttons: declare `downloads` when you publish the [artifact](#claude-artifact).

An element icon given as an `http(s)` URL stays blank in an export. A build embeds every icon in the page, so this only happens on the dev server, which leaves such icons as URLs.

## Export from the CLI

`renderizr export` writes an export of every view of a workspace, an SVG and a PNG beside it, into a folder, with no browser. Reach for it to commit the images next to the workspace, to publish them from CI, or to feed a docs pipeline that never opens a browser. The toolbar's [export](#export) saves one view at a time; the CLI writes them all in one run.

```bash
npx github:FormulaMonks/renderizr export ./workspace.json
```

The run prints `Wrote structurizr-output/<file>` for each file it writes, and a line for each view it skips. [`renderizr export`](04-reference.md#renderizr-export) in the reference lists every option, the file names, the messages and the exit status.

Each export draws the view the way the toolbar's export does: its canvas, its title block below and the same serializer, so the SVG matches the toolbar's for the same view, scheme and font. Where the toolbar's export follows the reader, the CLI's takes one fixed choice, with no flag:

- **Labels**: every export shows descriptions and technologies, and draws ERD entities expanded, although the page collapses them by default.
- **Animation**: each view exports whole, with no step files.
- **Date**: the title block gives the workspace's `lastModifiedDate`, else the date of the run, in the machine's locale.

The PNG is twice the size of the SVG and drawn from it, with the same cap on pixels as the toolbar's. Two runs over the same workspace write the same bytes.

### Formats, views, schemes and perspectives

- **`--format`** takes `svg`, `png` or both, comma-separated. Both when you leave it out.
- **`--view`** takes view keys, comma-separated and spelled as the workspace spells them, such as `--view Containers,Request`, and exports only those views. A key no workspace has stops the run before it writes anything.
- **`--dark-scheme`** adds an export of every view in the dark scheme, as a `-dark` file. Without it, the run writes the light scheme only.
- **`--perspective`** takes perspective names, comma-separated and matched exactly. For each, it adds an export of every view that carries it, drawn as the page draws the perspective, with `Perspective: <name>` in the title block. The run always writes the plain export, and a view that carries none of the perspective gets no extra file.

```bash
npx github:FormulaMonks/renderizr export ./workspace.json --dark-scheme --perspective Security --out ./images
```

The run skips an image view that shows a picture, and a view it cannot draw, with one line each. A [Mermaid diagram](#mermaid-diagrams) exports like any other view.

The export takes the same workspaces as the build: files, URLs, folders and [sets](#render-a-set), with a `workspace.dsl` going through Structurizr's tools. Each file starts with its own workspace's name, so the views of a set share one folder.

### Fonts

The export measures the text in the `--font` family, else the workspace's `renderizr.font`. The SVG embeds that family's faces, as the toolbar's does, and the PNG draws in them.

With neither, Arimo measures the text and draws the PNG, and the SVG names `Helvetica, Arial, sans-serif` and embeds no font, exactly as the toolbar's export does. Arimo shares Arial's widths, and Arial shares Helvetica's, so the layout matches the page's fallback fonts on every machine.

```bash
npx github:FormulaMonks/renderizr export ./workspace.json --font Inter --out ./images
```

`--font-weights`, `--font-subsets` and `--font-italic` apply as in the build, to Arimo too. `--primary-color` and the workspace's `renderizr.primaryColor` fill the nodes of a Mermaid diagram whose source sets no theme. The export accepts the logo flags and ignores them, so one set of flags serves the build and the export.

The export fetches the font from Google Fonts on its first run and keeps it in the project's `node_modules`, as the reference's [font cache](04-reference.md#the-font-cache) says. Offline with nothing cached, the run fails and names the font it needs.

When a label holds characters the font lacks, the export draws them in a system font and warns, naming the view and the characters. The warning suggests the `--font-subsets` that hold them, such as `--font-subsets latin,cyrillic`, or another family with `--font`.

### Next to the site

The build empties its output folder, and the export never does: it writes or overwrites only its own files, flat in the folder. When both share a folder, run the build first:

```bash
npx github:FormulaMonks/renderizr ./workspace.json
npx github:FormulaMonks/renderizr export ./workspace.json
```

## Mermaid diagrams

Renderizr draws a Mermaid flowchart, ERD or sequence diagram that an image view carries as a **Mermaid diagram**, in the workspace's font and color scheme, with the zoom, fit, color scheme and export buttons every view has. Write it the way Structurizr reads it, with the `mermaid` keyword, and change nothing else in the DSL:

```structurizr
views {
    properties {
        "mermaid.url" "https://mermaid.ink"
    }

    image * "order-flow" {
        mermaid order-flow.mmd
        title "Order flow"
    }
}
```

Structurizr encodes the source into the image view's content as a URL on the Mermaid server that `mermaid.url` names, on the image view or on the views. The build reads the source back from that URL and parses it with Mermaid's own grammar, so the page never fetches the Mermaid server's picture. The workspace keeps opening in Structurizr as before.

A source that opens with `flowchart`, `graph`, `erDiagram` or `sequenceDiagram` draws. Every other image view stays a picture with no warning: a picture file, Mermaid that Structurizr inlines with `mermaid.inline true`, and every other Mermaid type.

Renderizr's own architecture carries one of each, under `architecture/mermaid/`: a flowchart of how the build reads an image view, an ERD of the layout data Structurizr keeps in `workspace.json`, and a sequence diagram of how edit mode saves a layout and draws a DSL session again.

The view's `title` names the diagram, then the source's frontmatter `title`, then `Image View: <key>`. The frontmatter title never draws on the canvas. In edit mode a Mermaid diagram draws read-only, since Structurizr keeps no layout for an image view, and a DSL session draws it again when its `.mmd` file under the DSL's folder changes.

> [!TIP]
> Choose every color on purpose, and give it a meaning. The C4 model asks that a diagram's colors say something, and so Renderizr derives its whole palette from one primary color. Renderizr honors a Mermaid source's own styles, and a source draws at its best when it sets none: with no `theme`, `themeVariables`, `classDef` or `style`, the diagram takes the workspace's primary color and styles, and reads like the C4 views beside it. Give a node a color of its own when the reader needs to tell it apart, and say what the color means in the view's description.

A diagram Renderizr can't draw shows why in place of the canvas, and the build prints the same text and finishes: `Mermaid diagram "order-flow": a parse error at line 4: the source ends too early.` Its export buttons show disabled and say "Nothing to export: the diagram couldn't be drawn". In edit mode the reason shows on the view and in the terminal, and the next save of the source that fixes it draws the diagram again. [Mermaid diagram notices](04-reference.md#mermaid-diagram-notices) lists every reason.

The description and technology toggles hide on a flowchart, whose labels hold the source's text alone. On an ERD the description toggle shows and hides the attributes' comment column, on the canvas and in an export, and the technology toggle hides, since an ERD has no technologies. A toggle that hides keeps your choice, which applies again on the next view where it shows.

### Flowcharts

Renderizr lays a flowchart out with Dagre, the way Mermaid does at Renderizr's larger text: every length Mermaid uses grows by 1.5. Nodes sit 75 apart, ranks 75 apart and edges 30 apart, and a source's own `nodeSpacing` and `rankSpacing` grow the same way. Each node takes the size its label needs. A subgraph that no edge crosses lays out on its own and turns its direction (top to bottom becomes left to right) unless it sets `direction`. Every other subgraph stays part of the graph around it.

![The flowchart of how the build reads an image view, drawn in Renderizr's primary color: decisions as diamonds, with Yes and No edges to an ordinary image view, a ViewError or a Mermaid diagram.](images/mermaid-flowchart.png)

| Source                                                                 | Draws as                                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `A[text]`, `A(text)`, `A{text}`, `A((text))`, `A[(text)]`, `A{{text}}` | A rectangle, a rounded rectangle, a diamond, a circle, a cylinder and a hexagon |
| `<br>` in a label                                                      | A new line                                                                      |
| `-->`, `-.->` and `==>`                                                | A solid line, a dotted line and a line about twice as thick, with an arrow      |
| `---`                                                                  | A solid line with no arrow                                                      |
| `--o` and `--x`                                                        | A line ending in a filled circle and in a cross                                 |
| `<-->`, `o--o` and `x--x`                                              | The same marker at both ends, on any line: `<-.->`, `o==o`                      |
| `subgraph … end`                                                       | A group around its nodes                                                        |

Every other shape falls back to a rectangle and warns: stadium, subroutine, asymmetric, parallelogram, trapezoid, double circle and every other `@{ shape }` name. An invisible link (`~~~`) draws nothing and leaves the layout, a longer link (`--->`) lays out as an ordinary one, and Markdown strings and `fa:` icons draw their text plain; each of them warns.

A flowchart doesn't animate: the order its edges come in records how the author typed the source, and a branching flowchart has no single path to step along. An edge whose metadata sets `animate` or `animation` (`e1@{ animate: true }`, `e1@{ animation: fast }`) draws as a still line and warns.

End markers take the edge's color and draw solid on a dotted line, sized to the line as the arrow is. Each end with a marker leaves its node straight before the line may turn, and ranks sit far enough apart for the markers of a thick line to fit.

A flowchart that Structurizr writes from a C4 view with `mermaid <viewKey>` draws as any flowchart. The HTML in its labels draws as plain text lines.

#### Click links

A `click` line that gives a node a link, `click A href "#orders"` or `click A "https://example.com/shop"`, makes the node an activation target, the way an element link does. The link reads as an element link reads: `#<key>`, `?view=<key>` and `{workspace}/diagrams#<key>` open that view, the [links to documents](04-reference.md#element-links-to-documents) open a documentation scope's section or decision, a page on Structurizr's own hosts opens the matching view or document here when the workspace has it, and any other address opens in a new tab. A link to the view on screen, to a view the workspace doesn't have or to a script offers nothing and warns about nothing. A tooltip after the link, `click A "https://example.com/shop" "Open the shop"`, shows when the pointer rests on the node.

A node with a link draws the indicator for where it leads under its label and grows to fit it, joins the Tab order in reading order, and exports with its indicator. Subgraphs and edges never lead anywhere. A `click` line that calls a function, `click A callback` or `click A call notify()`, does nothing and warns, since the page runs no script from the source. In edit mode nothing activates, as on every view.

#### Styles

A flowchart's styles layer from the least specific to the most: the color scheme's defaults, then the workspace's tag styles with the themes they come from, then the source's config (a named `theme` or `themeVariables`), then its classes (`classDef default` first, then each `classDef` in the order the source defines it), then its own `style` and `linkStyle`.

The workspace's element styles tagged `Element` and `Mermaid` apply to every node, its relationship styles tagged `Relationship` and `Mermaid` to every edge, and its element styles tagged `Group` and `Mermaid` to every subgraph. A `classDef` name isn't a tag. A node's `fontSize` applies unless the source sets a font size; its `width`, `height` and `shape` never do, since the source sets them. The shape and the line style that the arrow syntax sets always win.

A source with no `theme` and no `themeVariables` takes the workspace's look. Its nodes fill with the primary color (`--primary-color`, then `renderizr.primaryColor`, then Renderizr's blue) with white text and a darker border, beneath the workspace's styles, in light and dark alike, and its edges and subgraphs take the color scheme's defaults.

A source that names a `theme` or sets `themeVariables` takes the palette that Mermaid's own theme code derives from them, so a lone `primaryColor` under `theme: base` brings its text and border colors along. Renderizr reads `primaryColor`, `primaryBorderColor`, `primaryTextColor`, `lineColor`, `edgeLabelBackground`, `clusterBkg`, `clusterBorder`, `fontSize` and `fontFamily`, and on an ERD the [row colors](#erds). With no named theme they change Mermaid's `default` theme, which keeps its own node fill, as Mermaid does. In dark mode the palette keeps its fills, while edges and their labels, which draw straight on the canvas, take the color scheme's colors. `theme: dark` draws a dark palette in light mode too.

| CSS                | On a node                                  | On an edge (`linkStyle`)                               |
| ------------------ | ------------------------------------------ | ------------------------------------------------------ |
| `fill`             | Its fill                                   |                                                        |
| `stroke`           | Its border                                 | The line's color                                       |
| `stroke-width`     | The border's width                         | The line's thickness                                   |
| `stroke-dasharray` | A dashed border                            | A dashed line, unless the arrow syntax makes it dotted |
| `color`            | Its text                                   | The label's text                                       |
| `font-size`        | Its text size, in Mermaid's px             |                                                        |
| `font-weight`      | Its name's weight, which is bold otherwise |                                                        |
| `font-family`      | Its family, ahead of the diagram's         |                                                        |

A subgraph's `style` and classes set its fill, border, text color and font size, and its border draws solid once the source sets a palette. A source fill keeps the border beneath it, as in Mermaid.

A source's `curve` routes its edges: `linear` Direct, `step`, `stepBefore` and `stepAfter` Orthogonal, and every other curve Curved. A source that sets no `curve` routes by the workspace's `routing` style, then Orthogonal.

The diagram draws in the source's `fontFamily`, then the `--font` family, then the fallback stack. An export names the same families and embeds only the `--font` faces.

The build prints one warning per diagram that lists what of its source Renderizr ignored, such as `Image view "order-flow": Renderizr supports only a subset of Mermaid styling; ignored: shape "stadium"`. [Mermaid diagram notices](04-reference.md#mermaid-diagram-notices) lists every entry it can name.

### ERDs

Renderizr lays an ERD out with Dagre as it lays a flowchart out, with Mermaid's ERD spacing grown by 1.5: entities sit 210 apart and ranks 120 apart, and the source's `er.nodeSpacing` and `er.rankSpacing` grow the same way. Each relationship points from its first entity to its second, as written.

![The ERD of the layout data in workspace.json with every entity expanded: a header, one row per attribute and a toggle band, joined by cardinality markers.](images/mermaid-erd.png)

An ERD draws its **Entities** collapsed at first. A collapsed entity draws like a C4 element: every collapsed entity of the diagram takes one size in a C4 element's proportions, with its name in bold at the center over its `PK` and `FK` **Attributes** (`id [PK]`). A `UK` alone doesn't show. Its name draws as written, the alias first: `CUSTOMER["Customer"]` reads "Customer".

The round plus button at the bottom of an entity expands it. An expanded entity draws a header with its name, one row per attribute in Mermaid's column order (type, name, keys and comment), and a band below the rows that holds the minus button. The comment column shows only while descriptions show. The header and band take the entity's fill, and the rows take light alternating tints of it with dark text. Each entity flips on its own for the visit, and every flip lays the diagram out again and fits it to the canvas. An entity without attributes draws no button and stays collapsed.

Each button is a stop in the canvas's Tab order, in reading order by its entity. Enter or Space flips the entity, and focus stays on the button. In edit mode only Enter does, since Space pans there.

The toolbar's "Expand all entities" button sets every entity of the diagram at once, drops the flips made with each entity's own button and fits the diagram to the canvas again. It shows pressed while the entities are expanded, and then it reads "Collapse all entities". Your choice applies to every ERD and stays after a reload, while an entity's own flip lasts only for the visit. The button shows only on an ERD that has an entity with attributes.

| Source                       | Draws as                                      |
| ---------------------------- | --------------------------------------------- |
| `--`                         | An identifying relationship: a solid line     |
| `..`                         | A non-identifying relationship: a dashed line |
| `\|\|`, `\|o` or `o\|`       | Exactly one, and zero or one, at that end     |
| `}\|` or `\|{`, `}o` or `o{` | One or more, and zero or more, at that end    |

An entity's `style`, its classes and `classDef` style it as they style a flowchart's node, in the same order. A source's `rowOdd` and `rowEven` theme variables, or their older names `attributeBackgroundColorOdd` and `attributeBackgroundColorEven`, color the rows in place of the tints.

An export draws each entity the way the canvas shows it, collapsed or expanded, without its button.

### Sequence diagrams

Renderizr lays a sequence diagram out with its own code, the way Mermaid does at Renderizr's larger text: every length grows by 1.5. Participants stand at least 75 apart and widen to fit their names and the labels between them, messages sit 69 apart, and a fragment's title wraps to the fragment's width. Messages run as straight lines; the router and the `routing` style don't apply. Text draws at 20 and participant names in the C4 label template.

![The sequence diagram of how edit mode saves and redraws: participants at the top and bottom, messages between their lifelines, activation bars and two alt fragments.](images/mermaid-sequence.png)

| Source                                                                                              | Draws as                                                                                                           |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `participant`, `actor`, `participant A@{ "type": "database" }`, `participant A@{ "type": "queue" }` | A box, C4's Person, a cylinder with a shallow lid and a pipe, with its lifeline                                    |
| `->>` and `-->>`, `<<->>`                                                                           | A solid and a dotted line with an arrow, and with an arrow at both ends                                            |
| `-)`, `-x`, `->`                                                                                    | An open arrow, a cross and no marker, solid or dotted (`--)`, `--x`, `-->`)                                        |
| `A->>()B`, `A()->>B`, `A()->>()B`                                                                   | A dot on the lifeline the `()` sits by                                                                             |
| `activate`, `deactivate`, `+` and `-`                                                               | An activation bar, stacked to the right when they nest                                                             |
| `Note left of`, `right of`, `over A`, `over A,B`                                                    | A gray note in that place                                                                                          |
| `loop`, `alt`/`else`, `opt`, `par`/`and`, `par_over`, `critical`/`option`, `break`                  | A dashed frame with its keyword's tab, its title and its sections                                                  |
| `rect`                                                                                              | A tint of the primary color behind what it holds, or the color it names                                            |
| `box … end`                                                                                         | A group around its participants, in the workspace's `Group` and `Mermaid` style                                    |
| `create` and `destroy`                                                                              | A participant that starts at the message that creates it, and a lifeline that ends at the message that destroys it |
| `autonumber`, `autonumber 10 5`, `autonumber off`, `showSequenceNumbers`                            | A numbered circle at the start of each message                                                                     |
| `mirrorActors: false`                                                                               | No participants below the lifelines, which end just below the last message                                         |
| `rightAngles: true`                                                                                 | Self-messages with square corners                                                                                  |

The `boundary`, `control`, `entity` and `collections` types fall back to the participant box, and half arrows (`-|\`, `-\\`, `/|-` and the rest) fall back to an arrow or an open arrow at the end the syntax puts it; each warns. Participant menus (`link`, `links`, `properties`, `details`) draw nothing, and participants and messages never become activation targets.

A sequence diagram's styles layer from the least specific to the most: the color scheme's defaults, then the workspace's tag styles, then the source's config (a named `theme` or `themeVariables`), then the colors the source writes on a `rect` or a `box`. Participants take the workspace's `Element` and `Mermaid` styles, messages its `Relationship` and `Mermaid` styles, and boxes its `Group` and `Mermaid` styles.

A source with no `theme` and no `themeVariables` fills its participants with the primary color, beneath the workspace's styles. Lifelines take their participant's fill, activation bars that fill mixed toward the canvas, notes a gray of the color scheme, fragments the message color with no fill, and a `rect` without a color a faint tint of the primary color.

A source that names a `theme` or sets `themeVariables` takes the colors that Mermaid's own theme code derives for a sequence diagram: `actorBkg`, `actorBorder`, `actorTextColor`, `actorLineColor`, `signalColor`, `signalTextColor`, `noteBkgColor`, `noteBorderColor`, `noteTextColor`, `labelBoxBkgColor`, `labelBoxBorderColor`, `labelTextColor`, `loopTextColor`, `activationBkgColor`, `activationBorderColor`, `sequenceNumberColor` and `rectBkgColor`. Renderizr reads each of them, and `primaryColor`, `primaryBorderColor` and `primaryTextColor`, which they derive from. Under `theme: redux-color` each participant and its activation bars take a color of their own, in participant order, and under `theme: redux-dark-color` a border of their own; a source that names neither theme never does. In dark mode the palette keeps its fills, while messages and their labels, sequence numbers, lifelines, and fragment lines and titles, which draw straight on the canvas, take the color scheme's colors, and a color the source writes on a `rect` or a `box` fades to 20 percent, so the scheme's text reads over it. `theme: dark` draws a dark palette in light mode too.

Only the source's top-level `fontSize` and `fontFamily` set the font: `fontSize` scales every text of the diagram from Mermaid's 16 px. `sequence.*FontSize`, `sequence.*FontFamily`, `messageMargin` and `curve` don't apply, and each warns.

The descriptions toggle hides the notes. The diagram lays out again without them, so the gaps they leave close, and fits the canvas again. A fragment that holds only notes stays, empty, with its title. Message labels, fragment titles and conditions, and participant names always draw, and an export leaves the notes out while they hide. The technologies toggle hides, since it has nothing to change.

A sequence diagram animates by its message order, one step per message, with the toolbar's animation buttons and keys a dynamic view uses. A diagram with no messages doesn't animate. The layout holds still from step to step, and nothing hides: each part shows or fades to 20 percent as a whole.

- **The message**: its arrow, label, sequence number and central connection dots show; every other message fades, its arrow, number and dots as one, so they don't show through each other. Messages in a `par` step one by one, and every `alt` case steps in source order.
- **Participants**: the message's sender and receiver show, header, footer and lifeline together, and every other participant fades. A participant that `create` adds fades at its row until a message involves it.
- **Notes**: a note shows at the step of the message written just before it and at the step of the message written just after it, and a run of notes between two messages shows at both. A note before the first message shows only with the first message, and a note after the last message only with the last one. A note in a section with no messages steps the same way, while its section's condition and dashed line stay faded.
- **Activation bars**: a bar shows while the step is inside it, from the message that opens it to the one that closes it.
- **Fragments**: the frame and the tab with its keyword show while the step is in any of the fragment's sections. A section's condition, the first section's included, and the dashed line above it show only while the step is in that section, so a section with no messages stays faded. A fragment with no sections of its own (`loop`, `opt`, `rect`, `break`, a `critical` without `option`) counts as one section, so its title shows with its frame. A step inside a nested fragment shows the fragments around it too.
- **Boxes** never fade.

With `structurizr.zoomOnAnimation` set to `true` on the image view, or on the view set, each step fits the canvas to its message's row and every note that shows at that step, on either side of the message, as wide as its two participants' columns. Stop shows and fits the whole diagram.

The descriptions toggle keeps the step during an animation, and a playing animation keeps playing. The canvas fits again at once: under `zoomOnAnimation` to the step's row in the diagram as it lays out again, so the row shrinks when its notes hide, else to the whole diagram. An export taken during an animation draws the step as the canvas shows it, framed by the view's canvas, and its file name carries the step: `mermaid-sequence-diagrams-checkout-step-3.png`.

Renderizr draws participant names bold, as the C4 label template does, where Mermaid draws them in a regular weight, and it wraps a fragment's title within the fragment where Mermaid lets a long one run past the tab.

## Edit mode

Edit mode lets you arrange the layout of a workspace's views in a browser, with the editing features of Structurizr Local's diagram editor, and saves that layout into `workspace.json`. It changes layout only: element positions, vertices, routing modes, label positions and the canvas. You keep writing the model, styles, documentation and decisions in the DSL or the JSON. Builds stay read-only.

```bash
npx github:FormulaMonks/renderizr edit ./architecture
```

`renderizr edit [path]` takes a `workspace.dsl`, a `workspace.json` or a folder, and opens the current folder when you leave the path out. A file path can carry any name. In a folder, edit mode looks only for the exact names `workspace.dsl` and `workspace.json`, and never in subfolders. It starts a local server and runs until you press Ctrl+C. The terminal prints the URL: open it in your browser, and use it again to come back to edit mode.

| You open                                                                                               | Edit mode runs                                                                                                    | It saves into                       |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| A `workspace.dsl`, or a folder that holds one, with Structurizr's tools set up                         | A DSL session: Structurizr's tools read the DSL, and the page updates whenever a file in the DSL's folder changes | The `workspace.json` beside the DSL |
| A `workspace.dsl`, or a folder that holds one, without the tools but with a `workspace.json` beside it | A JSON session on that `workspace.json`. The terminal says so, and warns when the DSL changed after the JSON      | That `workspace.json`               |
| A `workspace.dsl`, or a folder that holds one, without the tools and without a `workspace.json`        | Nothing: it stops before the server starts and says how to set the tools up                                       | Nothing                             |
| A `workspace.json`, or a folder that holds only one                                                    | A JSON session, with no tools and no JVM                                                                          | That `workspace.json`, in place     |

[Structurizr's tools for a DSL session](04-reference.md#structurizrs-tools-for-a-dsl-session) says how edit mode finds the tools and how to set them up.

On a view you can edit, the toolbar shows a pencil. Two buttons take you back to reading: **Save and close** (the check mark) saves what waits, and **Discard changes and close** (the cross) puts every view back as it was when you started editing, saves that and closes. A view with automatic layout shows the pencil disabled, since its layout comes from `autoLayout` in the DSL: point at the pencil, or tab to it, and a hint tells you to remove `autoLayout` to edit the view. A filtered view's pencil says the same about its base view and links to it, and an image view has nothing to edit. A view with no stored layout yet opens with the positions Renderizr would draw, and your first edit saves them.

![Edit mode on the container view: two software systems selected, with the align and distribute buttons in the edit toolbar above the canvas.](images/edit-mode-selection.png)

Edit mode saves 5 seconds after your last change, and at once on Cmd/Ctrl+S. A dot in the toolbar shows the state of saving: yellow while changes wait, gray and pulsing while a save runs, green once saved and red when a save failed. Its tooltip says why a save failed.

### Edit mode flags

`renderizr edit` takes the branding flags of the build (`--logo`, `--logo-alt`, `--logo-href`, `--font`, `--font-weights`, `--font-subsets`, `--font-italic` and `--primary-color`), so edit mode looks like your site, plus two of its own:

| Flag         | Effect                                                                                 |
| ------------ | -------------------------------------------------------------------------------------- |
| `--port <n>` | Port for the local server. Default `7341`, or the next free one when that one is taken |
| `--open`     | Also open the URL in your browser. Without it, edit mode only prints the URL           |

It refuses `--out`, `--single-file`, `--artifact`, `--base` and `--engine`: edit mode writes no output and always draws with the React Flow engine. `renderizr edit --help` lists the flags.

The server listens on `127.0.0.1` only, so nothing but your machine reaches it, and every save carries a token that only the printed URL holds.

### Keyboard shortcuts

Keys match by physical key, so Option's characters on macOS stay out of the way. `?` opens the same list in edit mode.

| Command                                                                             | Keys                                               |
| ----------------------------------------------------------------------------------- | -------------------------------------------------- |
| Align left, horizontal centers, right                                               | Alt+A, Alt+H, Alt+D                                |
| Align top, vertical centers, bottom                                                 | Alt+W, Alt+V, Alt+S                                |
| Distribute horizontally, vertically                                                 | Alt+Shift+H, Alt+Shift+V                           |
| Cycle routing modes for the selected edge                                           | Alt+R                                              |
| Nudge the selection by 5, by 50                                                     | Arrow keys, Shift+arrow keys                       |
| Pan, with nothing selected                                                          | Arrow keys                                         |
| Select every element in the view                                                    | Cmd/Ctrl+A                                         |
| Close a menu, then clear the selection or the selected edge, then end the animation | Escape                                             |
| Add the focused element to the selection, or take it out                            | A tap on Space (holding Space while dragging pans) |
| Open the focused item's activation targets                                          | Enter                                              |
| Walk the focus order                                                                | Tab                                                |
| Zoom in, zoom out, fit the diagram                                                  | `+`, `-`, `0`                                      |
| Undo                                                                                | Cmd/Ctrl+Z                                         |
| Redo                                                                                | Cmd/Ctrl+Shift+Z, and Ctrl+Y on Windows and Linux  |
| Save now                                                                            | Cmd/Ctrl+S                                         |
| Open the keyboard shortcuts                                                         | `?`                                                |

With the pointer, a drag moves an element or the selection, and a drag on empty canvas draws a marquee. A double-click on an edge adds a vertex, and a double-click on a vertex removes it. A selected edge marks each edge end: drag one onto a side of its element to choose that side. A drag on an edge's label slides it along the route. The edit toolbar also holds the routing mode of the selected edge, the canvas size (Decrease, Increase and Auto) and **Calculate layout**, which lays out the whole view once, the way an automatic layout would, and stores the result as a calculated layout. Undo covers all of it.

![A selected edge in edit mode: a handle on each edge end, and the routing mode button in the edit toolbar.](images/edit-mode-edge.png)

### What edit mode writes

Edit mode saves only fields Structurizr defines, the way Structurizr Local saves them, so Structurizr reads the file back unchanged:

- Element `x` and `y`; relationship `vertices`, `routing` and `position`; view `dimensions`. It deletes `paperSize` when you change the canvas size, and keeps a stored `jump` as it found it.
- The stamps Structurizr Local writes: `lastModifiedDate`, `lastModifiedAgent` (`renderizr/<version>`), the workspace `id` (`1` when the file has none) and `views.configuration.lastSavedView`. It keeps `lastModifiedUser` when present.
- The first edit of a view stores `x` and `y` for every element in it, so the view looks the same after a reload. An element you place at exactly (0,0) moves to (5,0), since Renderizr reads (0,0) as an unplaced element.

It writes the file the way Structurizr does: a Structurizr read followed by a Structurizr write. It drops keys Structurizr doesn't define, keeps only `scope` in the workspace `configuration`, truncates fractions and keeps the file's line endings. In a DSL session the file holds what `merge` writes, so it loses what structurizr-java 5 no longer writes, such as `model.enterprise` and element `location`. Edit mode writes only when the content changes, so opening a workspace and looking at it writes nothing.

### Vertices turn avoidance off

An edge without vertices goes around the elements in its way. Any vertex turns that avoidance off for its relationship, and choosing a side adds a vertex: an edge that used to bend around elements runs straight through them once you choose a side. Add vertices to route it around them again.

An edge with vertices also keeps each edge end where its nearest vertex aims it, and those ends stop spreading along the side with the ends of other edges. Reading mode and builds draw them the same way.

## Use Renderizr from an AI agent

Renderizr ships an agent skill, so a coding agent can render a workspace for you:

```bash
npx skills add formulamonks/renderizr
```

The skill teaches the agent the command, how to publish an `--artifact` folder as a Claude artifact while reading as little as it can, how to get JSON out of a DSL workspace, and how to check that the result is self-contained before passing it on. Ask for "an artifact of the architecture" and you get one back.

It pairs with [Scaffoldizr](https://formulamonks.github.io/scaffoldizr/), whose skill authors a workspace for this one to render: `npx skills add formulamonks/scaffoldizr`. The skill lives in [`.agents/skills/renderizr`](https://github.com/FormulaMonks/renderizr/tree/main/.agents/skills/renderizr) if you want to read it first.

## Renderizr or structurizr-site-generatr

[structurizr-site-generatr](https://github.com/avisi-cloud/structurizr-site-generatr) solves the same problem and makes the opposite trades, so the choice is usually clear:

|                             | Renderizr                                                                                                    | structurizr-site-generatr                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Runtime                     | Node 22.13 or newer, one `npx` command                                                                       | A JVM, installed with Homebrew or a tarball, or Docker                            |
| Input                       | Workspace JSON                                                                                               | Structurizr DSL, read by the official parser, also straight from a git repository |
| Diagrams                    | Renderizr's own engine, which honors the workspace's layout and styles: pan, zoom and dynamic-view animation | PlantUML export to SVG, PNG and `.puml`, downloadable as files                    |
| Output shape                | One page with hash routing, or one file                                                                      | A page per view and per software system, crawlable and linkable                   |
| Documentation and decisions | Workspace level and per software system, container and component                                             | Workspace level and per software system                                           |
| Full-text search            | No                                                                                                           | Yes, a Lunr index over the whole site                                             |
| Several branches            | No                                                                                                           | Yes, side by side                                                                 |
| Network at runtime          | None: every asset is inlined or local                                                                        | Browser dependencies come from a CDN by default                                   |
| Styling                     | Your workspace's own styles and themes, plus a logo, a font and a primary color                              | Site colors, favicon and a custom stylesheet, set as view properties in the model |

Pick **structurizr-site-generatr** for a browsable documentation site with search, one URL per system and several branches published together, when a JVM or Docker in the pipeline is fine.

Pick **Renderizr** when the workspace should keep the layout and styling you gave it in Structurizr and should travel: a live engine, no toolchain beyond Node, and output you can attach to a message or drop into a bucket. If you keep your model in DSL, export the JSON with [structurizr-cli](https://docs.structurizr.com/cli) first and hand that to Renderizr.
