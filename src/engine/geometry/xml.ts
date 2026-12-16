/** Escapes text for SVG written by hand: indicators and exports (ADR 21). */
/** Safe between tags and inside a double-quoted attribute value. */
export const escapeXml = (text: string) =>
    text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
