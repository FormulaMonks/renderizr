# Comments

Comments are a smell. Write as few as possible and keep each one short; `CODING_STANDARDS.md` holds the full rule under _Comments_.

- No comment runs past two lines of prose. `pnpm lint:comments` fails the build otherwise.
- Prefer a clearer name, a smaller function or a test to a comment. A comment says why, never what.
- Put research, history and reasoning in an ADR, the issue or the pull request, and cite it: `(ADR 3)`.
