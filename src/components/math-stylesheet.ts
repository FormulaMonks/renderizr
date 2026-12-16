/**
 * Temml's stylesheet for the MathML the build writes (ADR 31). `?inline` keeps
 * it out of `renderizr.css`; the page writes no `<style>` element at runtime.
 */
import css from "temml/dist/Temml-Local.css?inline";

let sheet: CSSStyleSheet | null = null;

export function addMathStylesheet(): void {
    if (typeof CSSStyleSheet !== "function" || !document.adoptedStyleSheets)
        return;
    if (!sheet) {
        sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
    }
    if (document.adoptedStyleSheets.includes(sheet)) return;
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}
