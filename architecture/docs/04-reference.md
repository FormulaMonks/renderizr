# Reference

The details you look up while working on Renderizr: running it from a clone, every pnpm script, `renderizr export` and its options, Structurizr's tools for edit mode, where the code lives and where a new test goes. [Contributing](03-contributing.md) covers the workflow around them.

## Local development

```bash
pnpm dev
```

Vite serves this repository's own workspace, `architecture/workspace.json`, on <http://localhost:5173>, with hot reload for `src/`. To check a change, point the dev server at a versioned fixture under `test/__fixtures__/` that shows it:

```bash
pnpm dev -- test/__fixtures__/edge-routing.json --font Inter
```

Always put `--` before the arguments. Without it, Vite reads them itself and stops on any option it does not know. The dev server accepts the branding flags `--logo <path|url>`, `--logo-alt <text>`, `--logo-href <url>`, `--font <family>` and `--primary-color <color>`, and `--single-file`, before or after the workspace path, and reads `RENDERIZR_WORKSPACE` from the environment when you pass no workspace. It takes the build's workspaces too, files, URLs and folders, through the same set loader, and shows the set's landscape scoped workspace: `pnpm dev -- test/__fixtures__/enterprise`. It takes the workspace's `renderizr.*` branding properties the way `pnpm render` does, and prints the same branding notices. Vite's own options, such as `--port 5174`, go before the `--`. Git tracks the fixtures, so `git status` shows whether anything changed one while you looked. When no fixture shows your change, add one in the same pull request.

The dev server watches every local file it loaded: the workspace files you name, the members of each folder you name and the `file:///` links it followed. For a `workspace.dsl`, it watches the DSL's folder and every file the DSL reads outside it, through `workspace extends`, `!include`, `!docs`, `!adrs` and `!script`. It watches no URL. On a change, it runs the set loader again and reloads the page. Only a DSL that reads the changed file goes back to Structurizr's tools; every other DSL keeps its last export. A DSL that names a path the dev server can't follow, such as `!include ${SHARED}/people.dsl` or a script that reads files of its own, goes back to the tools on every change.

When the set doesn't load, the server keeps running and the page keeps the last set that did. The error shows in a toast at the bottom right, with the output of Structurizr's tools or the reason the set failed, until the next set loads. When no set has loaded yet, the error shows in place of the canvas. A change to the landscape scoped workspace's name or branding restarts the dev server, which compiles them into the page.

To build what users get, run the production build:

```bash
pnpm render architecture/workspace.json --single-file
```

`pnpm render` runs `tsc` first, so a type error fails the build before Vite starts, then writes into `./structurizr-output` unless `--out` says otherwise. It takes its arguments with no `--`. Open `structurizr-output/index.html` in a browser to look at the result; a single file needs no server.

## pnpm scripts reference

Run every script from the repository root.

| Command                                    | What it does                                                                                                                                                                                                    |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                 | Serves a workspace with Vite and hot reload, as [Local development](#local-development) shows                                                                                                                   |
| `pnpm render <workspace> [options]`        | Type-checks, then runs the production build. It takes the CLI's [options](02-usage.md#options)                                                                                                                  |
| `pnpm render export <workspace> [options]` | Type-checks, then runs [`renderizr export`](#renderizr-export)                                                                                                                                                  |
| `pnpm preview`                             | Builds `architecture/workspace.json` and serves the output with `vite preview`                                                                                                                                  |
| `pnpm test`                                | `node --test` over `scripts/*.test.js`, `scripts/export/*.test.js` and `scripts/mermaid/*.test.js` (the build pipeline) and `test/*.test.js` (the app), then `test/acceptance.test.js` on its own               |
| `pnpm test:coverage`                       | The test suite with V8 coverage                                                                                                                                                                                 |
| `pnpm test:parity`                         | Compares `renderizr export` with the toolbar's export in headless Chrome, view by view, in Arimo and Inter, light and dark. It needs Chrome, and the network on a cold font cache                               |
| `pnpm test:structurizr`                    | Runs edit mode's DSL pipeline against the Structurizr tools that `STRUCTURIZR_CLI` names, and skips itself when it is not set                                                                                   |
| `pnpm typecheck`                           | Type-checks `src/`                                                                                                                                                                                              |
| `pnpm lint`                                | Runs `biome ci .`: lint and format, never fixing, failing on any finding. CI and the pre-commit hook run the same check                                                                                         |
| `pnpm format`                              | Lint and format, fixing what Biome can fix in place                                                                                                                                                             |
| `pnpm lint:renovate`                       | Validates `renovate.json`                                                                                                                                                                                       |
| `pnpm architecture:merge`                  | Writes `architecture/workspace.json` again from `architecture/workspace.dsl` with Structurizr's tools, the way a DSL session of edit mode writes it. CI fails when the committed workspace differs from its DSL |
| `pnpm architecture:themes`                 | Points the hosted themes in `architecture/workspace.json` at the release that `VERSION` in `architecture/workspace.dsl` sets, with no Structurizr tools. `release.yml` runs it on each release pull request     |
| `pnpm fixtures:acceptance`                 | Merges the acceptance fixture's DSL into its `workspace.json` with Structurizr's tools                                                                                                                          |
| `pnpm fixtures:large`                      | Writes the large landscape fixture again from its generator                                                                                                                                                     |
| `pnpm mermaid:parser`                      | Writes `scripts/mermaid/parser.js` again from Mermaid's source at the release `MERMAID_VERSION` pins, as [The Mermaid parser](#the-mermaid-parser) describes                                                    |
| `pnpm hooks`                               | Installs the git hooks, once per clone                                                                                                                                                                          |
| `pnpm release:pr`                          | Opens or updates the release pull request with your own `gh` login, for maintainers                                                                                                                             |
| `pnpm release:tag`                         | Tags a merged release and creates its GitHub Release, for maintainers                                                                                                                                           |

The script that renders a workspace is `render`, never `build`. npm prepares a git dependency with a full `npm install --include dev` whenever its `package.json` has a `build`, `prepare`, `prepack`, `install`, `preinstall` or `postinstall` script, and that slows every cold `npx` by seconds. `scripts/install.test.js` fails when one of those names comes back.

`pnpm architecture:merge` and `pnpm fixtures:acceptance` find Structurizr's tools the way [edit mode](#structurizrs-tools-for-a-dsl-session) does: `STRUCTURIZR_CLI` as a whole command, or `structurizr-cli` on the `PATH`. CI checks what they write against the Structurizr version `.mise.toml` pins, and `mise install` puts that version on the `PATH` as `structurizr-cli`.

Biome is the only linter and the only formatter. It indents with 4 spaces, skips `architecture/` and the workspaces copied from Structurizr, and respects `.gitignore`; `biome.json` holds the rest.

## renderizr export

```bash
npx github:FormulaMonks/renderizr export <workspace|url|folder>... [options]
```

The subcommand writes an export of every view of the workspaces it takes, in Node, with no browser; [Export from the CLI](02-usage.md#export-from-the-cli) says when to reach for it. It takes the build's workspaces, a [set](02-usage.md#render-a-set) included, and `renderizr export --help` prints its options as text. In a clone, `pnpm render export` runs it with no `--`, against a versioned fixture:

```bash
pnpm render export test/__fixtures__/perspectives.json --dark-scheme --perspective Security
```

| Option                    | Effect                                                                                                                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-o, --out <dir>`         | Output folder, relative to the current directory. Default `structurizr-output`, as the build. The export creates it when missing and never empties it                                           |
| `--format <list>`         | Comma-separated formats, `svg` and `png`. Default `svg,png`                                                                                                                                     |
| `--view <keys>`           | Comma-separated view keys, spelled as the workspace spells them: export only those views. A key no workspace of the run has is a usage error, and the run writes nothing                        |
| `--dark-scheme`           | Also write each view in the dark scheme, as a `-dark` file. Light only when left out                                                                                                            |
| `--perspective <list>`    | Comma-separated perspective names, matched exactly. For each, also write every view that carries it, with `Perspective: <name>` in the title block. A view that carries none gets no extra file |
| `--font <family>`         | A Google Fonts family to measure the text in, embed in the SVG and draw the PNG in. Without it or `renderizr.font`, Arimo measures and draws, and the SVG embeds no font                        |
| `--font-weights <list>`   | Comma-separated weights. Default `400,700`                                                                                                                                                      |
| `--font-subsets <list>`   | Comma-separated subsets. Default `latin`                                                                                                                                                        |
| `--font-italic`           | Also fetch and embed the italic faces                                                                                                                                                           |
| `--primary-color <color>` | A CSS color that fills the nodes of a Mermaid diagram whose source sets no theme                                                                                                                |
| `--logo <path\|url>`      | Accepted and ignored, as are `--logo-alt <text>` and `--logo-href <url>`, so the build's flags serve the export                                                                                 |
| `-h, --help`              | Print the reference as text and exit                                                                                                                                                            |

`--font` and `--primary-color` take their values from the workspace's `renderizr.font` and `renderizr.primaryColor` when you leave them out, then from the landscape scoped workspace's in a set, as in [Branding from the workspace](02-usage.md#branding-from-the-workspace).

### File names

Each file is `<workspace>-<view key>[-<perspective>][-dark].<format>`, flat at the root of `--out`. The run writes or overwrites only these files and leaves everything else in the folder alone.

- **The workspace's name and the view key** go to kebab-case, with a camelCase key split at its capitals: the view `AutoFrame` of the workspace `Export Workspace` gives `export-workspace-auto-frame.svg`.
- **The perspective** is the perspective's name as a slug, the way element names become slugs: `Data Flow & Ownership` gives `-data-flow-ownership`. A name that leaves nothing as a slug adds no segment.
- **The scheme** adds `-dark` for the dark scheme and nothing for the light one, so `perspectives-context-security-dark.png` is the context view under the Security perspective in the dark scheme.

In a set, each file starts with its own workspace's name. The build empties `--out` and the export never does, so when both share the folder, run the build first and the export after it.

### The font cache

The export fetches its font from Google Fonts, Arimo included, through the same loader as the build. It keeps Google's CSS, the woff2 files and the static TTF faces it makes from them under `node_modules/.cache/renderizr/fonts/` in the nearest project: the first folder, walking up from the current directory, that holds a `package.json` with a `node_modules` folder beside it. Each entry is one folder per family, weights, subsets and italic, such as `inter_400-700_latin`. The site build shares the cache.

Entries never expire. To refresh them, delete the folder, and the next run fetches the font again:

```bash
rm -rf node_modules/.cache/renderizr
```

With no project `node_modules` above the current directory, as with `npx` outside a project or a global install, nothing caches: every run fetches the font, and says nothing about it. With no network and nothing cached, the run fails and names the font it needs.

### Messages and exit status

The run prints `Wrote <out>/<file>` on stdout for each file it writes. Everything else goes to stderr, naming the view by its key. In a set, a view reads `<key> (<workspace name>)`, since two workspaces can share a key.

| Message                                                                                    | When                                                                                                                                       |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `Skipped <key>: an image view has no export`                                               | An image view shows a picture. A Mermaid diagram exports                                                                                   |
| `Skipped <key>: <reason>`                                                                  | The run cannot draw the view, for the reason it names                                                                                      |
| `Failed <key>: <reason>`                                                                   | Drawing or writing one of the view's files failed. The run goes on with the other views                                                    |
| `No workspace has the view(s) <keys>.`                                                     | A `--view` key matches no view of the run's workspaces. The usage follows, and the run writes nothing                                      |
| `warning: view <key> of <workspace>: <family> has no glyph for <characters>, …`            | A label holds characters the font's faces lack. The PNG draws them in a system font, and the warning suggests `--font-subsets` or `--font` |
| `warning: view <key> of <workspace>: the export cannot load <families>, …`                 | A Mermaid source names a system family, such as `Georgia`. Its text measures and draws in the run's font                                   |
| `warning: could not inline <url> …`                                                        | An element icon failed to download. The SVG keeps its URL, and the PNG leaves it blank                                                     |
| `renderizr export fetches the font <family> from Google Fonts, and could not reach it (…)` | The network is down and the cache holds no copy of the font. The run stops                                                                 |

The warnings print once per view, after its files, and leave the exit status alone. The exit status is 0 when every view that has an export wrote its files, and 1 when any view failed, on a usage error, or when the font cannot be fetched.

## Structurizr's tools for a DSL session

Renderizr never parses DSL. A DSL session runs Structurizr's own tools: `merge -workspace workspace.dsl -layout workspace.json`, which lays the saved layout over the model as Structurizr Local does, or `export` on the first run, while no `workspace.json` exists yet. A build that takes a `workspace.dsl` runs `export -format json` on it with the same tools, from an empty temporary folder, and fails naming the file when it finds none; see [Render a set](02-usage.md#render-a-set). Edit mode and the build find the tools in this order:

1. The `STRUCTURIZR_CLI` environment variable, read as a whole command.
2. `structurizr-cli` on your `PATH`.

The tools need Java 21 to 25; Groovy `!script` blocks fail on Java 26. Edit mode works with the 2026 distribution (`structurizr.war` and the `structurizr/structurizr` Docker image, where every tool is a subcommand) and with the archived `structurizr-cli` 2025.11.09.

```bash
STRUCTURIZR_CLI="java -jar ~/bin/structurizr.war" npx github:FormulaMonks/renderizr edit ./architecture
```

With Docker and no Java on your machine:

```bash
STRUCTURIZR_CLI='docker run --rm -v "$PWD:/usr/local/structurizr" structurizr/structurizr' npx github:FormulaMonks/renderizr edit ./architecture
```

Edit mode runs the command through the shell from the DSL's folder, so `$PWD` in single quotes expands there and the container mounts that folder. A build runs it from an empty temporary folder, which is all such a container mounts, so a build with a `workspace.dsl` needs the tools on Java. The tools write into a temporary `.renderizr-*` folder beside the DSL, which edit mode deletes after each run, and never write `workspace.json` themselves.

When a DSL change breaks the parse, the terminal prints the tools' output and the page shows the error over the last workspace that parsed, which stays editable. The next good run clears it.

Two behaviors come from Structurizr and stay as Structurizr has them:

- **The id fallback.** `merge` carries each element's position over by its canonical name and falls back to its id. When a DSL change renames an element and shifts the ids of others, `merge` can hand the renamed element another element's position. Check the views after a rename.
- **Unwatched includes.** Edit mode watches every file under the DSL's folder, except `workspace.json`, dot folders and `node_modules`. A file that `!include` pulls in from outside that folder goes unwatched, as in Structurizr Local: save a file inside the folder to run the tools again.

## Mermaid diagram notices

The build prints two kinds of notice about [Mermaid diagrams](02-usage.md#mermaid-diagrams), both on stderr, both naming the image view's key, and finishes either way. `pnpm dev` and edit mode print them to the terminal too.

A diagram Renderizr can't draw prints its reason, and the page shows the same text in place of the canvas: `Mermaid diagram "<key>": <reason>.`

| Reason                                                           | When                                                                                                                                                                                      |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the image view carries no Mermaid source                         | A content field names the Mermaid server's `/svg/` or `/img/` path but holds nothing Renderizr can decode as text                                                                         |
| a parse error at line N: …                                       | Mermaid's own grammar stops on the source. The line counts from the top of the `.mmd` file, frontmatter included, and the message says what the parser stopped after                      |
| the content fields disagree                                      | The image view fills more than one of `content`, `contentLight` and `contentDark`, and they hold different sources once CRLF becomes LF, or one holds a picture beside the Mermaid source |
| an edge to a subgraph isn't something Renderizr draws yet        | An edge starts or ends at a subgraph. Such an edge carries meaning, so the build fails the whole diagram                                                                                  |
| the arrow end "…" isn't something Renderizr draws yet            | An edge ends in a marker that matches no End marker. Renderizr draws a flowchart's arrows, circles and crosses                                                                            |
| the cardinality "u" (parent) isn't something Renderizr draws yet | An ERD relationship ends in Mermaid's parent cardinality (`u\|`), which matches no End marker                                                                                             |
| an ERD subgraph isn't something Renderizr draws yet              | An ERD groups entities in a `subgraph`                                                                                                                                                    |

A diagram that draws but uses what Renderizr leaves out prints one warning that lists it, each entry once, in this order: the config's entries, then the subgraphs' and nodes' (an ERD's entities), then the links', then the classes': `Image view "<key>": Renderizr supports only a subset of Mermaid styling; ignored: <entries>`.

| Entry                                                                                    | What Renderizr does instead                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `theme "<name>"`                                                                         | Draws Mermaid's `default` theme in place of a theme Mermaid doesn't know                                                                                                                                         |
| `theme colors`                                                                           | Draws the silent look when Mermaid's theme code can't read a theme variable's color, such as `#12345`                                                                                                            |
| A theme variable, such as `mainBkg`                                                      | Derives the palette without a theme variable that [Styles](02-usage.md#styles) doesn't list, or on a sequence diagram that [Sequence diagrams](02-usage.md#sequence-diagrams) doesn't list                       |
| `look`                                                                                   | Draws Mermaid's `classic` look in place of `handDrawn` or `neo`                                                                                                                                                  |
| `htmlLabels`                                                                             | Draws every label as plain text lines, whatever `htmlLabels` says; also named for a label that holds HTML, as Structurizr's `mermaid <viewKey>` writes it                                                        |
| `layout: elk`                                                                            | Lays the diagram out with Dagre, since Renderizr doesn't bundle ELK                                                                                                                                              |
| `elk.<option>`                                                                           | Leaves out each ELK option                                                                                                                                                                                       |
| A CSS property, such as `opacity`                                                        | Leaves out a property that a node's or subgraph's `style`, a `classDef` or a `linkStyle` sets and that [Styles](02-usage.md#styles) doesn't list. A link's `fill:none` names nothing, since a line draws no fill |
| `shape "<name>"`                                                                         | Draws a rectangle in place of a stadium, subroutine, asymmetric, parallelogram, trapezoid or double circle node, or of any other `@{ shape }` name                                                               |
| `invisible links`                                                                        | Leaves each `~~~` link out of the drawing and the layout                                                                                                                                                         |
| `link length`                                                                            | Lays a longer link (`--->`) out as an ordinary one                                                                                                                                                               |
| `animate`                                                                                | Draws an edge whose metadata sets `animate` (`e1@{ animate: true }`) as a still line                                                                                                                             |
| `animation`                                                                              | Draws an edge whose metadata sets `animation` (`e1@{ animation: fast }`) as a still line                                                                                                                         |
| `Markdown strings`                                                                       | Draws the text of a Markdown string without its emphasis                                                                                                                                                         |
| `fa: icons`                                                                              | Draws a label without its Font Awesome icons                                                                                                                                                                     |
| `click callbacks`                                                                        | Leaves out a `click` line that calls a function (`click A callback`, `click A call notify()`); a `click` link still leads where it says                                                                          |
| `curve`                                                                                  | Draws a sequence diagram's messages as straight lines, whatever `curve` says                                                                                                                                     |
| `sequence.<text>FontSize`, `sequence.<text>FontFamily`, such as `sequence.actorFontSize` | Draws that sequence text at the size and in the family the top-level `fontSize` and `fontFamily` give                                                                                                            |
| `messageMargin`                                                                          | Spaces a sequence diagram's messages as Renderizr's layout does                                                                                                                                                  |
| `participant type "<type>"`                                                              | Draws a sequence diagram's `boundary`, `control`, `entity` or `collections` participant as the participant box                                                                                                   |
| `half arrows`                                                                            | Draws a sequence diagram's half arrow as a whole one at the end the syntax puts it: a solid half head as an arrow, a barb as an open arrow                                                                       |

## View properties

Renderizr reads one view property of its own, under the `renderizr.` prefix its [branding properties](02-usage.md#branding-from-the-workspace) use. Structurizr reads it as an ordinary property and draws the view as usual.

| Property          | On                | Holds                                                                                                                                                                                                                                   |
| ----------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `renderizr.style` | A deployment view | The [provider style](02-usage.md#provider-styles) to draw the view in: `aws`, `google-cloud`, `azure`, `oracle-cloud`, `kubernetes`, `openshift` or `self-hosted`, or a comma-separated list of them, with spaces around commas allowed |

## Provider style warnings

The build prints a warning about `renderizr.style` on stderr, once per view, and finishes either way. `pnpm dev`, edit mode and `renderizr export` print the same warnings, since each loads the workspace the way the build does.

| Warning                                                                                                                                                                                           | When                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `View "<key>": renderizr.style names unknown provider style "<name>" (valid names: aws, google-cloud, azure, oracle-cloud, kubernetes, openshift and self-hosted), so the view draws in <names>.` | A deployment view names a style Renderizr doesn't know, beside one it knows. The view draws in the names that remain |
| `View "<key>": renderizr.style names unknown provider style "<name>" (valid names: …), so the view draws as it would with no provider style.`                                                     | A deployment view names no style Renderizr knows. The view draws in the C4 look                                      |
| `View "<key>": renderizr.style applies to deployment views only, so this view ignores it.`                                                                                                        | Any other view carries the property. The view draws as it would without it                                           |

With more than one unknown name, the warning says `styles` and lists them all: `"amazon" and "gcp"`.

A view with a provider style draws an element that has no icon with a bundled fallback icon for its element type (see [Provider styles](https://github.com/FormulaMonks/renderizr/blob/main/docs/provider-styles.md)). The build prints one notice per such view on stderr that names the view and every element it drew with a fallback icon, and edit mode prints it too. The notice never fails the build. Give each element an icon through a theme or an element style to silence it.

## Element links to documents

An element link, a relationship's link or a Mermaid flowchart node's `click` link can lead to the sections and decisions of any documentation scope: the workspace's, or those of a software system, a container or a component.

| Link                                                           | Leads to                                                                                              |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `{workspace}/documentation#<section>`                          | The workspace's section `<section>`                                                                   |
| `{workspace}/documentation/<name>[/<name>[/<name>]]#<section>` | The section `<section>` of the element at that name path                                              |
| `{workspace}/decisions#<id>`                                   | The workspace's decision `<id>`                                                                       |
| `{workspace}/decisions/<name>[/<name>[/<name>]]#<id>`          | The decision `<id>` of the element at that name path                                                  |
| `#/?page=docs&section=<slug path>/<section>`                   | The section `<section>` of the documentation scope at `<slug path>`                                   |
| `#/?page=adrs&adr=<slug path>/<id>`                            | The decision `<id>` of the documentation scope at `<slug path>`                                       |
| `#/?page=adrs&filter=<slug path>`                              | The decisions index, narrowed to the documentation scope at `<slug path>`, or `*` for the workspace's |

The name path follows Structurizr's: one element name per segment, from the software system down, so `Internet Banking System/API Application` names a container. Names match as written or percent-encoded (`Internet%20Banking%20System`), ignoring case, and `*` names the workspace. A page on Structurizr's own hosts, such as `https://structurizr.com/share/1234/documentation/Internet%20Banking%20System#01-context`, reads the same way. The fragment holds a section id, the section's file name without `.md`, or a decision id.

An element's documents have addresses of their own: the documentation scope's slug path rides in front of the document's id, one segment per element from the software system down, each the slug of the element's name (ADR 30). `?page=docs&section=internet-banking-system/api-application/01-overview` opens a section of the API Application container, and `?page=adrs&adr=internet-banking-system/3` a decision of the Internet Banking System software system. The workspace's own documents add no slug path, so `?page=docs&section=01-about` and `?page=adrs&adr=1` keep the addresses they always had.

A link that names a document a documentation scope lacks still leads somewhere:

- An unknown section or decision in a known documentation scope opens that scope's first section, or its newest decision. For the workspace's own, it opens the page as before.
- A name path or slug path that names no documentation scope, or an element that carries no sections (or no decisions), opens the documentation page (or the decisions page) where it lands on its own.
- When no documentation scope carries sections (or decisions), the link leads nowhere, and a page on Structurizr's hosts opens there in a new tab.

## Embedded views

The build turns each image of a section or a decision that embeds a view into a diagram card: a link to the view's address, `#/?page=diagrams&view=<key>`, that names the view's type ("System context view", "Container view", …) and its title. The title is the view's own, else the name Structurizr gives it (`System Context View: Internet Banking System`), as the diagrams page's header shows it. The card is plain HTML, so it works in every documentation scope and every build, the single file included.

| Source                                                                                                        | Opens                                               |
| ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `embed:<key>`                                                                                                 | `#/?page=diagrams&view=<key>`                       |
| `embed:<key>{perspective=<name>}`                                                                             | `#/?page=diagrams&view=<key>&perspective=<name>`    |
| `embed:<key>{type=graph}`, `embed:<key>{type=tree}`                                                           | `#/?page=diagrams&view=<key>`, as the page draws it |
| `…/workspace/<id>/images/<key>.png`, `…/share/<id>/images/<key>.png`, `…/share/<id>/<token>/images/<key>.png` | `#/?page=diagrams&view=<key>`                       |

- **Parameters** in braces are read only when no view has the whole string as its key, as Structurizr reads them, so a view keyed `Odd{type=graph}` stays that view. Several parameters go in one pair of braces, separated by commas: `{type=graph,perspective=Security}`.
- **A published PNG** embeds a view only when `<id>` is the workspace's `id`. A published PNG of another workspace stays an ordinary image, which needs the network to show.
- **Keys** come from the workspace that holds the section, so an element's documentation embeds the workspace's views, and another workspace's key in a set reads as a key the workspace lacks.
- **A key the workspace lacks** shows a note in the card's place: "This workspace has no view with the key `<key>`."
- **A color-scheme fragment**, `#gh-dark-mode-only` or `#gh-light-mode-only` at the end of an embed, shows its card or note in that color scheme only, the way it shows an image.

## Mermaid blocks

Before the build reads Mermaid diagrams, it adds an image view for each flowchart, ERD or sequence diagram block in a section or a decision, and the section shows a diagram card in the block's place. The card names the diagram's type ("Flowchart", "Entity relationship diagram" or "Sequence diagram") and its title, and links to the view's address, `#/?page=diagrams&view=<key>`.

| Block in                            | Key                             | Example                                  |
| ----------------------------------- | ------------------------------- | ---------------------------------------- |
| A section of the workspace          | `<section>/<title>`             | `05-flows/checkout-flow`                 |
| A decision of the workspace         | `decision-<number>/<title>`     | `decision-2/context`                     |
| A section or decision of an element | `<slug path>/<section>/<title>` | `internet-banking-system/05-flows/login` |

- **`<section>`** is the section's id without its extension, and `<title>` the slug of the diagram's title, so `Checkout flow (2)` gives `checkout-flow-2`. A key another view already holds takes `-2`, then `-3`. Reordering blocks keeps each key, and retitling one changes it.
- **The title** is the source's own `title` (frontmatter, or a sequence diagram's `title`), else the heading above the block, else the section's or decision's title. A title that repeats within one section or decision takes " (2)", " (3)".
- **The view** is an image view whose `content` encodes the source under `mermaid.url`, `https://mermaid.ink` when the workspace names none, with the element of its documentation scope as its element. It keeps Mermaid's own view type, and the drawer sorts it among the image views the way Structurizr sorts them, created after the workspace's own views.
- **The way back**: the diagram's subtitle reads "From the documentation:" and links to the section and the heading above the block, `#/?page=docs&section=<section>&subsection=<heading>`, or to the decision, `#/?page=adrs&adr=<number>`.
- **A type Renderizr doesn't draw** shows a note in the card's place, "Renderizr doesn't draw Mermaid `<type>` diagrams. It draws flowcharts, entity relationship diagrams and sequence diagrams.", above the source. A source longer than four lines shows its first lines fading out, and a click opens it whole.
- **A block that fails to parse** shows the same note with the parse error, "Renderizr can't draw this Mermaid flowchart: a parse error at line 2: the source ends too early.", and the build warns once: `Mermaid block under "<section> › <heading>": <reason>.`

## The Mermaid parser

The build reads Mermaid source with `scripts/mermaid/parser.js`: Mermaid's own flowchart, ERD and sequence grammars and db classes, its frontmatter and directive reader and its theme code, cut loose from the rest of Mermaid and bundled into one ES module with Mermaid's MIT notice at the top. Only the build runs it; the page never carries it, and `mermaid` never enters Renderizr's dependencies.

`pnpm mermaid:parser` writes the file again. It checks out Mermaid's source at the tag that `MERMAID_VERSION` in `scripts/mermaid/generate/index.js` pins, installs its bundling tools into a folder of its own under the system's temporary folder, and bundles the reader with the stand-ins in `scripts/mermaid/generate/`. Two runs at one pin write the same bytes on any machine. It needs `git`, `npm` and the network.

Renovate raises the pin as a dependency update and never merges it on its own: run `pnpm mermaid:parser` on its branch, commit the parser it writes and check the Mermaid fixtures under `test/__fixtures__/` before it merges.

## Project layout

| Path                                                           | What lives there                                                                                                                       |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/`                                                     | The build pipeline and edit mode's server, in plain ESM JavaScript that Node runs with no build step                                   |
| `scripts/build.js`                                             | The CLI entry point: checks the Node version, then loads `scripts/main.js`                                                             |
| `scripts/node-version.js`                                      | The Node floor and the check against it, with no imports so it loads on any Node                                                       |
| `scripts/main.js`                                              | Parses arguments, loads assets and runs Vite, or starts edit mode                                                                      |
| `scripts/cli.js`                                               | Option definitions and `--help`, for the build, `renderizr edit` and `renderizr export`                                                |
| `scripts/export/index.js`                                      | `renderizr export`: the runs over every view, the file names, the messages and the exit status                                         |
| `scripts/export/engine.js`                                     | Bundles the page's export code in `src/engine/react-flow/export-view.ts` once per run, so Node draws the view as the toolbar does      |
| `scripts/export/text.js`, `scripts/export/raster.js`           | Measuring text with fontkit, and drawing the PNG with resvg                                                                            |
| `scripts/export/warnings.js`                                   | The export's warnings for missing glyphs, unloadable families and a cold cache offline                                                 |
| `scripts/fonts.js`, `scripts/font-cache.js`                    | Turning a fetched woff2 into the static TTF faces resvg reads, and the font cache                                                      |
| `scripts/assets.js`                                            | Fetching and embedding the workspace, themes, element icons, logo and font                                                             |
| `scripts/themes.js`                                            | Recognizing a hosted theme's URL and finding its copy in `themes/`                                                                     |
| `scripts/branding.js`                                          | Choosing the branding from the flags and the workspace's `renderizr.*` properties, shared by the build, edit mode and the dev server   |
| `scripts/edit.js`, `scripts/edit-plugin.js`                    | Edit mode: the session a path opens, the local server and its save endpoint                                                            |
| `scripts/dsl-pipeline.js`, `scripts/structurizr-tools.js`      | Running Structurizr's tools on a `workspace.dsl`                                                                                       |
| `scripts/workspace-writer.js`, `scripts/structurizr-schema.js` | Writing `workspace.json` the way Structurizr does                                                                                      |
| `scripts/config.js`                                            | The Vite configuration, shared with the dev server                                                                                     |
| `scripts/plugins.js`                                           | Build plugins: branding injection and single-file inlining                                                                             |
| `scripts/escapes.js`                                           | Rewrites the escape sequences a Claude artifact upload rejects, and fails the build if any survive                                     |
| `scripts/artifact.js`                                          | `--artifact`: the shell, the runtime under fixed names, the workspace payloads and the manifest                                        |
| `scripts/short-lines.js`                                       | Keeps every line a build writes short, so Claude can read any file a range of lines at a time                                          |
| `scripts/ast.js`                                               | Walking a chunk's syntax tree, for `scripts/escapes.js` and `scripts/short-lines.js`                                                   |
| `scripts/mermaid/`                                             | Reading the Mermaid source an image view carries: decoding it, the generated parser and the plain model of each diagram the page draws |
| `vite.config.ts`                                               | The dev server only; the production build goes through `scripts/build.js`                                                              |
| `src/`                                                         | The page that ships in the output, in TypeScript, bundled by Vite                                                                      |
| `src/model/`                                                   | The typed workspace model and style resolution, ported from Structurizr, and `resolveView`                                             |
| `src/engine/`                                                  | The React Flow engine: the diagram contract in `index.ts`, geometry, layout and the island                                             |
| `src/pages/`, `src/components/`                                | The diagrams, documentation and decisions pages, and the parts they share                                                              |
| `test/`                                                        | Tests for `src/`, and the DOM and module hooks they run on in `test/support/`                                                          |
| `test/__fixtures__/`                                           | Versioned workspaces for tests and for checking changes in the dev server                                                              |
| `themes/`                                                      | The hosted themes, which the package carries and jsDelivr serves at each release tag                                                   |
| `architecture/`                                                | Renderizr's own workspace, which this site renders                                                                                     |

The model layer in `src/model/` reads the workspace: a typed port of Structurizr's workspace model and style resolution, and `resolveView`, which turns any view key into a concrete view. `src/engine/geometry/` and `src/engine/layout/` are plain functions over that view: boundaries, shapes, unplaced elements, routes, and Dagre for automatic layout. The island in `src/engine/react-flow/` is a React root built on [React Flow](https://reactflow.dev) that draws the result inside the diagram target and nowhere else, and `src/engine/index.ts` is the only way in: `mountEngine` and the `Engine` it returns. The rest of the page stays plain TypeScript.

`scripts/` stays JavaScript and `src/` stays TypeScript. `tsconfig.json` includes only `src`, so the tests in `scripts/` are what guard the pipeline.

## Adding a test

Tests use the Node built-in runner. Put a test where its subject lives:

| Testing                | Put it in                                      | Import                                                                                                              |
| ---------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Anything in `scripts/` | `scripts/<module>.test.js`, next to the module | The module directly: `import { parseCliArgs } from "./cli.js"`                                                      |
| Anything in `src/`     | `test/<subject>.test.js`                       | Through `test/support/ts.js`, which installs the DOM and the TypeScript hooks: `await importSrc("components/menu")` |

`pnpm test` picks up a new file ending in `.test.js` in either folder with nothing to register. `scripts/escapes.test.js` and `test/menu.test.js` are good models to copy.

The DOM in `test/support/dom.js` is a purpose-built subset, and its selector engine throws on any selector it does not implement. When valid CSS a component ships fails there, extend `dom.js` and add a case to `test/dom.test.js`. Timers and animation frames are fake: nothing deferred runs until a test calls `dom.runTimers()`.

`test/e2e.test.js` runs a real `--single-file` build in headless Chrome, and `test/acceptance.test.js` holds the engine's drawing of every acceptance view to the rules in `test/support/engine-checks.js`. Both skip themselves when the machine has no Chrome.
