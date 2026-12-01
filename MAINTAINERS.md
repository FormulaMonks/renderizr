# Maintainers

## Current maintainers

| Name         | GitHub                                                     | Areas                                                                                               |
| ------------ | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Andrés Zorro | [@andreszorro-monks](https://github.com/andreszorro-monks) | Everything: the build pipeline in `scripts/`, the app and the React Flow engine in `src/`, releases |

[Monks Tech Services](https://www.monkstechservices.com) stewards Renderizr and licenses it under [MIT](LICENSE). Contact for anything that needs to reach a human privately: **andres.zorro@monks.com**.

That table has exactly one row, and it is worth saying so plainly rather than implying a committee: this is a small project with a single maintainer today. It is why review turnaround takes days rather than hours, and it is the main reason the second half of this document exists.

### Maintainers are not the same set as accounts with write access

Being listed above means holding the responsibilities below. It is not the same thing as holding a GitHub permission, and on this repository the two genuinely differ, so here is the real picture as of 2026-08-16 — reproduce it with `gh api repos/FormulaMonks/renderizr/collaborators --paginate --jq '.[] | [.login, .role_name] | @tsv'`:

- **One direct collaborator**: `@andreszorro-monks`, the maintainer in the table.
- **Seven accounts with `admin`** — `@andreszorro-monks`, `@juanwingo`, `@joshrobichaud`, `@Charlygm23`, `@AlejoRomero98`, `@sergio-correa-monks`, `@YinetC`. Six of those inherit it from FormulaMonks org membership rather than from any decision about this repository, and none of them has volunteered for the review, triage and release duties below.
- **Ninety-eight accounts with `read`**, likewise inherited from the organization.

So an account with the technical ability to push to `main` is not thereby a maintainer here, and the rules in the next section bind everyone with the ability regardless of whether they wanted the title. If you hold inherited admin and would like the row and the responsibilities, see [Becoming a maintainer](#becoming-a-maintainer); if you hold it and would rather not, say so and we will remove it.

## What a maintainer does

The job, for anyone in the table above:

- **Triage.** Read new issues, reproduce or ask for what is missing, label, close duplicates. Every issue form stamps `needs triage` alongside its domain label, so the queue is [`is:issue is:open label:"needs triage"`](https://github.com/FormulaMonks/renderizr/issues?q=is%3Aissue+is%3Aopen+label%3A%22needs+triage%22) and removing that label is what "triaged" means here. GitHub silently drops labels that do not exist, so this only works once someone runs `gh label create "needs triage" --color FBCA04 --description "Reporter-selected; a maintainer has not confirmed it yet"` — it is on the [repository-setup checklist](#repository-setup-still-to-be-done) and is not done yet.
- **Review.** Read pull requests against the expectations in [CONTRIBUTING.md](CONTRIBUTING.md#pull-requests), mark comments as blocking / suggestion / nit, and say yes or no rather than leaving things to rot.
- **Merge.** Squash-merge approved, green pull requests, writing a squash message that describes the whole change as a conventional commit — that line becomes the changelog entry. GitHub prefills the squash message from the pull request title, and the `pr title` job in [`ci.yml`](.github/workflows/ci.yml) already ran the repository's `commitlint.config.cjs` over that title, so a green PR has a parseable message waiting. Check that it describes the _whole_ change rather than the last commit; the machine can only check the grammar.
- **Release.** Nobody tags by hand — either the workflow does it or `pnpm release:pr` does, and both run the same tool. With the `RENOVATE_TOKEN` secret set, `.github/workflows/release.yml` runs release-please on every push to `main`, which keeps a `chore(main): release X.Y.Z` pull request open with the version bump and the changelog entry; merging that pull request is what creates the `vX.Y.Z` tag and publishes the GitHub Release with its artifacts. A maintainer's job is to review that PR and decide when there is enough to ship. Nothing is published to a registry: `package.json` is private and there is no publish job, so the GitHub Release is the whole distribution channel. **The first release is the exception**: `release-as` in `release-please-config.json` pins it to `0.1.0`, and a maintainer has to delete that pin once `v0.1.0` exists — see [After the first release](#after-the-first-release).
- **Answer security reports** within the timelines in [SECURITY.md](SECURITY.md).
- **Enforce the [Code of Conduct](CODE_OF_CONDUCT.md).**

What a maintainer is _not_: an owner of the roadmap by fiat. We settle disagreements in the open, on the issue or the PR. A decision that changes something architectural belongs in `architecture/decisions` as an ADR — the directory is there, empty and waiting for its first one, and Renderizr renders its own workspace, so those decisions end up on the site the tool builds.

## The rules maintainers hold themselves to

A ruleset governs `main`: it requires a pull request with every review thread resolved and a passing `ci` check, and blocks deletion and force pushes. It requires no approving review, and it carries a `RepositoryRole` bypass set to `always`, so the review rule below, and every rule for anyone holding that role or for any app added to the bypass list, stays a promise rather than a setting. They bind every account that can push, including the inherited-admin ones listed above. Hold us to them in public if we break them.

- **No direct pushes to `main`.** Maintainers open pull requests like everyone else.
- **Every merge needs a passing CI run and an approving review from someone other than the author.** With one maintainer, that means a maintainer's own change waits for a second reviewer — a contributor's review counts and is welcome.
- **No self-merging a change nobody has read.** The single genuine exception is a revert of something currently broken on `main`, which a maintainer may merge immediately and explain afterward on the PR.
- **Releases come from `main`**, never from a branch, and never with a red CI.

## Repository setup still to be done

A handful of things this repository documents live in GitHub's settings, not in a file, so no pull request can turn them on. Each line below records the state as measured, the command that measures it, and who can change it. Tick them off before, or shortly after, the repository goes public.

- [x] **Set GitHub Pages to deploy from GitHub Actions.** Done: `gh api repos/FormulaMonks/renderizr/pages --jq .build_type` reports `workflow`, and <https://formulamonks.github.io/renderizr/> serves the architecture documentation that `.github/workflows/pages.yml` renders from each release's tag. README.md links to it at the top. The workflow's `preflight` job still reads `build_type` on every run, and skips the build and deploy jobs with a notice if Source ever goes back to "Deploy from a branch".
- [ ] **`needs triage` label.** Not created: `gh label list --repo FormulaMonks/renderizr` lists the nine GitHub defaults and nothing else, while all four issue forms request it. GitHub drops labels that do not exist, silently, so the triage queue is empty for the wrong reason. Fix: `gh label create "needs triage" --color FBCA04 --description "Reporter-selected; a maintainer has not confirmed it yet"`.
- [x] **A ruleset on `main`.** Done — ruleset `main` (id 20920223) is active over `~DEFAULT_BRANCH` and requires a pull request with every review thread resolved and the `ci` status check, and blocks deletion and non-fast-forward pushes. It requires no approving review and no code-owner review, so a pull request can merge as soon as `ci` passes. Two things about it are worth knowing rather than rediscovering. It carries a `RepositoryRole` bypass set to `always`, so the rules in [the section above](#the-rules-maintainers-hold-themselves-to) remain a promise for anyone holding that role — remove the bypass if you want them enforced against everybody, including yourself. And it enables the `code_coverage` rule with a 70% minimum, which nothing in CI feeds: no workflow uploads a coverage report. `pnpm test:coverage` exists and reports ~99% if you want to wire it up; otherwise turn the rule off.
- [x] **The Renovate token.** Done: the repository secret `RENOVATE_TOKEN` holds a fine-grained personal access token, and a debug run of `renovate.yml` sets the `renovate/stability-days` status on a branch and opens its pull request. `gh run list --workflow renovate.yml` measures it: a run that fails says Renovate did not finish the repository. Scope the token to this repository and give it the permissions Renovate's GitHub platform documentation lists: _Contents_, _Pull requests_, _Issues_, _Commit statuses_ and _Workflows_ set to read and write, _Dependabot alerts_ read-only, and the organization's _Members_ read-only. Renovate pushes branches and merges through _Contents_, opens and updates pull requests through _Pull requests_, and keeps the dependency dashboard issue and its labels through _Issues_. It sets `renovate/stability-days` on every branch through _Commit statuses_: without that permission GitHub answers 403, Renovate stops at the first branch with `repository-changed`, and `renovate.yml` fails the run to say so. It edits the pinned action digests in `.github/workflows` through _Workflows_, since GitHub rejects any push that touches that folder without it. _Dependabot alerts_ feeds `vulnerabilityAlerts` in `renovate.json`. Renovate commits, opens pull requests and merges as the account that owns the token, which today is a maintainer's own account: move it to a machine account in the FormulaMonks organization when you can. The token expires on 2027-10-05 (GitHub reports the date in the `github-authentication-token-expiration` header of every API response), so put the rotation in a calendar. `renovate.yml` needs a token of its own because GitHub starts no workflow for a push or pull request made with `GITHUB_TOKEN`: `ci` would never report on Renovate's branches. Without the secret, `renovate.yml` skips Renovate and says so in a warning, and the run stays green. Understand the trade the token makes. Every patch and minor update that passes the full suite and both render modes merges without a human reading it, including the packages inlined into rendered output (react, react-dom, `@xyflow/**`, `@dagrejs/**`, bootstrap-icons, markdown-it, highlight.js, history and vite). Two things bound the blast radius: majors and lock file maintenance never auto-merge, and `minimumReleaseAge` holds each update back after its release (14 days for `@dagrejs/**`, 3 days for everything else). Renovate needs no ruleset bypass, since the ruleset above requires no review. If the token's account holds the role in the ruleset's bypass list, its merges also skip the `code_coverage` rule. `release.yml` runs release-please with the same token, for the same reason: "Allow GitHub Actions to create and approve pull requests" is off for this repository, so `GITHUB_TOKEN` cannot open the release pull request, and `ci` would not run on one it opened. _Contents_, _Pull requests_ and _Issues_ cover everything release-please writes (the release branch, the tag and the GitHub Release; the pull request; its labels), and the release pull request belongs to the token's owner. Without the secret, `release.yml` skips release-please with a warning, and `pnpm release:pr` does the same job from a maintainer's own `gh` login.
- [ ] **Private vulnerability reporting.** SECURITY.md sends reporters to `/security/advisories/new` and already tells them to fall back to email if that link 404s, so the document is true either way, but the form only appears once the setting is on, and GitHub only offers the setting on public repositories. Turn it on the same day the repository becomes public (Settings → Advanced Security → Private vulnerability reporting).
- [ ] **Secret scanning, push protection and Dependabot alerts.** All disabled today: `gh api repos/FormulaMonks/renderizr --jq .security_and_analysis` reports `disabled` for every key. They are free on public repositories and cost nothing to leave on.

Nothing else in this repository depends on a setting. Discussions is deliberately off (`has_discussions: false`), which is what SUPPORT.md describes, and no file links to a Discussions tab on this repository.

### What is broken until the repository is public — and is expected to be

Two things in `README.md` are wrong today, on purpose, and neither is a bug to file. Both break because the repository is private, both fix themselves the moment it is public and this work is on `main`, and nobody should remove either in the meantime: deleting them would mean shipping a README that is _permanently_ missing a badge row and an install command in order to avoid looking wrong for a week.

- **Two of the three README badges render an error.** shields.io reads `api.github.com` anonymously, and on a private repository those calls 404. Measured by fetching each badge URL today:

    | Badge     | Renders as                                                                                                   |
    | --------- | ------------------------------------------------------------------------------------------------------------ |
    | `ci`      | `ci: repo or workflow not found`                                                                             |
    | `node`    | `node: ≥ 20` — fine, and always will be: it is a static `img.shields.io/badge/…`, so it never touches GitHub |
    | `license` | `license: repo not found`                                                                                    |

    The `license` badge fixes itself the moment the repository is public. The `ci` badge additionally needs `.github/workflows/ci.yml` to exist _on the default branch_, so it stays broken until someone merges this branch, even after the repository is public. Expect: public + merged → both go green, with no edit to README.md.
- **`npx github:FormulaMonks/renderizr` hangs for anyone without repo access.** It is the first command in README.md, and on a machine that has never authenticated to GitHub it produces no output at all — a clean-machine smoke test had it still running, silent, at 120 seconds. The cause is not npm: `npx` shells out to `git`, and this repository is not readable anonymously. Confirm the cause without a clean machine —

    ```bash
    curl -s -o /dev/null -w '%{http_code}\n' https://api.github.com/repos/FormulaMonks/renderizr
    ```

    404 today, 200 once it is public. Anonymous git then has nothing to authenticate with, the credential helper blocks on a prompt, and a piped `npx` never answers it — hence silence rather than an error. Nothing in this repository can improve that; it is git's prompt, not ours. Note that a maintainer _cannot_ reproduce it on their own laptop: the macOS keychain helper supplies credentials and the clone simply works. Public repository → the clone succeeds for everyone and the command works as documented.

Do not "fix" either by removing it. The only correct action is to make the repository public and merge this branch, then re-check both in a browser and on a machine that has never authenticated to GitHub.

### After the first release

- [ ] **Remove `release-as` from `release-please-config.json`.** It pins the version to `0.1.0` so that the first generated release matches the version `CHANGELOG.md` already names. It is not self-clearing: left in place, release-please would also propose _every_ subsequent release as `0.1.0`. Delete the line in the first pull request after the `v0.1.0` tag exists, in the same review that drops the hand-written `## [Unreleased]` section from `CHANGELOG.md`.

## Becoming a maintainer

There is no application form, no minimum commit count and no waiting period to satisfy. The bar is straightforward: **we invite people whose reviews we already trust.**

Concretely, the path that works:

1. **Land a few pull requests.** Not necessarily large ones. What we read is whether your changes come with tests, whether you update the docs in the same PR, and whether you take review feedback as information rather than as an obstacle.
2. **Start reviewing other people's.** This matters more than the first point. A contributor who reviews already does the actual job; someone who only writes code does not yet. Reviewing does not require write access — anyone can comment on any PR, and a thoughtful review from a non-maintainer carries real weight here.
3. **Triage a few issues.** Reproduce a bug report, narrow it down, say what you found. That is the least glamorous and most useful thing anyone does in this repository.
4. **You will be asked.** An existing maintainer opens an issue proposing you, the current maintainers agree, and if you say yes you get write access, a row in the table above, and a place in the security advisory list. We add nobody without asking them first.

If you want this and it has not happened, say so — open an issue or email the address at the top. Ambition stated out loud is not presumptuous; it is useful information, and with one maintainer we are more likely to be short of hands than short of candidates.

### What you take on

Write access comes with the obligations listed above, plus one that has no calendar entry: **responding**. A maintainer who is out of time is fine; a maintainer who goes silent on an open security report is not. If life gets busy, say so on the issue or move yourself to emeritus — both are entirely normal and neither is a judgment.

## Stepping down

Open a pull request moving yourself to the table below. We require no explanation, expect no notice period, and hold nothing against anyone. If a maintainer is unreachable for six months, another maintainer may move them to emeritus and revoke write access; the row and the credit stay, and coming back is a pull request away.

## Emeritus maintainers

Nobody yet. This section exists so that the first person to step away lands somewhere with their name intact rather than being quietly deleted.
