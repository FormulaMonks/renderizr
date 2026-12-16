/** Draws the page the hash address's `page` parameter names. */

import type { Location } from "history";
import type Page from "../pages/_page";
import Component from "./_component";
import history from "history/hash";
import { inOtherWorkspace, workspaceOf } from "../workspace-trail";

export default class Router extends Component {
    #pageContainer: HTMLElement;
    #pages: Map<string, Page> = new Map();
    #currentPage: Page | null = null;
    /** The workspace of the set the pages on screen belong to (ADR 26). */
    #workspace: string | null = workspaceOf(history.location.pathname);

    constructor(element: HTMLElement, pages: Page[]) {
        super(element);
        this.#pageContainer = element;
        this.#pages = this.#byName(pages);

        const search = new URLSearchParams(history.location.search);
        const page = search.get("page");

        history.listen((update) => {
            // An address in another workspace waits for its pages.
            if (inOtherWorkspace(update.location.pathname, this.#workspace))
                return;
            const currentPageName = this.#currentPage?.name.toLowerCase();
            const search = new URLSearchParams(update.location.search);
            const page = search.get("page");

            // Back, Forward or a pasted link: the URL already says where we
            // are, so record nothing.
            if (page && currentPageName !== page) {
                this.navigateTo(page, update.location.search, true);
            }
        });

        const [firstPage] = this.#pages.keys();
        // The first render only fills in what the URL left out.
        this.navigateTo(page ?? firstPage, history.location.search, true);
    }

    #byName(pages: Page[]) {
        return new Map(
            pages.map((pageInstance) => [
                pageInstance.name.toLowerCase(),
                pageInstance.setContainer(this.#pageContainer),
            ]),
        );
    }

    /**
     * For the workspace the reader entered (ADR 26). The address only gains
     * what it left out, so nothing is pushed.
     */
    replacePages(pages: Page[]): void {
        this.#currentPage?.clear();
        this.#currentPage = null;
        this.#pages = this.#byName(pages);
        const [firstPage] = this.#pages.keys();
        const page = new URLSearchParams(history.location.search).get("page");
        this.navigateTo(page ?? firstPage, history.location.search, true);
    }

    /**
     * @param replace For corrections to where the reader already is, so Back
     * takes one press per navigation.
     */
    navigateTo(
        pageName: string,
        search: Location["search"] = "",
        replace = false,
    ): void {
        if (this.#currentPage) this.#currentPage.clear();

        if (!this.#pages.has(pageName)) {
            const [firstPage] = this.#pages.keys();
            this.navigateTo(firstPage, search, true);
            return;
        }

        this.#currentPage = this.#pages.get(pageName)!;
        this.#workspace = workspaceOf(history.location.pathname);
        // Lets the page decide how much room the shared header may take.
        document.documentElement.dataset.page = pageName;

        const newSearch = new URLSearchParams(search);
        newSearch.set("page", pageName);

        const next = {
            search: newSearch.toString(),
            hash: history.location.hash,
        };

        // `toString()` has no leading "?": without stripping it, opening the
        // page already open pushed a duplicate entry.
        const currentSearch = history.location.search.replace(/^\?/, "");

        if (replace || newSearch.toString() === currentSearch) {
            history.replace(next);
        } else {
            history.push(next);
        }

        this.render();
    }

    render() {
        this.#currentPage!.render();
    }

    clear() {
        this.#currentPage!.clear();
    }
}
