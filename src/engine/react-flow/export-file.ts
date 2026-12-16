/**
 * The page side of an export (ADR 21): the text setting, the title block and
 * the file the serializer's SVG becomes, as SVG or PNG.
 */

import { splitAuthor } from "../../model";
import type { ExportFormat, FontMetrics } from "../contract";
import type { ExportedSvg, TextSetting, TitleBlockText } from "./export-svg";
import { canvasMeasure, diagramFontFamily } from "./fonts";

/** For a browser whose canvas gives no font metrics. */
const FALLBACK_METRICS = { ascent: 0.9, descent: 0.22 };

/** Quoted or not, but "Inter Tight" does not name "Inter". */
export function declaresFamily(declared: string, family: string): boolean {
    const name = declared.trim().replace(/^(["'])(.*)\1$/, "$2");
    return name !== "" && name === family;
}

/** Builds embed each face as a `data:` URL, so the SVG fetches nothing. */
function fontFaces(family: string | null): string {
    if (!family) return "";
    const rules: string[] = [];
    // A workspace of a set adopts its faces on entry (ADR 26).
    for (const sheet of [
        ...Array.from(document.styleSheets),
        ...(document.adoptedStyleSheets ?? []),
    ]) {
        let list: CSSRuleList;
        try {
            list = sheet.cssRules;
        } catch {
            // A cross-origin sheet hides its rules; none of ours is one.
            continue;
        }
        for (const rule of Array.from(list)) {
            if (
                rule instanceof CSSFontFaceRule &&
                declaresFamily(
                    rule.style.getPropertyValue("font-family"),
                    family,
                )
            )
                rules.push(rule.cssText);
        }
    }
    return rules.join("");
}

/**
 * Only `--font` faces embed. The build's `hhea` `metrics` beat the canvas's,
 * which round to whole pixels, unless a Mermaid `source` family sets the text.
 */
export function textSetting(
    font: string | null,
    source?: string,
    metrics?: FontMetrics | null,
): TextSetting {
    const family = diagramFontFamily(font, source);
    const context = document.createElement("canvas").getContext("2d");
    let { ascent, descent } = FALLBACK_METRICS;
    if (metrics && !source) {
        ({ ascent, descent } = metrics);
    } else if (context) {
        context.font = `100px ${family}`;
        const metrics = context.measureText("Hg");
        if (metrics.fontBoundingBoxAscent) {
            ascent = metrics.fontBoundingBoxAscent / 100;
            descent = metrics.fontBoundingBoxDescent / 100;
        }
    }
    return {
        measure: canvasMeasure(document, family),
        ascent,
        descent,
        family,
        fontFaces: fontFaces(font),
    };
}

const field = (value: unknown) => (typeof value === "string" ? value : "");

export function modifiedDate(value: unknown, locale?: string): string {
    const date = new Date(field(value));
    return field(value) && !Number.isNaN(date.getTime())
        ? date.toLocaleDateString(locale)
        : "";
}

export const UNKNOWN = "Unknown";

export function titleBlockText(
    workspace: Record<string, unknown>,
    title: string,
    description: string,
    built: unknown,
    version?: string | null,
    perspective?: string,
): TitleBlockText {
    const split = splitAuthor(description);
    return {
        view: title,
        description: split.description,
        ...(perspective && { perspective }),
        user:
            split.author?.trim() ||
            field(workspace.lastModifiedUser).trim() ||
            field(workspace.lastModifiedAgent).trim() ||
            UNKNOWN,
        modified:
            modifiedDate(workspace.lastModifiedDate) ||
            modifiedDate(built) ||
            UNKNOWN,
        credit: version
            ? `Created with Renderizr v${version}`
            : "Created with Renderizr",
    };
}

/* ---------------- PNG (ADR 21) */

/** Every browser draws a canvas this large. */
export const MAX_PIXELS = 16_777_216;

const PNG_SCALE = 2;

/** Twice the export's size, or as large as `MAX_PIXELS` allows, keeping its shape. */
export function pngSize(
    width: number,
    height: number,
): { width: number; height: number } {
    const scale = Math.min(PNG_SCALE, Math.sqrt(MAX_PIXELS / (width * height)));
    const png = {
        width: Math.max(1, Math.floor(width * scale)),
        height: Math.max(1, Math.floor(height * scale)),
    };
    // A side held at one pixel can leave the other past the cap.
    if (png.width * png.height > MAX_PIXELS) {
        if (png.width >= png.height)
            png.width = Math.floor(MAX_PIXELS / png.height);
        else png.height = Math.floor(MAX_PIXELS / png.width);
    }
    return png;
}

/** Not a `blob:` URL: Chrome taints a canvas that draws one, and gives no PNG. */
const svgDataUrl = (svg: string) =>
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

const nextFrame = () =>
    new Promise((resolve) => requestAnimationFrame(resolve));

async function rasterize(
    svg: string,
    width: number,
    height: number,
): Promise<Blob> {
    const image = new Image();
    image.src = svgDataUrl(svg);
    await image.decode();
    const canvas = document.createElement("canvas");
    const size = pngSize(width, height);
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser gives no canvas to draw on");
    // Safari draws an SVG's embedded font only from the second drawing on:
    // draw, wait a frame and draw again.
    context.drawImage(image, 0, 0, size.width, size.height);
    await nextFrame();
    context.clearRect(0, 0, size.width, size.height);
    context.drawImage(image, 0, 0, size.width, size.height);
    return new Promise((resolve, reject) =>
        canvas.toBlob(
            (blob) =>
                blob
                    ? resolve(blob)
                    : reject(new Error("The canvas gave no PNG")),
            "image/png",
        ),
    );
}

export async function exportBlob(
    { svg, width, height }: ExportedSvg,
    format: ExportFormat,
): Promise<Blob> {
    if (format === "png") return rasterize(svg, width, height);
    return new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
}
