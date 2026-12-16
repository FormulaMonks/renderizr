/**
 * The page's footer: one line that says what is on screen and credits
 * Renderizr.
 */

import type { ModelView } from "../model";

export type DisclaimerKind = "c4" | "mermaid" | "image" | "docs" | "adrs";

const link = (href: string, text: string) =>
    `<a href="${href}" target="_blank">${text}</a>`;

const STRUCTURIZR = link("https://structurizr.com/", "Structurizr");
const REACT_FLOW = link("https://reactflow.dev/", "React Flow");
const RENDERIZR = link(
    "https://github.com/FormulaMonks/renderizr",
    "Renderizr",
);

const OPENINGS: Record<DisclaimerKind, string> = {
    c4: `Diagrams from a ${STRUCTURIZR} workspace, in ${link("https://c4model.com/", "C4 notation")}, drawn with ${REACT_FLOW}.`,
    mermaid: `Diagrams from a ${STRUCTURIZR} workspace, from ${link("https://mermaid.js.org/", "Mermaid")} source, drawn with ${REACT_FLOW}.`,
    image: `Diagrams from a ${STRUCTURIZR} workspace.`,
    docs: `A ${STRUCTURIZR} workspace's documentation.`,
    adrs: `A ${STRUCTURIZR} workspace's decisions.`,
};

/**
 * A site outlives the version that built it, so the footer names it; it stays
 * out rather than faked when the build couldn't read it.
 */
export function disclaimerHtml(
    kind: DisclaimerKind,
    version: string | null,
): string {
    const credit = version ? `${RENDERIZR} v${version}` : RENDERIZR;
    return `${OPENINGS[kind]} Created with ${credit}.`;
}

export function disclaimerKind(view: Pick<ModelView, "type">): DisclaimerKind {
    if (view.type === "Mermaid") return "mermaid";
    if (view.type === "Image") return "image";
    return "c4";
}

export function showDisclaimer(kind: DisclaimerKind): void {
    const footer = document.getElementById("disclaimer");
    if (footer) footer.innerHTML = disclaimerHtml(kind, __RENDERIZR_VERSION__);
}
