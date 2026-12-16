/**
 * An icon that reads in both color schemes, on every view.
 *
 * Icons reach the page as data URIs and draw in an `<img>`, which knows
 * nothing of the page: `currentColor` resolves to black and an icon with no
 * color draws black. On the dark canvas both vanish. Two rules, neither of
 * which alters what an icon set fixes:
 *
 * - An SVG that draws in `currentColor` asks to take the color of the text
 *   around it (Tabler, Lucide, Font Awesome). It gets the element's text
 *   color, on its root's `color` attribute, in both schemes.
 * - An SVG whose every color is dark, such as Red Hat's black outlines, is
 *   left as it is and, on dark, sits on a light tile, the way a printed
 *   logo keeps its colors on a dark page. Sets whose terms forbid recoloring
 *   (Red Hat, AWS, Azure, Cisco) are never recolored.
 *
 * An author's own `colorScheme: "Dark"` icon still wins: it is the icon the
 * style already resolved to, and it comes through here like any other.
 */

const SVG_URI = "data:image/svg+xml";

/** The SVG source of a data URI, if it is one. */
function svgOf(uri: string): string | undefined {
    if (!uri.startsWith(SVG_URI)) return undefined;
    const comma = uri.indexOf(",");
    const head = uri.slice(0, comma);
    const body = uri.slice(comma + 1);
    try {
        return head.endsWith(";base64") ? atob(body) : decodeURIComponent(body);
    } catch {
        return undefined;
    }
}

/** A data URI for `svg`, percent-encoded like the build's. */
const uriOf = (svg: string) => `${SVG_URI},${encodeURIComponent(svg)}`;

const NAMED: Record<string, string> = {
    black: "#000000",
    white: "#FFFFFF",
};

/** Relative luminance of `#rgb`/`#rrggbb`, 0 to 1, or undefined. */
function luminance(color: string): number | undefined {
    let hex = (NAMED[color.toLowerCase()] ?? color).replace("#", "");
    if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
    if (!/^[0-9a-f]{6}$/i.test(hex)) return undefined;
    const [r, g, b] = [0, 2, 4].map((at) => {
        const c = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Every paint an SVG names in `fill`, `stroke` or `stop-color`. */
function paintsOf(svg: string): string[] {
    const paints: string[] = [];
    const pattern =
        /(?:^|[\s;{"'])(?:fill|stroke|stop-color)\s*[:=]\s*["']?\s*([^"';\s>)}]+\)?)/gi;
    for (const match of svg.matchAll(pattern)) paints.push(match[1]);
    return paints;
}

/** Below this luminance an icon's color vanishes on the dark canvas. */
const DARK = 0.12;

export type SchemeIcon = {
    src: string;
    /** Draw it on a light tile: its colors are all dark, on the dark canvas. */
    tile?: true;
};

/** The icon to draw for `icon` in `scheme`, beside text in `color`. */
export function schemeIcon(
    icon: string,
    color: string,
    scheme: "light" | "dark",
): SchemeIcon {
    const svg = svgOf(icon);
    if (!svg) return { src: icon };
    if (/currentColor/i.test(svg)) {
        // Drop every `color` the root already sets, wherever it sits, so the
        // root never carries the attribute twice.
        const colored = svg.replace(
            /<svg\b([^>]*)>/i,
            (_, attributes: string) =>
                `<svg${attributes.replace(/\s+color\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")} color="${color}">`,
        );
        return { src: uriOf(colored) };
    }
    if (scheme !== "dark") return { src: icon };
    const paints = paintsOf(svg).filter(
        (p) => p !== "none" && !p.startsWith("url("),
    );
    // No paint at all draws black, the SVG default.
    const levels = (paints.length ? paints : ["#000000"]).map(luminance);
    // A color we cannot read (rgb(), hsl(), a name) might be light.
    if (levels.some((l) => l === undefined)) return { src: icon };
    const dark = levels.every((l) => (l as number) < DARK);
    return dark ? { src: icon, tile: true } : { src: icon };
}
