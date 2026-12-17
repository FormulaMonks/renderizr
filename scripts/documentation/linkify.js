/**
 * GitHub's autolinks: bare URLs, `www.` addresses and email addresses become
 * links. `www.` is a scheme of its own, so a bare domain (`README.md`) stays text.
 *
 * @param {import("markdown-it").default} md
 */
export function linkify(md) {
    md.set({ linkify: true });

    /** @type {RegExp | undefined} */
    let host;
    md.linkify.add("www.", {
        validate(text, pos, self) {
            host ??= new RegExp(
                self.re.get_url_host_port().source + self.re.get_path().source,
                "iy",
            );
            host.lastIndex = pos;
            return host.exec(text)?.[0].length ?? 0;
        },
        normalize(match) {
            match.url = `http://${match.url}`;
        },
    });
}
