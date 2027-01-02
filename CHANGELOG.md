# Changelog

All notable changes to Renderizr are recorded here. The format is [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

This file is generated, not written by hand. [release-please](https://github.com/googleapis/release-please) reads the conventional-commit messages on `main`, keeps a release pull request open with the next version's entry in it, and — when that pull request is merged — bumps `package.json`, writes the entry below, creates the `vX.Y.Z` tag and publishes the GitHub Release. The version, the tag, the release and this file therefore all come from the same commit history and cannot drift apart. To change what a release says, change the commit message; see [CONTRIBUTING.md](CONTRIBUTING.md#commits).

Commit types map onto the headings as follows (`release-please-config.json` is the source of truth):

| Commit type | Heading |
| --- | --- |
| `feat:` | Added |
| `fix:` | Fixed |
| `perf:`, `refactor:` | Changed |
| `revert:` | Removed |
| `docs:` | Documentation |
| `build:`, `chore:`, `ci:`, `style:`, `test:` | not listed |

That table is exhaustive on both sides: the eleven types above are exactly the eleven `@commitlint/config-conventional` accepts, and CI rejects a pull request title using any other one (`.github/workflows/ci.yml` → the `pr title` job). Dependency bumps therefore do not get a heading of their own — Renovate is configured to title its pull requests `chore(deps): …` (`renovate.json` → `semanticCommitType`), so they land under `chore:` and stay out of the changelog on purpose. A dependency change worth telling users about is worth titling `fix:` or `feat:`.

A `feat!:` or a `BREAKING CHANGE:` footer additionally gets its own breaking-changes section at the top of the entry, whatever the commit type was.

Renderizr is at `1.0.0`, so ordinary semantic versioning applies: a `feat:` bumps the minor, anything else bumps the patch, and a breaking change bumps the major. The CLI's flags and the shape of its output are the public surface that promise covers.

## [3.6.1](https://github.com/FormulaMonks/renderizr/compare/v3.6.0...v3.6.1) (2027-01-02)


### Fixed

* **deps:** update dependency @dagrejs/dagre to v3.1.4 ([#452](https://github.com/FormulaMonks/renderizr/issues/452)) ([99d7d8e](https://github.com/FormulaMonks/renderizr/commit/99d7d8e95b6547cdfe3dbe9fc0220da5d5e9b684))
* **deps:** update dependency @dagrejs/dagre to v3.1.5 ([#454](https://github.com/FormulaMonks/renderizr/issues/454)) ([05d2ed0](https://github.com/FormulaMonks/renderizr/commit/05d2ed039370003457fad4fdf31de2ba0ae4d7f9))

## [3.6.0](https://github.com/FormulaMonks/renderizr/compare/v3.5.1...v3.6.0) (2026-12-18)


### Added

* fold only the theme styles the model uses into the page ([#447](https://github.com/FormulaMonks/renderizr/issues/447)) ([6bb2cad](https://github.com/FormulaMonks/renderizr/commit/6bb2cad647a275913eff18a3fb774019041cd81d))
* host an AWS theme built from the AWS Architecture Icons ([#446](https://github.com/FormulaMonks/renderizr/issues/446)) ([0297de7](https://github.com/FormulaMonks/renderizr/commit/0297de7295eda38474de01980fbb2f50886aee23))

## [3.5.1](https://github.com/FormulaMonks/renderizr/compare/v3.5.0...v3.5.1) (2026-12-17)


### Fixed

* end an edge from below under an icon-only element's name ([#442](https://github.com/FormulaMonks/renderizr/issues/442)) ([6c6be7b](https://github.com/FormulaMonks/renderizr/commit/6c6be7b3af94f701c5651ab848fc1dda1e171cea))

## [3.5.0](https://github.com/FormulaMonks/renderizr/compare/v3.4.0...v3.5.0) (2026-12-17)


### Added

* draw deployment views in provider styles ([#423](https://github.com/FormulaMonks/renderizr/issues/423)) ([dd73eb5](https://github.com/FormulaMonks/renderizr/commit/dd73eb5a6e48b3b9f868de4a5ea56bd9ce524d4e))
* **edit-mode:** show why the pencil is disabled at once ([#391](https://github.com/FormulaMonks/renderizr/issues/391)) ([1b894d2](https://github.com/FormulaMonks/renderizr/commit/1b894d2fc542df881a1e14f7045e3ea417768ae5))
* host versioned Structurizr themes in Renderizr ([#411](https://github.com/FormulaMonks/renderizr/issues/411)) ([60ce55e](https://github.com/FormulaMonks/renderizr/commit/60ce55ed067c502063c730a00c5a5fdc47b40c2b))


### Fixed

* **ci:** install Node and pnpm from .mise.toml ([#438](https://github.com/FormulaMonks/renderizr/issues/438)) ([4cedc91](https://github.com/FormulaMonks/renderizr/commit/4cedc91ab1504f702857e1e51d18ed41f82c2108))
* drop editor elements with their namespaces when inlining SVG icons ([#410](https://github.com/FormulaMonks/renderizr/issues/410)) ([9e85426](https://github.com/FormulaMonks/renderizr/commit/9e854261da73d2da9a1188bb462a22b8df5d2da3))


### Documentation

* add provider style terms and the provider-style ADR ([#413](https://github.com/FormulaMonks/renderizr/issues/413)) ([9318ae7](https://github.com/FormulaMonks/renderizr/commit/9318ae75a2dfb3ce08dfb073c6857f8c165915f2))

## [3.4.0](https://github.com/FormulaMonks/renderizr/compare/v3.3.1...v3.4.0) (2026-12-02)


### Added

* **assets:** load a theme from a file committed beside the workspace ([#387](https://github.com/FormulaMonks/renderizr/issues/387)) ([a3cf29e](https://github.com/FormulaMonks/renderizr/commit/a3cf29ef3d4a9400ecae7c45554fe9ae93eec84e))


### Fixed

* **artifact:** keep renderizr.js when npx installs Renderizr under node_modules ([#386](https://github.com/FormulaMonks/renderizr/issues/386)) ([ef58598](https://github.com/FormulaMonks/renderizr/commit/ef58598579aa9020b5c33dc0d7462c1fcecaa9a8))

## [3.3.1](https://github.com/FormulaMonks/renderizr/compare/v3.3.0...v3.3.1) (2026-12-01)


### Fixed

* **deps:** update dependency vite to v8.3.8 ([#376](https://github.com/FormulaMonks/renderizr/issues/376)) ([0c0d7c5](https://github.com/FormulaMonks/renderizr/commit/0c0d7c5e56e78f5c3a65764c9373c78601ca2144))
* drop Vite 8.4's hashed preload marker whole ([#383](https://github.com/FormulaMonks/renderizr/issues/383)) ([2c23ec0](https://github.com/FormulaMonks/renderizr/commit/2c23ec0bd4f8b196d2464a02e2f999dfab419d73))
* keep a boundary's name readable on the dark canvas ([#384](https://github.com/FormulaMonks/renderizr/issues/384)) ([a5c9415](https://github.com/FormulaMonks/renderizr/commit/a5c94151e3ee36f61d07bb4b8cf6a0937146a36f))
* lay out the edit toolbar and the header for narrower windows ([#382](https://github.com/FormulaMonks/renderizr/issues/382)) ([2c63eb3](https://github.com/FormulaMonks/renderizr/commit/2c63eb3b101e658e0213e94361428eed1d0f4ec0))

## [3.3.0](https://github.com/FormulaMonks/renderizr/compare/v3.2.0...v3.3.0) (2026-11-21)


### Added

* export views as SVG or PNG from the CLI ([#373](https://github.com/FormulaMonks/renderizr/issues/373)) ([0df1966](https://github.com/FormulaMonks/renderizr/commit/0df196659954825940b402aa8a5e10997d66cfb1))

## [3.2.0](https://github.com/FormulaMonks/renderizr/compare/v3.1.0...v3.2.0) (2026-11-19)


### Added

* render GitHub advanced formatting in the documentation ([#355](https://github.com/FormulaMonks/renderizr/issues/355)) ([e345219](https://github.com/FormulaMonks/renderizr/commit/e3452193e31d47b9980876c57b6afd9543506073))


### Fixed

* **deps:** update dependency @dagrejs/dagre to v3.1.3 ([#341](https://github.com/FormulaMonks/renderizr/issues/341)) ([7f90888](https://github.com/FormulaMonks/renderizr/commit/7f9088809c8270027e9fae274420ea83674da18f))
* keep blank lines in the documentation a single file embeds ([#337](https://github.com/FormulaMonks/renderizr/issues/337)) ([476d77b](https://github.com/FormulaMonks/renderizr/commit/476d77b9fe72de7e941d7e5c6fc51264872cde4e)), closes [#336](https://github.com/FormulaMonks/renderizr/issues/336)


### Documentation

* add collapsed section, diagram card and the render documentation in the build ADR ([#343](https://github.com/FormulaMonks/renderizr/issues/343)) ([ab775d4](https://github.com/FormulaMonks/renderizr/commit/ab775d484705692ec93944ec1dadac8c5f5129dd))

## [3.1.0](https://github.com/FormulaMonks/renderizr/compare/v3.0.0...v3.1.0) (2026-11-12)


### Added

* render element-scoped documentation and decisions ([#326](https://github.com/FormulaMonks/renderizr/issues/326)) ([c39da0c](https://github.com/FormulaMonks/renderizr/commit/c39da0c29e52d2d8735d9967eb7343ef746b35fa))


### Documentation

* add documentation scope and the Unicode slug rule ADR ([#317](https://github.com/FormulaMonks/renderizr/issues/317)) ([394b6eb](https://github.com/FormulaMonks/renderizr/commit/394b6eb978cb02f0b9a0c01c9e755894be92dafa))

## [3.0.0](https://github.com/FormulaMonks/renderizr/compare/v2.8.0...v3.0.0) (2026-11-10)


### ⚠ BREAKING CHANGES

* Renderizr needs Node 22.12 or newer. See docs/migrating-to-3.md for the lines to change in mise, nvm and actions/setup-node.

### Added

* drop Node 20 and raise the floor to Node 22.13 ([#256](https://github.com/FormulaMonks/renderizr/issues/256)) ([d17feaf](https://github.com/FormulaMonks/renderizr/commit/d17feaf2cfea739ac032f032735e8ab029f1e8de))
* make boundaries inert ([#312](https://github.com/FormulaMonks/renderizr/issues/312)) ([7cb74c5](https://github.com/FormulaMonks/renderizr/commit/7cb74c588a00e3664890af9bd0cccb2dc9e63573)), closes [#109](https://github.com/FormulaMonks/renderizr/issues/109)
* publish renders as a split Claude artifact with --artifact ([#303](https://github.com/FormulaMonks/renderizr/issues/303)) ([e1e0d28](https://github.com/FormulaMonks/renderizr/commit/e1e0d28943c9d605191c37a6828495417a320352))


### Fixed

* **deps:** build on Vite 8 ([#305](https://github.com/FormulaMonks/renderizr/issues/305)) ([f8c07ed](https://github.com/FormulaMonks/renderizr/commit/f8c07edd0e1f63093c8ce97ba731887c83ad2ab5))
* **test:** wait for the watcher before timing outside changes ([#307](https://github.com/FormulaMonks/renderizr/issues/307)) ([2761f31](https://github.com/FormulaMonks/renderizr/commit/2761f31efb19563a7e98eec22f3d7ed2a5b505dc)), closes [#306](https://github.com/FormulaMonks/renderizr/issues/306)

## [2.8.0](https://github.com/FormulaMonks/renderizr/compare/v2.7.0...v2.8.0) (2026-11-04)


### Added

* show Structurizr perspectives on the diagrams ([#293](https://github.com/FormulaMonks/renderizr/issues/293)) ([aab01c1](https://github.com/FormulaMonks/renderizr/commit/aab01c1321814001068480939b9263846cf85b9e))


### Fixed

* download theme icons once, with a time limit ([#291](https://github.com/FormulaMonks/renderizr/issues/291)) ([1037131](https://github.com/FormulaMonks/renderizr/commit/10371319ddde0379fb2d2b7d7fd6abfae4703704))


### Documentation

* add perspective to the glossary ([#285](https://github.com/FormulaMonks/renderizr/issues/285)) ([a2f28f4](https://github.com/FormulaMonks/renderizr/commit/a2f28f4f3a8dca664ca965ff24ef2e2f75c8dcbf))

## [2.7.0](https://github.com/FormulaMonks/renderizr/compare/v2.6.0...v2.7.0) (2026-11-04)


### Added

* highlight an element's edges while the pointer is on it ([#280](https://github.com/FormulaMonks/renderizr/issues/280)) ([b5d4416](https://github.com/FormulaMonks/renderizr/commit/b5d4416c661dc4e7d578d72163aa124ec4963210))

## [2.6.0](https://github.com/FormulaMonks/renderizr/compare/v2.5.0...v2.6.0) (2026-10-29)


### Added

* **mermaid:** step through a sequence diagram one message at a time ([#255](https://github.com/FormulaMonks/renderizr/issues/255)) ([bca5fd2](https://github.com/FormulaMonks/renderizr/commit/bca5fd2aaee302067914f055e29b49f134c48eaf))
* render a landscape scoped workspace and the workspaces it maps in one site ([#271](https://github.com/FormulaMonks/renderizr/issues/271)) ([c9d3987](https://github.com/FormulaMonks/renderizr/commit/c9d39879912667cfc82b70f264f35c164b66bcc2))


### Fixed

* **deps:** update dependency @dagrejs/dagre to v3 ([#226](https://github.com/FormulaMonks/renderizr/issues/226)) ([142a358](https://github.com/FormulaMonks/renderizr/commit/142a35867aadb4848fefb842d7c2bd382ee87ac9))
* **deps:** update dependency markdown-it to v15 ([#227](https://github.com/FormulaMonks/renderizr/issues/227)) ([8c9bda7](https://github.com/FormulaMonks/renderizr/commit/8c9bda7c3c9cc0842251214e85725f4f8bc8557f))
* **deps:** update react to v19.3.1 ([#262](https://github.com/FormulaMonks/renderizr/issues/262)) ([dcfdb3e](https://github.com/FormulaMonks/renderizr/commit/dcfdb3e92d90334734a86c0190fe5118ef277f3e))
* **mermaid:** read an escaped comma in a style as part of its declaration ([#251](https://github.com/FormulaMonks/renderizr/issues/251)) ([0d8b18e](https://github.com/FormulaMonks/renderizr/commit/0d8b18ee239e3b7fed03b7b217a67d09d6f4db9b)), closes [#245](https://github.com/FormulaMonks/renderizr/issues/245)


### Documentation

* add crossing to the glossary ([#272](https://github.com/FormulaMonks/renderizr/issues/272)) ([96ba828](https://github.com/FormulaMonks/renderizr/commit/96ba828c2aa2f6529a3adb0190d4ee82f9876b99))
* add workspace scope, workspace trail and toast to the glossary, and ADR 26 on rendering a set ([#265](https://github.com/FormulaMonks/renderizr/issues/265)) ([dae4c5d](https://github.com/FormulaMonks/renderizr/commit/dae4c5de9b687d18b4373ec43c41022964c87da2))

## [2.5.0](https://github.com/FormulaMonks/renderizr/compare/v2.4.0...v2.5.0) (2026-10-17)


### Added

* draw Mermaid flowcharts, ERDs and sequence diagrams in Renderizr's engine ([#214](https://github.com/FormulaMonks/renderizr/issues/214)) ([0ab2bf5](https://github.com/FormulaMonks/renderizr/commit/0ab2bf524211eb7a2b9f00b7c2222d586f901564))


### Fixed

* find external scripts by element, then read src from the opening tag ([#217](https://github.com/FormulaMonks/renderizr/issues/217)) ([42a8518](https://github.com/FormulaMonks/renderizr/commit/42a85180a14cbabb0ec8b7e4219a33c4ddb1d388))
* read escapes whole in makeArtifactSafe, with fast-check property tests ([#218](https://github.com/FormulaMonks/renderizr/issues/218)) ([04c9d79](https://github.com/FormulaMonks/renderizr/commit/04c9d79ec6303c9a78695662b184cbb0ad3f7775))


### Documentation

* add Mermaid diagram terms to the glossary, and ADR 24 on Mermaid diagram support ([#201](https://github.com/FormulaMonks/renderizr/issues/201)) ([a66eb8c](https://github.com/FormulaMonks/renderizr/commit/a66eb8cf0443a222c393228bb872b4748ab6c29b))

## [2.4.0](https://github.com/FormulaMonks/renderizr/compare/v2.3.0...v2.4.0) (2026-10-15)


### Added

* export a view as SVG or PNG from the diagrams toolbar ([#183](https://github.com/FormulaMonks/renderizr/issues/183)) ([cf97062](https://github.com/FormulaMonks/renderizr/commit/cf9706236cdd774c63229e45bcfe3398ac91bfb6))


### Fixed

* upgrade Dagre to 2.0.4 so automatic layouts drop empty ranks ([#188](https://github.com/FormulaMonks/renderizr/issues/188)) ([3c37672](https://github.com/FormulaMonks/renderizr/commit/3c376729219bbe9a5b0543b9e46bdebd13fd689f))

## [2.3.0](https://github.com/FormulaMonks/renderizr/compare/v2.2.0...v2.3.0) (2026-10-15)


### Added

* add a Renderizr logo and let it stand in for the header title ([#170](https://github.com/FormulaMonks/renderizr/issues/170)) ([e4ec4ae](https://github.com/FormulaMonks/renderizr/commit/e4ec4ae7b7de4096efa389d8660520b342169fe2))
* read the logo, font and primary color from the workspace ([#173](https://github.com/FormulaMonks/renderizr/issues/173)) ([5465a71](https://github.com/FormulaMonks/renderizr/commit/5465a7128b1abd9d5aa83a180060860f73a3a0ec)), closes [#167](https://github.com/FormulaMonks/renderizr/issues/167)


### Fixed

* keep image view content in the acceptance harness ([#164](https://github.com/FormulaMonks/renderizr/issues/164)) ([e20e344](https://github.com/FormulaMonks/renderizr/commit/e20e344c083f0e7abab3fdc4f3e6890f46cec982)), closes [#60](https://github.com/FormulaMonks/renderizr/issues/60)
* resolve a theme's icon names against the theme's URL ([#165](https://github.com/FormulaMonks/renderizr/issues/165)) ([2885c9d](https://github.com/FormulaMonks/renderizr/commit/2885c9d1d847d23194efc3302243459c4023e608)), closes [#61](https://github.com/FormulaMonks/renderizr/issues/61)


### Documentation

* add export and title block to the glossary, and ADR 21 on building exports from geometry ([#172](https://github.com/FormulaMonks/renderizr/issues/172)) ([7262e33](https://github.com/FormulaMonks/renderizr/commit/7262e33fa24762e8e50d373b527201af045e401e))

## [2.2.0](https://github.com/FormulaMonks/renderizr/compare/v2.1.1...v2.2.0) (2026-10-09)


### Added

* **adrs:** draw a decision graph beside the decisions menu ([#154](https://github.com/FormulaMonks/renderizr/issues/154)) ([1b17d11](https://github.com/FormulaMonks/renderizr/commit/1b17d11eb5deacd985b1192ac8ef34e0ddc5b168)), closes [#153](https://github.com/FormulaMonks/renderizr/issues/153)


### Fixed

* count an edit mode save once and steady the paint-time check ([#157](https://github.com/FormulaMonks/renderizr/issues/157)) ([aa937ab](https://github.com/FormulaMonks/renderizr/commit/aa937ab97e430cb52e07186fbd5895c32618382e))


### Documentation

* add decision graph and lane to the glossary ([#131](https://github.com/FormulaMonks/renderizr/issues/131)) ([#144](https://github.com/FormulaMonks/renderizr/issues/144)) ([527a39f](https://github.com/FormulaMonks/renderizr/commit/527a39fcfc188324295efc942209b7f60972e63b))
* document getting started, usage and contributing on the architecture site ([#155](https://github.com/FormulaMonks/renderizr/issues/155)) ([d275a1a](https://github.com/FormulaMonks/renderizr/commit/d275a1a6b5fef0741c31b4bfd181220e19d5813b))

## [2.1.1](https://github.com/FormulaMonks/renderizr/compare/v2.1.0...v2.1.1) (2026-10-08)


### Fixed

* pre-bundle the JSX runtime so edit mode works under npx ([#139](https://github.com/FormulaMonks/renderizr/issues/139)) ([614bc8e](https://github.com/FormulaMonks/renderizr/commit/614bc8e248c4552ac2c5d4e3fcba7286dc234c6a))

## [2.1.0](https://github.com/FormulaMonks/renderizr/compare/v2.0.0...v2.1.0) (2026-10-08)


### Added

* add edit mode ([#127](https://github.com/FormulaMonks/renderizr/issues/127)) ([76cfb99](https://github.com/FormulaMonks/renderizr/commit/76cfb99b0b221d519b1392658a6cae604ce45377))
* **engine:** draw each edge end of an edge with vertices under its nearest vertex, out of spreading ([#127](https://github.com/FormulaMonks/renderizr/issues/127)) ([76cfb99](https://github.com/FormulaMonks/renderizr/commit/76cfb99b0b221d519b1392658a6cae604ce45377))
* publish the architecture documentation to GitHub Pages on each release ([#136](https://github.com/FormulaMonks/renderizr/issues/136)) ([d4817ac](https://github.com/FormulaMonks/renderizr/commit/d4817ace1988335fdb08a3c26e00ab801240ef90)), closes [#135](https://github.com/FormulaMonks/renderizr/issues/135)
* **routing:** keep routes 64 units from the elements they go around ([#111](https://github.com/FormulaMonks/renderizr/issues/111)) ([b739a15](https://github.com/FormulaMonks/renderizr/commit/b739a1598bcfc45271289eadaa5b943ac47be723)), closes [#110](https://github.com/FormulaMonks/renderizr/issues/110)


### Fixed

* keep npx from installing dev tools and the submodule ([#116](https://github.com/FormulaMonks/renderizr/issues/116)) ([33b4f95](https://github.com/FormulaMonks/renderizr/commit/33b4f95dd831816bc24c5c05003e7e2accab9d93))


### Documentation

* add the edit-mode ADRs and glossary terms ([#115](https://github.com/FormulaMonks/renderizr/issues/115)) ([6b2d045](https://github.com/FormulaMonks/renderizr/commit/6b2d045d3b68f4bd9acf1a54d7adfee338e68c7b))

## [2.0.0](https://github.com/FormulaMonks/renderizr/compare/v1.1.1...v2.0.0) (2026-10-05)

Renderizr draws every diagram with its own React Flow engine, built to the [React Flow engine spec](https://github.com/FormulaMonks/renderizr/issues/39).


### ⚠ BREAKING CHANGES

* every diagram is drawn by the React Flow engine, so rendered output looks different, and --engine is no longer an option.

### Added

* cut over to the React Flow engine ([#103](https://github.com/FormulaMonks/renderizr/issues/103)) ([5c311d8](https://github.com/FormulaMonks/renderizr/commit/5c311d87aa8a310fdfcff9b6092fd5b94a939635)), closes [#52](https://github.com/FormulaMonks/renderizr/issues/52)
* **engine:** acceptance harness with engine report, geometry checks and contact sheet ([#58](https://github.com/FormulaMonks/renderizr/issues/58)) ([a980a14](https://github.com/FormulaMonks/renderizr/commit/a980a14b8b1f4aee5254e0a3377a299d562209e5)), closes [#42](https://github.com/FormulaMonks/renderizr/issues/42)
* **layout:** complete the acceptance set and rank large views with tight-tree ([#83](https://github.com/FormulaMonks/renderizr/issues/83)) ([4c51549](https://github.com/FormulaMonks/renderizr/commit/4c515497136f7a782b4fef892df0300f5a2e3d58))
* **react-flow:** activation targets, target menu, indicators and keyboard access ([#74](https://github.com/FormulaMonks/renderizr/issues/74)) ([fe5f3d9](https://github.com/FormulaMonks/renderizr/commit/fe5f3d9b7de084b7e0d7bb435b7108174630a2e3)), closes [#48](https://github.com/FormulaMonks/renderizr/issues/48)
* **react-flow:** derive boundaries from their children and re-derive on font load ([#65](https://github.com/FormulaMonks/renderizr/issues/65)) ([dadc715](https://github.com/FormulaMonks/renderizr/commit/dadc715a4b3f45313a6ea07461f21b7ca86eb31c))
* **react-flow:** draw edge labels and line styles ([#69](https://github.com/FormulaMonks/renderizr/issues/69)) ([ab873a6](https://github.com/FormulaMonks/renderizr/commit/ab873a6b12dd59729b079e1c659a8cb3dca9a266))
* **react-flow:** draw elements with the label template and all 19 shapes ([#59](https://github.com/FormulaMonks/renderizr/issues/59)) ([40377bc](https://github.com/FormulaMonks/renderizr/commit/40377bc04bc5bf7a24a7b3629485ec01ba6df99f))
* **react-flow:** draw filtered, image and custom views ([#71](https://github.com/FormulaMonks/renderizr/issues/71)) ([ecc7ade](https://github.com/FormulaMonks/renderizr/commit/ecc7aded58bd1af593f37c5affbfc45f033a8384))
* **react-flow:** lay out automatic views with Dagre and place unplaced elements ([#70](https://github.com/FormulaMonks/renderizr/issues/70)) ([df91336](https://github.com/FormulaMonks/renderizr/commit/df913360631acf0d0e03b8d1207d3b7beeadd887)), closes [#45](https://github.com/FormulaMonks/renderizr/issues/45)
* **react-flow:** play dynamic and static animation ([#73](https://github.com/FormulaMonks/renderizr/issues/73)) ([336ad0d](https://github.com/FormulaMonks/renderizr/commit/336ad0d7a0c098e33bc41f91e959f839d3b3317a))
* **react-flow:** route edges in every routing mode ([#62](https://github.com/FormulaMonks/renderizr/issues/62)) ([3655ae2](https://github.com/FormulaMonks/renderizr/commit/3655ae207cb2c39f14d987b8b1e0533de7b5fb48))
* typed workspace model, style resolution and resolveView ([#53](https://github.com/FormulaMonks/renderizr/issues/53)) ([056b910](https://github.com/FormulaMonks/renderizr/commit/056b910e14425f4cded2e1473d8d308cfa38758e))


### Fixed

* **geometry:** aim Direct and Curved edges from center to center ([#75](https://github.com/FormulaMonks/renderizr/issues/75)) ([5bd2066](https://github.com/FormulaMonks/renderizr/commit/5bd20668c6dc7a89fac4d2a51386d47a7a37621d)), closes [#72](https://github.com/FormulaMonks/renderizr/issues/72)
* **layout:** keep every group on its ranks while Dagre orders a view ([#85](https://github.com/FormulaMonks/renderizr/issues/85)) ([3d8a6be](https://github.com/FormulaMonks/renderizr/commit/3d8a6be065b79ce39e08704c887235db02cb23d9))
* **react-flow:** scope the label toggles to element text ([#78](https://github.com/FormulaMonks/renderizr/issues/78)) ([4c3ad46](https://github.com/FormulaMonks/renderizr/commit/4c3ad46ef5c897ae964928985dbe4b85acdb7472)), closes [#77](https://github.com/FormulaMonks/renderizr/issues/77)
* **react-flow:** size SVG image views from their viewBox ([#87](https://github.com/FormulaMonks/renderizr/issues/87)) ([93a2743](https://github.com/FormulaMonks/renderizr/commit/93a2743b86f27d999fd8958c57733a391d58fff4))
* **routing:** aim each edge end where its edge heads ([#88](https://github.com/FormulaMonks/renderizr/issues/88)) ([b13c8fe](https://github.com/FormulaMonks/renderizr/commit/b13c8fef4f4878651536e49a7ffd78b11b3aa2d0))
* **test:** hold every edge end to its shape's outline ([#79](https://github.com/FormulaMonks/renderizr/issues/79)) ([ba229ad](https://github.com/FormulaMonks/renderizr/commit/ba229addd537ddff70ca92176ce9a47f3e98bbe9))
* **test:** time acceptance views with no other test file running ([#81](https://github.com/FormulaMonks/renderizr/issues/81)) ([d5d4b4a](https://github.com/FormulaMonks/renderizr/commit/d5d4b4a7d6f19870da55519546da1247bc61cbcf))


### Documentation

* add branch naming and verification rules ([#68](https://github.com/FormulaMonks/renderizr/issues/68)) ([268ea84](https://github.com/FormulaMonks/renderizr/commit/268ea843bbeacd08917a059ce845524b4782320f))
* add coding standards and spell American English throughout ([#56](https://github.com/FormulaMonks/renderizr/issues/56)) ([a953462](https://github.com/FormulaMonks/renderizr/commit/a953462e721fa27c938b1d5a4cf187ec2331a363))
* add the domain glossary, agent rules and the React Flow engine ADRs ([8581022](https://github.com/FormulaMonks/renderizr/commit/8581022685cb0a0f00b66adc94e595c2cc882e26)) ([ad5dafe](https://github.com/FormulaMonks/renderizr/commit/ad5dafe007c9e6499b488de087d4a5e5dff77032))
* **architecture:** record the React Flow engine decisions ([c402c1f](https://github.com/FormulaMonks/renderizr/commit/c402c1ffbdd5d4e17f15500ebf846332daa8686b))
* ask every pull request for what, how to verify and notes ([#54](https://github.com/FormulaMonks/renderizr/issues/54)) ([777ecb4](https://github.com/FormulaMonks/renderizr/commit/777ecb4c0b99065322955d0c771028d0c81d6c39))
* prefer active voice and simple tenses ([#80](https://github.com/FormulaMonks/renderizr/issues/80)) ([823b844](https://github.com/FormulaMonks/renderizr/commit/823b84495486fead245130ef453749026fbb564d))
* scope the documentation rules by path ([a018278](https://github.com/FormulaMonks/renderizr/commit/a018278d751f571363926cb26dd762110f7be639))

## [1.1.1](https://github.com/FormulaMonks/renderizr/compare/v1.1.0...v1.1.1) - 2026-09-26

### Fixed

* **ci:** let release-please parse back its own release pull request ([6fb83d9](https://github.com/FormulaMonks/renderizr/commit/6fb83d91899f4a6b320d009bc50f0fb5895f476f))
* make documentation links followable and stop tables overflowing ([937b751](https://github.com/FormulaMonks/renderizr/commit/937b751433ad59ad2e4c75c1c3e7a1f7797b8f30))
* **skill:** only load the renderizr skill when the user invokes it ([ce03757](https://github.com/FormulaMonks/renderizr/commit/ce0375754e2262be1e662137946635c60cc50201))

## [1.1.0](https://github.com/FormulaMonks/renderizr/releases/tag/v1.1.0) - 2026-08-17

### Added

* a Claude skill for rendering a workspace as an artifact ([5112399](https://github.com/FormulaMonks/renderizr/commit/51123993b2874702b325eef9d4cb6fbfbb1d01e7))
* cut releases locally, without a GitHub App ([ffbdc31](https://github.com/FormulaMonks/renderizr/commit/ffbdc319a37a7e000b1c6018b893d62457f319ab))
* **ci:** let release artifacts be attached to a hand-cut tag ([988d5b4](https://github.com/FormulaMonks/renderizr/commit/988d5b4fb79500c4356ac955196abce672054504))

### Fixed

* **deps:** clear GHSA-mw96-cpmx-2vgc by upgrading rollup ([38ed5d8](https://github.com/FormulaMonks/renderizr/commit/38ed5d85b7d57b728354c25b7431fc64aa273f83))
* **ci:** anchor release-please to the 1.0.0 commit ([3acbf0c](https://github.com/FormulaMonks/renderizr/commit/3acbf0c5c196b3ad191babb38d8d1cc546693e13))

### Documentation

* tell readers how to install the skill ([93b87d7](https://github.com/FormulaMonks/renderizr/commit/93b87d742f835c4a011cf73ec4c416109578abeb))

## 1.0.0 - 2026-08-16

The first public version. It was never tagged — the version landed in the manifest and the first release cut from this repository is 1.1.0, so there is no `v1.0.0` to link to. Everything below already worked; what changed is that it is now versioned, licensed, tested in CI and documented for people who did not write it.

This entry is hand-written because there was no previous release for release-please to measure against. Every entry after this one is generated from commit messages.

### Added

- **The CLI.** `npx github:FormulaMonks/renderizr <workspace.json|url>` renders a Structurizr workspace into `./structurizr-output`. Node 20 or newer is the only requirement — no JVM, no Docker, no Graphviz, no PlantUML.
- **Every view in the workspace**, listed down the side: system landscape, context, container, component, dynamic, deployment, image, filtered and custom views, each with its own key.
- **The real Structurizr renderer**, vendored from [structurizr/structurizr](https://github.com/structurizr/structurizr) rather than re-implemented. Diagrams pan and zoom, dynamic views play back step by step, and the description and technology labels toggle.
- **Workspace documentation** as pages, with a table of contents and heading anchors. Markdown gets GitHub-style alerts, permalinks and syntax highlighting; AsciiDoc sections are converted rather than dumped as literal markup.
- **The decision log**: status pills, supersessions and amendments, decisions grouped by year, and a header counting how many are recorded and how many still stand.
- **Light and dark**, following the reader's system setting until they choose otherwise, with separate preferences for the page and for the diagrams.
- **Hash-based routing**, so a link to a view, a document or a decision survives a reload, works over `file://` and works inside a sandboxed frame.
- **`--single-file`**, which inlines every stylesheet, script, font, icon and the workspace itself into one document that makes no network requests, and emits `artifact.html` alongside it for hosts that supply their own document scaffolding.
- **Branding and layout flags**: `--out`, `--base`, `--logo`, `--logo-alt`, `--logo-href`, `--font`, `--font-weights`, `--font-subsets`, `--font-italic`, `--help`. Fonts are fetched at build time and embedded as woff2 data URIs, so a branded build stays as offline as an unbranded one.
- **Release automation**: versions, tags, GitHub Releases and this changelog are derived from conventional commits, and each Release carries a source tarball and a rendered example — as a static site and as a single self-contained file. Nothing is published to a registry; `npx github:FormulaMonks/renderizr` reads git.
- **Project documentation** for a public repository: README, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, SUPPORT, MAINTAINERS, THIRD-PARTY-NOTICES, issue and pull request templates, and CODEOWNERS.

[1.1.0]: https://github.com/FormulaMonks/renderizr/releases/tag/v1.1.0
