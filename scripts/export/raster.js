/**
 * The PNG of `renderizr export` (ADR 32), drawn by resvg from the faces
 * fontkit measured. The native resvg-js ignores `fontBuffers`: pass files.
 */

let resvgClass;

async function loadResvg() {
    if (!resvgClass) {
        const module = await import("@resvg/resvg-js");
        resvgClass = (module.default ?? module).Resvg;
    }
    return resvgClass;
}

/** resvg's own `fitTo` rounds the height up. */
export const sizedSvg = (svg, { width, height }) =>
    svg.replace(
        /^<svg([^>]*?) width="[^"]*" height="[^"]*"/,
        `<svg$1 width="${width}" height="${height}" preserveAspectRatio="none"`,
    );

/**
 * With system fonts loaded, resvg would draw a named family in an installed
 * Arial or Georgia; pinned, only the glyphs the faces lack fall back.
 */
export const pinnedFamilies = (svg, family) =>
    svg.replace(
        /(\sfont-family=)"[^"]*"/g,
        `$1"&quot;${family.replace(/["&<]/g, "")}&quot;"`,
    );

/**
 * `systemFonts` only for text the faces lack: loading them takes a fifth of a
 * second.
 */
export async function rasterize(
    svg,
    size,
    { family, files, systemFonts = false },
) {
    const Resvg = await loadResvg();
    const drawn = systemFonts ? pinnedFamilies(svg, family) : svg;
    const resvg = new Resvg(sizedSvg(drawn, size), {
        font: {
            fontFiles: files,
            loadSystemFonts: systemFonts,
            defaultFontFamily: family,
            sansSerifFamily: family,
        },
    });
    return resvg.render().asPng();
}
