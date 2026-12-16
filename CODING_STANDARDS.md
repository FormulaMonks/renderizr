# Coding standards

How to write the code in this repository. [CONTRIBUTING.md](CONTRIBUTING.md) covers the workflow: toolchain, commands, hooks, project layout, where a test goes, commits and pull requests. This file covers what a linter cannot check. Prose follows [`.claude/rules/writing.md`](.claude/rules/writing.md); decisions follow [`.claude/rules/adr-guidelines.md`](.claude/rules/adr-guidelines.md). Use the terms in [`GLOSSARY.md`](GLOSSARY.md) in identifiers, comments and test names, and none of the words it lists under _Avoid_.

## Lint and formatting

- Biome 1.x defaults apart from the 4-space indent: 80 columns, LF, double quotes, trailing commas, semicolons. Biome 1.8 as configured processes no `.css` files, so `.editorconfig` holds the stylesheet rules. `src/main.css` uses a 2-space indent; match the file you are in.
- Order imports by hand (`organizeImports` is off): `node:` builtins, packages, local modules, then stylesheets and `?raw` assets last.
- Suppress a rule inline and with a reason: `// biome-ignore lint/<group>/<rule>: <why this line is fine>`. Never ignore a rule at file or config level for a one-off. `noNonNullAssertion` is the one rule off repo-wide.
- Prefer `// @ts-expect-error <reason>` over `@ts-ignore`, so the directive fails once the problem goes away.

## TypeScript in `src/`

- Declare shapes with `type`; the codebase has one `interface`. Model closed sets as unions of string literals; there are no `enum`s.
- Mark type-only imports with `import type` or the inline `type` modifier. Write relative imports without an extension; stylesheets keep `.module.css`, and icons from the `bootstrap-icons` package take `?raw`.
- Use `#private` fields for everything a class owns. The `private` keyword appears nowhere.
- `const` by default, `for (const x of xs)` over `.forEach`, `??` and `?.` over manual checks, `readonly` on a field assigned once. Name an ignored parameter `__`.
- A non-null assertion is for an element the same function just wrote into the DOM, or for state an earlier guard established. Everywhere else, narrow: `if (!this.container) return;`.
- `any` appears only at the untyped-JSON boundary, each use behind a `biome-ignore` that says why. Past `WorkspaceModel`, everything is typed.
- Module-level constants are `SCREAMING_CASE`. Small helpers are `const name = (...) => ...` one-liners; anything exported and longer than a line is a `function` declaration.
- A component or page is an `export default class`. Functions and types are named exports. The two barrels are `src/model/index.ts` and `src/engine/index.ts`. Where there is no element to own, write a module of functions with module-level state, as `components/theme.ts` and `storage.ts` do.

## Browser code

### Components and pages

Every piece of UI extends `Component` (`src/components/_component.ts`) or `Page` (`src/pages/_page.ts`); the underscore marks the abstract bases.

- `render()` builds markup and attaches listeners. `clear()` undoes all of it: it removes every listener, disconnects every observer and unmounts every React root. Keep a list of bound listeners the way `Menu` does. Make `render()` call `clear()` first so it is safe to call twice.
- Hold child components in fields. The minifier renames classes, so a lookup by `constructor.name` returns `undefined` in a built page.
- A component's own shell is a template literal assigned to `innerHTML`. Content the workspace author wrote goes through `MarkdownRenderer`.
- State and identity travel as `data-*` attributes (`data-item-id`, `data-view-key`, `data-theme`, `data-page`). CSS selects on them and so do the tests.
- Navigation goes through `history/hash`. Correcting where the reader already is (a default, following the URL, redirecting from an unknown page) is a `replace`; a navigation the reader asked for is a `push`.
- Read and write preferences through `storage.ts`. `localStorage` throws in an opaque-origin frame, where a published artifact runs, and a lost preference must never take the page down.

### Styles

- One `name.module.css` beside each component or page, imported as `styles`, camelCase class names applied as `${styles.x}`.
- Every color is a `--color-*` custom property in `src/main.css`: light under `:root`, dark under `:root[data-theme="dark"]`. Component CSS never queries `prefers-color-scheme`; `theme.ts` and the inline script in `index.html` resolve the preference to `data-theme` before first paint. The diagram canvas keeps its own scheme under `data-diagram-theme`.
- `rem` for type and spacing, `px` for borders, radii and hairlines. A comment above a rule says what the visual decision is for. Prefer specificity to `!important`.

### What the output promises

A rendered page opens from `file://`, as one self-contained file, offline, under a strict Content Security Policy. In code:

- No network request at runtime; `scripts/assets.js` embeds everything. The one exception is a set's multi-file build, whose page loads each other workspace from `./<slug>.json` beside it the first time the reader enters it ([26. Render the enterprise pattern's workspaces in one site](architecture/decisions/0026-render-the-enterprise-patterns-workspaces-in-one-site.md)). That file embeds the workspace's logo and font, and `--single-file` inlines every workspace.
- No `eval` in any form: no `new Function`, no WebAssembly, no workers ([8. Write our own router in TypeScript](architecture/decisions/0008-write-our-own-router-in-typescript.md)).
- No runtime `<style>` element and no `setAttribute("style")`. Use class names and, inside the island, React `style` props. Branding applied at runtime goes through the CSSOM: `style.setProperty` and a constructed stylesheet in `document.adoptedStyleSheets`.
- Hash routing and relative paths only. The page cancels any `href="#id"` the router does not own.
- A container can be 0×0 when the page mounts. Defer work that needs a size with `whenMeasurable`.

### The engine boundary

- React lives in `src/engine/react-flow/island.tsx` and `index.ts` only; write `.tsx` nowhere else. The page reaches the island through `mountEngine` and the `Engine` handle, and `contract.ts` names nothing from React ([3. Mount React Flow as an island behind the engine contract](architecture/decisions/0003-mount-react-flow-as-an-island-behind-the-engine-contract.md)). The island imports React by name, and `scripts/config.js` sends every such import to `preact/compat`, so the page runs on Preact ([28. Run every page on Preact through preact/compat](architecture/decisions/0028-run-every-page-on-preact-through-preact-compat.md)).
- Geometry and the model are pure functions over numbers and JSON, with no DOM and no React, so they run under `node --test`.
- The page mounts the engine through `src/engine/index.ts`. Components that render the engine's state, such as the toolbar, may import the contract's types and constants from `src/engine/contract.ts`.
- Ported upstream code carries the Apache-2.0 header naming the upstream files and what changed, as `src/model/` does, and `THIRD-PARTY-NOTICES.md` lists the package.

## Node code in `scripts/`

- Use only what Node 22.13 ships. Import builtins with the `node:` prefix. A bin starts with `#! /usr/bin/env node`.
- Write to `process.stdout` and `process.stderr` with `.write()` and a trailing `\n`: progress to stdout, warnings and errors to stderr. `console.*` appears in no shipped code.
- Only `cli.js` (usage errors, `--help`) and the Node-floor guard at the top of `build.js` call `process.exit`. Everything else throws an `Error` whose message names the input and what it expected: `Expected one workspace, got 2: a.json, b.json`.
- Degrade when the output can still be right (a theme that fails to load warns and the build carries on). Fail when it would be wrong (an unrecognized image, invalid JSON, an escape sequence that survived rewriting).
- Export the parts as named functions; `build.js` and `main.js`, the bin and the CLI it loads, are the only modules with top-level side effects. A flag lives in `OPTIONS` in `cli.js` and its `USAGE` text.

## Comments

A comment is a smell: it says what the code could not. Before writing one, try a better name, a smaller function or a test.

- No comment runs past two lines of prose. `pnpm lint:comments` enforces it in code, CSS, YAML and shell; JSDoc type tags (`@param {string} name`), `biome-ignore` reasons and license notices do not count. Keep a notice from code we derive whole, as its license asks.
- Every module opens with a docblock of one or two lines saying what it is for.
- A comment says why, never what. When a line exists because of a bug, name the bug in a few words. That is the reason the next reader will want to delete the line.
- Cite decisions by number in parentheses where the code carries them out: `(ADR 3)`, `(spec 9.7)`. The ADR holds the reasoning; the comment only points at it.
- Research, history and walkthroughs belong in an ADR, the issue or the pull request, never in a comment.
- Section a long file with `/* ---------------- name */` dividers. There are no `TODO` or `FIXME` comments in the tree: open an issue, or do the work.

## Test style

- Flat `test(...)` calls grouped under section dividers; `describe` only where one file covers several modules. In `test/`, import `srcTest as test` from `./support/ts.js` beside `importSrc`; it is `node:test`'s `test`.
- Name a test as a lowercase sentence stating behavior a reader could observe: "the footer's version comes from package.json", "--help wins even when the workspace is missing". Flags and identifiers appear verbatim.
- Drive cases through a `const` table and a `for` loop, as `scripts/escapes.test.js` does.
- When a function has to hold for any input, add a property test with `fast-check` beside the table, as `scripts/escapes.test.js` does. Keep each counterexample it finds as a row of the table, so the case stays covered whatever seed runs next. OpenSSF Scorecard counts these tests as fuzzing.
- Assert through the real surface: dispatch events on the DOM, read what the code rendered, run the CLI in a child process with `runCli` when the path calls `process.exit`. Give an assertion a message that says what went wrong.
- Tests are offline by construction: `no-network.js` poisons `fetch` in child builds and `helpers.js` throws on an unstubbed URL.

## Dependencies

- Pin `@dagrejs/*` to exact versions: `src/engine/layout/dagre-order.ts` ports Dagre's internal `lib/order` modules from the pinned version, and those carry no semver promise. Everything else uses a caret range.
- Updates arrive through Renovate. Every patch and minor update auto-merges once `ci` passes, and majors wait for a person; packages inlined into rendered output get one pull request each and a `fix(deps)` commit, so release-please releases them, and Renovate groups dev tooling under `chore(deps)`; no bot ever bumps the `engines` range.
- `pnpm-workspace.yaml` allows build scripts for `@biomejs/biome` and `esbuild` only. Add a package that needs a postinstall step to that list deliberately.
