/**
 * Collapsed sections in rendered documentation: opens the ones around a
 * link's target, and prints every one open.
 */
import { CLASSES } from "../model/documentation-classes";
import "./collapsed-sections.module.css";

/** So a link to a heading inside one lands on something the reader sees. */
export function openAround(target: Element | null): void {
    for (
        let details = target?.closest("details");
        details;
        details = details.parentElement?.closest("details")
    ) {
        details.setAttribute("open", "");
    }
}

let openedForPrint: Element[] = [];

const openForPrint = () => {
    openedForPrint = Array.from(
        document.querySelectorAll(`details.${CLASSES.collapsed}`),
    ).filter((details) => !details.hasAttribute("open"));
    for (const details of openedForPrint) details.setAttribute("open", "");
};

const restoreAfterPrint = () => {
    for (const details of openedForPrint) details.removeAttribute("open");
    openedForPrint = [];
};

if (typeof window !== "undefined") {
    window.addEventListener("beforeprint", openForPrint);
    window.addEventListener("afterprint", restoreAfterPrint);
}
