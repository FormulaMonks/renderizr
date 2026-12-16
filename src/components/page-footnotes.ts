/**
 * Footnotes per page (ADR 31): each page of a split section shows the
 * footnotes its own references use.
 */
import { CLASSES } from "../model/documentation-classes";

export const isFootnotes = (element: Element) =>
    element.classList.contains(CLASSES.footnotes);

const target = (link: Element) => (link.getAttribute("href") ?? "").slice(1);

/**
 * Footnotes move in and out of the one list, so each id stays on the page
 * once and every link scrolls to an element on screen.
 */
export default class PageFootnotes {
    #section: HTMLElement | null;
    #list: HTMLElement | null;
    #items: HTMLElement[];

    /** @param root The rendered section, its blocks as children. */
    constructor(root: HTMLElement) {
        this.#section =
            (Array.from(root.children).find(isFootnotes) as
                | HTMLElement
                | undefined) ?? null;
        this.#list = this.#section?.querySelector<HTMLElement>("ol") ?? null;
        this.#items = Array.from(this.#list?.children ?? []) as HTMLElement[];
    }

    show(nodes: HTMLElement[]): void {
        if (!(this.#section && this.#list)) return;

        const references = nodes.flatMap((node) =>
            Array.from(node.querySelectorAll(`.${CLASSES.footnoteRef} a`)),
        );
        const used = new Set(references.map(target));
        const onPage = new Set(references.map((reference) => reference.id));

        for (const item of this.#items) {
            if (!used.has(item.id)) {
                item.remove();
                continue;
            }
            for (const link of Array.from(
                item.querySelectorAll(`.${CLASSES.footnoteBackref}`),
            )) {
                if (onPage.has(target(link))) link.removeAttribute("hidden");
                else link.setAttribute("hidden", "");
            }
            this.#list.appendChild(item);
        }

        if (used.size) this.#section.removeAttribute("hidden");
        else this.#section.setAttribute("hidden", "");
    }
}
