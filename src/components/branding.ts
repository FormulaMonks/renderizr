/**
 * Applies a workspace's color and font as the reader enters it (ADR 26), all
 * through the CSSOM: no `<style>`, and the inline color beats the build's rule.
 */

import type { Branding } from "virtual:renderizr/set";
import { setMermaidPrimaryColor } from "../model/mermaid-styles";

const fontSheets = new Map<string, CSSStyleSheet>();

let adopted: CSSStyleSheet | null = null;

function adoptFontSheet(sheet: CSSStyleSheet | null) {
    if (sheet === adopted) return;
    const others = document.adoptedStyleSheets.filter(
        (held) => held !== adopted,
    );
    document.adoptedStyleSheets = sheet ? [...others, sheet] : others;
    adopted = sheet;
}

function fontSheet(css: string): CSSStyleSheet {
    let sheet = fontSheets.get(css);
    if (!sheet) {
        sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
        fontSheets.set(css, sheet);
    }
    return sheet;
}

export function applyBranding({ font, primaryColor }: Branding) {
    const root = document.documentElement.style;
    if (primaryColor) root.setProperty("--color-primary", primaryColor);
    else root.removeProperty("--color-primary");
    setMermaidPrimaryColor(primaryColor);

    if (typeof CSSStyleSheet === "function" && document.adoptedStyleSheets)
        adoptFontSheet(font?.css ? fontSheet(font.css) : null);
}
