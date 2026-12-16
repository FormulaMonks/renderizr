# Contributing to Renderizr

Thanks for being here. This document aims to take you from a fresh clone to a merged pull request without needing to ask anyone a question. If it fails at that, that is a bug in this file — [open an issue](https://github.com/FormulaMonks/renderizr/issues/new/choose) and say where it lost you.

We expect everyone taking part to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Questions about _using_ Renderizr belong in [SUPPORT.md](SUPPORT.md); security problems belong in [SECURITY.md](SECURITY.md), and you must never file them as public issues.

The [architecture site](https://formulamonks.github.io/renderizr/) carries a shorter version of this guide under _Contributing_, next to Renderizr's views and decisions. This file goes into more depth; when the two disagree, fix whichever one is wrong.

## Table of contents

- [Prerequisites](#prerequisites)
- [Get the code](#get-the-code)
- [Install](#install)
- [The commands](#the-commands)
- [Branches](#branches)
- [Commits](#commits)
- [The git hooks](#the-git-hooks)
- [Project layout](#project-layout)
- [Adding a test](#adding-a-test)
- [Pull requests](#pull-requests)
- [How a review goes](#how-a-review-goes)
- [How a release happens](#how-a-release-happens)

## Prerequisites

| Tool | Version        | Why                                                                                                                                                                                                                                                                                                                 |
| ---- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node | 22.13 or newer | One floor for running Renderizr and for developing it: `package.json` declares it in `"engines": { "node": ">=22.13" }`, `scripts/build.js` checks it before it loads the build, and pnpm 11 needs it because it imports `node:sqlite`. [ADR 27](architecture/decisions/0027-support-node-from-22-13.md) records it |
| pnpm | 11             | The lockfile is `pnpm-lock.yaml` and `pnpm-workspace.yaml` carries the build allow-list. npm and yarn will appear to work and will drift the lockfile                                                                                                                                                               |
| git  | any            | To clone the repository                                                                                                                                                                                                                                                                                             |

That is the whole list. No IDE is required, no JDK, no global CLI.

Development happens on Node 26, which `.mise.toml` and `.nvmrc` pin and the committed `mise.lock` resolves. If you have [mise](https://mise.jdx.dev) installed, `mise install` in the repository root gets you the exact Node and pnpm the maintainers use, plus Java 21 and the Structurizr version CI checks against:

```bash
mise install     # optional; installs Node 26, pnpm, Java 21 and Structurizr per .mise.toml + mise.lock
```

If you would rather not install mise, use any Node 22.13+ and pnpm 11 you already have. Nothing in the build reads mise.

`pnpm architecture:merge`, `pnpm fixtures:acceptance` and `pnpm test:structurizr` need Structurizr's tools, and CI compares what the first two write byte for byte against the version `.mise.toml` pins. `mise install` puts that version on the `PATH` as `structurizr-cli`, so the scripts find it with no `STRUCTURIZR_CLI`. Another version writes the files differently, and CI fails.

`.vscode/extensions.json` recommends the [Biome](https://biomejs.dev) extension and `.vscode/settings.json` wires up format-on-save. Both are conveniences — Biome has editor plugins for Zed, JetBrains, Neovim and others, and `pnpm exec biome check --write .` covers you from any editor at all.

## Get the code

```bash
git clone https://github.com/FormulaMonks/renderizr.git
cd renderizr
```

The clone holds everything the tests need. The Big Bank plc, groups and Amazon Web Services workspaces the acceptance harness draws are unmodified copies from [structurizr/structurizr](https://github.com/structurizr/structurizr), committed under `test/__fixtures__/`. The repository has no submodule, because npm clones a git dependency with `--recurse-submodules`, and every cold `npx github:FormulaMonks/renderizr` would download it before the CLI starts. `scripts/install.test.js` fails if one comes back.

## Install

```bash
pnpm install
pnpm hooks      # once per clone — installs the git hooks
```

`pnpm hooks` is a separate step rather than a `prepare` script on purpose. `prepare` runs when a package manager installs a package from a git URL, and `npx github:FormulaMonks/renderizr` is exactly that — so a `prepare` script here would run husky inside every consumer's install tree, in a directory that is usually not a git repository at all. Contributors are the only people who want the hooks, so installing them is opt-in and costs you one command.

You can confirm it took:

```bash
git config --get core.hooksPath   # should print .husky/_
```

## The commands

Run every command below from the repository root.

| Command                              | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                           | Vite dev server on <http://localhost:5173>, rendering this repository's own workspace (`architecture/workspace.json`)                                                                                                                                                                                                                                                                                                                                      |
| `pnpm dev -- path/to/workspace.json` | Same, against a workspace of your choice — a local path or a URL                                                                                                                                                                                                                                                                                                                                                                                           |
| `pnpm render <workspace> [flags]`    | Type-checks with `tsc`, then runs the real production build into `./structurizr-output`                                                                                                                                                                                                                                                                                                                                                                    |
| `pnpm test`                          | `node --test` over `scripts/*.test.js` (the build pipeline) and `test/*.test.js` (the app), then `test/acceptance.test.js` on its own                                                                                                                                                                                                                                                                                                                      |
| `pnpm exec biome check .`            | Lint + format check, reports only                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `pnpm exec biome check --write .`    | Lint + format, fixes in place                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `pnpm exec biome ci .`               | Exactly what the pre-commit hook and CI run: check, never fix, non-zero on any finding                                                                                                                                                                                                                                                                                                                                                                     |
| `pnpm exec tsc --noEmit`             | Type-check `src/` on its own                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `pnpm fixtures:large`                | Write `test/__fixtures__/large-landscape.json` again from its generator, `test/support/large-landscape.js`                                                                                                                                                                                                                                                                                                                                                 |
| `pnpm fixtures:acceptance`           | Merge `test/__fixtures__/acceptance/workspace.dsl` into the `workspace.json` beside it, which holds the fixture's layout, with Structurizr's tools (`STRUCTURIZR_CLI` as a whole command, such as `java -jar structurizr.war`, or `structurizr-cli` on the `PATH`), then format it. CI runs it with the pinned `structurizr.war` and fails when the committed fixture differs                                                                              |
| `pnpm architecture:merge`            | Write `architecture/workspace.json` again from `architecture/workspace.dsl` the way a DSL session of `renderizr edit` writes it: `merge` with the committed file as the layout, through the same writer, so a file that matches its DSL stays byte for byte. It takes `STRUCTURIZR_CLI` as `pnpm fixtures:acceptance` does. CI runs it with the pinned `structurizr.war` and fails when the committed workspace differs, because GitHub Pages publishes it |
| `pnpm architecture:themes`           | Point the hosted themes in `architecture/workspace.json` at the release that `VERSION` in `architecture/workspace.dsl` sets, with no Structurizr tools. `release.yml` runs it on each release pull request                                                                                                                                                                                                                                                 |

### Dev server

```bash
pnpm dev                                  # this repo's workspace
pnpm dev -- ../some-project/workspace.json
pnpm dev -- https://example.com/workspace.json
pnpm dev -- test/__fixtures__/edge-routing.json
RENDERIZR_WORKSPACE=./ws.json pnpm dev    # or set it in the environment
```

The dev server also accepts the branding flags `--logo <path|url>`, `--logo-alt <text>`, `--logo-href <url>`, `--font <family>` and `--primary-color <color>`, and `--single-file`, in any order before or after the workspace path. It takes the workspace's `renderizr.*` branding properties the way `pnpm render` does, through `scripts/branding.js`:

```bash
pnpm dev -- --font Inter --logo ./logo.svg architecture/workspace.json
pnpm dev -- architecture/workspace.json --font Inter
```

Always put `--` before the arguments. Without it, Vite reads them itself and stops on any option it does not know: `pnpm dev test/__fixtures__/edge-routing.json --font Inter` exits with ``Unknown option `--font` ``.

`vite.config.ts` reads only the arguments after `--`, so Vite's own options go before it: `pnpm dev --port 5174 -- test/__fixtures__/enterprise`. Every argument after it that is neither a flag nor the value of a branding flag goes to the set loader, as in the build: a file, a URL or a folder. It reads `RENDERIZR_WORKSPACE`, a single file, URL or folder, only when you pass no such argument, so `RENDERIZR_WORKSPACE=ws.json pnpm dev -- --font Inter` loads `ws.json`.

The dev server watches the set and reloads the page on every change, and shows a set that doesn't load in an error toast; [Local development](architecture/docs/04-reference.md#local-development) says what it watches and when it runs Structurizr's tools again.

### Build

```bash
pnpm render architecture/workspace.json
pnpm render architecture/workspace.json --single-file --font Inter
pnpm render https://raw.githubusercontent.com/structurizr/structurizr/main/structurizr-export/src/test/resources/big-bank-plc.json
```

Output lands in `./structurizr-output` unless `--out` says otherwise. `pnpm render` runs `tsc` first, so a type error fails the build before Vite starts.

> [!NOTE]
> `pnpm render` needs no `--` separator, and takes one: `pnpm render -- <workspace> --flag` works too, since the CLI drops a leading `--` that pnpm forwards. `pnpm dev` _does_ want the separator, `pnpm dev -- <workspace>`, because Vite would otherwise try to interpret the path itself.

### Lint and format

Biome is the only linter and the only formatter: no ESLint, no Prettier. `pnpm lint` runs `biome ci .`, then `pnpm lint:comments`, which fails any comment longer than two lines. The settings that matter: 4-space indent, `architecture/` and the workspaces copied from Structurizr excluded, `.gitignore` respected. See `biome.json`.

```bash
pnpm exec biome check .            # what's wrong
pnpm exec biome check --write .    # fix what can be fixed
```

`pnpm lint:comments` reads its baseline, `scripts/lint/comments-baseline.txt`, of files whose long comments predate the check. A file may never gain one. Once you shorten some, `pnpm lint:comments --update` lowers its count; it never raises one.

`biome ci` never writes. When the pre-commit hook rejects your change, run `check --write` on the offending file and `git add` it again. The section below spells out the recipe.

## Branches

Name every branch `<type>/<issue>/<short-description>`, for example `feat/42/resolve-view` or `fix/57/hash-routes-under-file`.

- `<type>` is one of `feat`, `fix` or `chore`. Use `feat` for a new capability, `fix` for a bug and `chore` for everything else (docs, CI, refactors, dependencies, tooling).
- `<issue>` is the number of the GitHub issue the branch works on, without the `#`. When the work has no issue, leave the segment out: `chore/bump-biome`.
- `<short-description>` is a few lower-case words in kebab-case that say what the branch does.

## Commits

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org), and commitlint enforces them with `@commitlint/config-conventional` (see `commitlint.config.cjs`). The rules you will actually hit:

- The header is `type(optional-scope): subject` — for example `fix: stop emitting escapes a Claude artifact upload rejects`.
- Allowed types: `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style`, `test`. commitlint rejects anything else.
- The type must be lower-case, the subject must not be empty, and the subject must not end with a full stop.
- The header must be at most 100 characters.
- A breaking change is `feat!:` / `feat(cli)!:`, or a `BREAKING CHANGE:` footer, or both.

### Let czg write it for you

You do not have to remember any of that. Run `git commit` with **no** `-m` and the `prepare-commit-msg` hook launches [czg](https://cz-git.qbb.sh/cli/), an interactive prompt that composes a valid message:

```bash
git add -A
git commit          # czg takes over
```

Or invoke it directly, which also stages nothing behind your back:

```bash
pnpm exec czg
```

`.czrc` configures it: no emoji, no scope list (type a scope freely or choose `none`).

## The git hooks

Three hooks live in `.husky/`, and `pnpm hooks` installs all of them.

| Hook                 | Runs                          | Purpose                                                                                                                                                             |
| -------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prepare-commit-msg` | `pnpm exec czg --hook`        | Opens the interactive message prompt when you did not pass `-m`. Skips itself on amend, on rebase, and when a message is already set                                |
| `pre-commit`         | `pnpm exec lint-staged`       | Runs `biome ci` over staged `.json .ts .js .cjs .mjs .mts .css .tsx .jsx` files, and the comment check over staged code, CSS, YAML and shell (`.lintstagedrc.json`) |
| `commit-msg`         | `pnpm exec commitlint --edit` | Validates the message you just wrote                                                                                                                                |

### When a hook fails

**pre-commit — `Some errors were emitted while running checks` / `husky - pre-commit script failed (code 1)`**

Biome found a formatting or lint problem in a staged file. It printed a diff of what it wanted. Fix and re-stage:

```bash
pnpm exec biome check --write .
git add -A
git commit
```

If the finding is a lint rule rather than formatting, `--write` will not silence it — read the rule name in the output and fix the code. Do not add a blanket ignore; if the rule is genuinely wrong for this repository, say so in your PR and we will change `biome.json` instead.

**commit-msg — `✖ found N problems` / `husky - commit-msg script failed (code 1)`**

Your message is not a valid conventional commit; the output names the rule (`type-empty`, `subject-full-stop`, `header-max-length`, …). Your staged changes are untouched. Rewrite the message:

```bash
git commit          # czg will prompt you this time
```

If you already created the commit and only the message is wrong, `git commit --amend` re-runs the same check.

**Nothing happened and you expected a prompt**

`git config --get core.hooksPath` prints nothing → you have not run `pnpm hooks` in this clone.

### Turning a hook off

Each hook honors a per-clone git config switch, which is the polite way to opt out for a stretch of work (a long rebase, a scripted batch of commits):

```bash
git config custom.hooks.pre-commit false
git config custom.hooks.commit-msg false
git config custom.hooks.prepare-commit-msg false
git config --unset custom.hooks.pre-commit    # back on
```

`git commit --no-verify` skips `pre-commit` and `commit-msg` for a single commit.

Either way the checks still run in CI — the switches save you time locally, they do not lower the bar. Specifically: `biome ci` runs in the `static` job, and the `pr title` job runs the _same_ `commitlint.config.cjs` over your pull request **title**. That is the one message that has to be conventional no matter what you did locally, because a maintainer squash-merges every PR and the title becomes the squash commit, the one release-please reads. Individual commit messages inside the branch do not survive the squash, so a hook you skipped costs you nothing; a title you did not think about fails the build.

## Project layout

```
scripts/        the build pipeline — plain ESM JavaScript, no TypeScript, runs on Node
src/            the single-page app that ships in the output — TypeScript, bundled by Vite
test/           the tests for src/, plus the DOM and module-hook harness they run on
architecture/   Renderizr's own Structurizr workspace, which the dev server renders by default
public/         static files copied into every build (currently the favicon)
themes/         the hosted themes, which jsDelivr serves at each release tag (ADR 33)
```

| Path                              | What lives there                                                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `scripts/build.js`                | CLI entry point (`bin: renderizr`). Enforces the Node floor, then loads `scripts/main.js`                                            |
| `scripts/node-version.js`         | The Node floor and the check against it, with no imports so it loads on any Node                                                     |
| `scripts/main.js`                 | Parses arguments, loads assets and runs Vite, or starts edit mode                                                                    |
| `scripts/cli.js`                  | Option definitions and `--help` text                                                                                                 |
| `scripts/assets.js`               | Fetching and embedding the workspace, themes, element icons, logo and font                                                           |
| `scripts/themes.js`               | Recognizing a hosted theme's URL and finding its copy in `themes/`                                                                   |
| `scripts/branding.js`             | Choosing the branding from the flags and the workspace's `renderizr.*` properties, shared by the build, edit mode and the dev server |
| `scripts/config.js`               | The Vite configuration, shared by the build and the dev server                                                                       |
| `scripts/plugins.js`              | Build plugins: branding injection and single-file inlining                                                                           |
| `scripts/escapes.js`              | Rewrites escape sequences a Claude artifact upload rejects; fails the build if any survive                                           |
| `scripts/*.test.js`               | Tests for the build pipeline, next to the module each one covers                                                                     |
| `test/*.test.js`                  | Tests for `src/` — router, menu, pages, theme, markdown, plus an end-to-end build                                                    |
| `test/support/`                   | The harness those tests import: `dom.js`, `ts.js`, `vite-hooks.js`, `browser.js`, `history.js`                                       |
| `test/support/acceptance.js`      | The acceptance set (spec 15.3) and how each of its workspaces is built offline, for the acceptance harness and the contact sheet     |
| `test/support/engine-checks.js`   | The rules the acceptance harness holds every engine report to, as plain functions over numbers                                       |
| `test/support/large-landscape.js` | The seeded generator of the large fixture (spec 15.3); `pnpm fixtures:large` writes `test/__fixtures__/large-landscape.json` from it |
| `test/support/fixtures.js`        | What the fixture writers share: the model's people and software systems, and the format a committed fixture keeps                    |
| `test/contact-sheet.js`           | Screenshots every acceptance view into one HTML page for people to review; run by hand or by CI, never by `pnpm test`                |
| `src/main.ts`                     | App entry point                                                                                                                      |
| `src/components/`                 | Reusable UI: router, menu, navigation, theme, markdown renderer, scroll-spy                                                          |
| `src/pages/`                      | The three top-level pages: `diagrams`, `docs`, `adrs`                                                                                |
| `src/model/`                      | The typed workspace model and style resolution, ported from Structurizr, and `resolveView`                                           |
| `src/engine/`                     | The React Flow engine: the contract in `index.ts`, geometry, layout and the island                                                   |
| `src/types/`                      | Type declarations for the workspace's documentation shapes                                                                           |
| `vite.config.ts`                  | Dev server only — production goes through `scripts/build.js`                                                                         |

One rule follows from that shape: **`scripts/` is JavaScript, `src/` is TypeScript.** `tsconfig.json` includes only `src`, so `pnpm exec tsc --noEmit` will not type-check the pipeline; the tests in `scripts/` are what guard it. Keep `scripts/` plain ESM so `npx` can run it with no build step.

## Adding a test

Tests use the Node built-in runner — no Jest, no Vitest, no config. There are two directories, and which one a test belongs in follows from what it covers:

| Testing                                                                             | Put it in                                      | Imports                                                                                                                               |
| ----------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Anything in `scripts/` — the CLI, asset loading, the Vite config, the build plugins | `scripts/<module>.test.js`, next to the module | The module directly: `import { parseCliArgs } from "./cli.js"`                                                                        |
| Anything in `src/` — the router, the menu, a page, the markdown renderer            | `test/<subject>.test.js`                       | `test/support/ts.js`, which installs the DOM and the TypeScript hooks: `const { default: Menu } = await importSrc("components/menu")` |

`pnpm test` expands both globs, so it picks up a new file ending in `.test.js` in either directory with nothing else to register. The one exception is `test/acceptance.test.js`, which runs after the others, by itself (see below). Files under `test/support/` are the harness, not tests, and the glob does not match them.

### A pipeline test

Create `scripts/<module>.test.js` next to the module it covers:

```js
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCliArgs } from "./cli.js";

test("defaults the output directory", () => {
    const options = parseCliArgs(["workspace.json"]);
    assert.equal(options.out, "structurizr-output");
});
```

Then:

```bash
pnpm test
```

`scripts/escapes.test.js` is the model to copy — it drives table-style cases through a single `test()` per input and asserts on behavior rather than on internals.

Export the function you want to test from its module. Everything in `scripts/` is ESM, so this is a plain named export; there is no need to make the CLI's `main` path testable to test the parts.

### An application test

`src/` is TypeScript and the app expects a browser, so `test/support/` supplies both. Import it first — that is what installs the globals — then import the module under test through `importSrc`:

```js
import assert from "node:assert/strict";
import { importSrc, srcTest, stubElement } from "./support/ts.js";

const { default: Menu } = await importSrc("components/menu");

srcTest("renders one entry per view", () => {
    const element = stubElement();
    // …
    assert.equal(element.querySelectorAll("li").length, 3);
});
```

`test/menu.test.js` is the model to copy. Three things about the harness are worth knowing before you fight it:

- **The DOM in `test/support/dom.js` is a purpose-built subset, not jsdom.** It covers the parsing, selectors, events and window APIs `src/` actually uses, and it is itself tested by `test/dom.test.js`. Its selector engine **throws on any selector syntax it does not implement** rather than quietly matching nothing. That deliberate strictness is how the suite caught a `button:last-child` that silently stopped matching. So valid CSS that a component ships can still fail here. When it does, the fix is to extend the engine in `dom.js` and add a case to `test/dom.test.js` — never to rewrite the component's selector to something the harness happens to understand.
- **Timers and animation frames are fake.** Nothing deferred runs until a test calls `dom.runTimers()`, which is why the suite never sleeps.
- **`installDOM()` returns the same window for the whole process.** Use `dom.reset()` in a `beforeEach`; `history/hash` captures `document.defaultView` at import time and a second window would strand it.

`test/e2e.test.js` goes further and runs a real `--single-file` build in headless Chrome. It skips itself with a message when no Chrome-shaped binary is on the machine, so it never fails a clone that has none.

`test/acceptance.test.js` is the React Flow engine's acceptance harness. It builds every workspace in the acceptance set (`test/support/acceptance.js`) with `RENDERIZR_ENGINE_REPORT=1`, which makes the engine write the geometry it drew into `<script type="application/json" id="engine-report">`, opens each view in headless Chrome and holds the report to the rules in `test/support/engine-checks.js`. A check the engine cannot meet yet carries a `pending` reason in `CHECKS` naming the ticket that closes it, and runs as a todo until then. The harness opens views one Chrome at a time, so that it measures the 2 s budget in wall-clock time from outside the page: virtual time fakes every clock inside it. For the same reason `pnpm test` runs this file alone, once every other test file has finished. `node --test` runs files in parallel, and a Vite build or another Chrome on the same runner slows a view by a second or more, which a view under test cannot help.

To review every acceptance view by eye:

```sh
node test/contact-sheet.js        # writes contact-sheet/index.html
```

### Coverage

```bash
pnpm test:coverage
```

Read the number it prints with one caveat in mind: V8's in-process coverage only sees files _that process loaded_, so five source files never appear in the table at all: `src/main.ts`, `src/pages/diagrams.ts`, `src/engine/index.ts`, `src/engine/react-flow/index.ts` and `src/engine/react-flow/island.tsx`. Only the headless-Chrome end-to-end test and the acceptance harness exercise them, in a browser V8 cannot instrument from here. A high "all files" percentage is a statement about the files in the table, not about `main.ts` or the island.

## Pull requests

Before you open one, run the same four things CI runs. Each takes seconds:

```bash
pnpm install --frozen-lockfile
pnpm exec biome ci .
pnpm exec tsc --noEmit
pnpm test
```

Then build something real and look at it. A docs or rendering change that only passes the tests is still untested:

```bash
pnpm render architecture/workspace.json --single-file
# then open structurizr-output/index.html in a browser — it needs no server
```

To check a change in the dev server, point it at a versioned fixture under `test/__fixtures__/` rather than a copied or throwaway workspace. The fixture is tracked, so `git status` shows whether anything changed it while you looked. When no fixture shows your change, add one in the same PR:

```bash
pnpm dev -- test/__fixtures__/edge-routing.json
```

Use the package scripts (`pnpm dev`, `pnpm render`, `pnpm test`) in anything you write down for someone else to run, never the `node scripts/…` they wrap.

What a good pull request looks like here:

- **One concern per PR.** Branch off `main` and name the branch as [Branches](#branches) says (`fix/57/setext-headings-hijack-page-structure`, `feat/42/reading-experience`).
- **Conventional commits throughout**, because release-please generates the changelog and the version bump from them. A `feat:` in a PR of `fix:` commits changes what the next release is called.
- **A description that says what changed and why.** For anything visual, a before/after screenshot or a link to a rendered `--single-file` output is worth more than a paragraph.
- **Tests for anything in `scripts/`.** New behavior gets a test; a fixed bug gets the test that would have caught it.
- **Docs updated in the same PR.** A new CLI flag means `scripts/cli.js` usage text _and_ the flag table in `architecture/docs/02-usage.md`. A changed workflow means this file and `architecture/docs/03-contributing.md`, and a changed script or folder means `architecture/docs/04-reference.md`.
- **No unrelated reformatting.** Biome's settings are the settings; if a diff is mostly whitespace, something is configured wrong locally.
- **No new runtime dependency without saying why.** Everything in `dependencies` ends up inlined into a self-contained HTML file that people email around — weight is a feature here, and adding to it needs a sentence of justification in the PR.
- **Draft PRs are welcome** for work you want eyes on early. Mark it ready when CI is green.

## How a review goes

1. You open the PR against `main`. Two workflows run on it: CI (`.github/workflows/ci.yml`) — lint, typecheck, the test suite and the end-to-end render on Node 22, 24 and 26, an npm install and build on Node 22.13, and a check that the PR _title_ is a conventional commit — and CodeQL (`.github/workflows/codeql.yml`). The OpenSSF Scorecard check (`.github/workflows/scorecard.yml`) does **not** run on pull requests, deliberately: it scores properties of the repository itself (branch protection, token permissions, pinned dependencies, maintenance activity) rather than of your diff, and `publish_results: true` needs an `id-token: write` token that a pull request — a fork's especially — does not get. It runs on pushes to `main`, on branch-protection changes and weekly. A red Scorecard is therefore a maintainer's problem, never a blocker on your PR.
2. A maintainer (see [MAINTAINERS.md](MAINTAINERS.md)) reviews it. Expect a first response within about a week; this is a small project and reviews come in bursts. A ping on the PR after that is entirely fair.
3. Review comments come in three flavors, and reviewers label them so you never have to guess:
    - **blocking** — must change before merge.
    - **suggestion** — take it or explain why not; either answer merges.
    - **nit** — cosmetic, never blocking.
4. Push fixes as new commits rather than force-pushing while a review is in flight, so reviewers can read the delta. Squashing happens at merge, so the intermediate commits cost nothing.
5. Once approved and green, a maintainer merges. **The maintainer squash-merges every PR**: the squash commit message is the conventional-commit header the release tooling reads, so the maintainer edits it to say what the whole PR did, not what the last commit did.
6. Nothing merges into `main` without a passing CI run and one approving review from someone other than the author, maintainers' own changes included. A ruleset on `main` enforces the pull request, the resolved review threads and the passing `ci` check. It requires no approving review, so the review is a rule the maintainers hold themselves to; [MAINTAINERS.md](MAINTAINERS.md#the-rules-maintainers-hold-themselves-to) writes it down so anyone can point at it when someone breaks it.

If a PR goes quiet for 30 days with unaddressed blocking feedback, we will close it with a note. That is bookkeeping, not a verdict — reopen it whenever you pick it back up.

## How a release happens

You do not need to do anything for a release; this section is so you know what happens to your change after it merges.

- **`main` is the shipping surface.** Consumers run `npx github:FormulaMonks/renderizr`, which resolves to the default branch, so a merged PR is in front of users as soon as it lands. That is the main reason every change goes through a reviewed, CI-green pull request — see [MAINTAINERS.md](MAINTAINERS.md#the-rules-maintainers-hold-themselves-to).
- **[release-please](https://github.com/googleapis/release-please) prepares releases.** Every push to `main` runs `.github/workflows/release.yml`, which recomputes the next version from the conventional-commit types since the last tag and keeps a `chore(main): release X.Y.Z` pull request open with the version bump and the [CHANGELOG.md](CHANGELOG.md) entry in it. That is why the hooks and CI enforce the commit convention rather than merely suggesting it. It runs with the personal access token Renovate already uses (`RENOVATE_TOKEN`) rather than with `GITHUB_TOKEN`, so the release pull request triggers `ci` like any other: a pull request opened with `GITHUB_TOKEN` does not, and `ci` is a required check. If the secret is missing, the workflow says so and releases nothing; see [MAINTAINERS.md](MAINTAINERS.md#repository-setup-still-to-be-done).
- **Without the token, a maintainer runs the same tool locally.** `pnpm release:pr` opens or updates exactly the same release pull request using your own `gh` login. It stores nothing, and because a person, rather than GitHub Actions, authors the pull request, `ci` runs on it, which a workflow-opened one does not get. After merging it, `pnpm release:tag` creates the tag and the GitHub Release, and `gh workflow run release.yml -f tag=vX.Y.Z` attaches the build artifacts. The script refuses to run anywhere but `main`.
- **Merging that pull request is the release.** It bumps `package.json`, writes the changelog entry, creates the `vX.Y.Z` tag and publishes the GitHub Release with the generated notes — all from the same commit history, so the four can never disagree. Below `1.0.0`, `feat:` bumps the minor, everything else the patch, and a breaking change bumps the minor rather than the major (`bump-minor-pre-major` in `release-please-config.json`).
- **The architecture workspace follows each release's hosted themes.** The release pull request also bumps the `VERSION` constant in `architecture/workspace.dsl`, which names the release tag of the [hosted themes](GLOSSARY.md) the architecture views use. Structurizr writes the resolved URLs into `architecture/workspace.json`, so `release.yml` (or `pnpm release:pr`) then runs `pnpm architecture:themes` on the release branch to carry the version into it. Theme URLs elsewhere, such as the example in the usage docs, are examples and keep the release they name.
- **Each Release carries artifacts**: a source tarball built with `npm pack`, the fixture workspace rendered as a static site (`.zip`), the same workspace rendered with `--single-file`, and `SHA256SUMS.txt`. The job asserts the single-file build references no external assets before it uploads anything.
- **Each release publishes the architecture documentation.** `release.yml` calls `.github/workflows/pages.yml`, which checks out the release's tag, renders `architecture/workspace.json` with `pnpm render` and deploys the output to <https://formulamonks.github.io/renderizr/>. The site shows the architecture of the latest release and nothing else. A release cut by hand with `pnpm release:tag` skips it; run the `pages` workflow from `main` with that tag to publish it.
- **Nothing is published to a registry.** `package.json` sets `"private": true` and there is no publish job, so a release cannot reach npm by any path, deliberate or accidental. `npx github:FormulaMonks/renderizr` reads git, and the GitHub Release is the whole distribution channel.

Your commit subject is the line that shows up in those notes. Write it for the person reading the changelog, not for the person reading the diff.
