import { openAround } from "../components/collapsed-sections";
import MarkdownRenderer from "../components/markdown-renderer";
import PageFootnotes, { isFootnotes } from "../components/page-footnotes";
import Menu from "../components/menu";
import ScrollSpy from "../components/scroll-spy";
import {
    type DocumentationScope,
    scopedId,
    scopeLabel,
    searchOf,
    sectionId,
} from "../model/documentation";
import Page from "./_page";
import history from "history/hash";
import { inOtherWorkspace, workspaceOf } from "../workspace-trail";
import styles from "./docs.module.css";
import { showDisclaimer } from "../components/disclaimer";

/** The documentation page: each section split into pages, with menu and pager. */

const HEADING_TAG = /^H[1-6]$/;
const SECTION_PARAM = "section";
const SUBSECTION_PARAM = "subsection";

type DocSection = {
    id: string;
    scope: DocumentationScope;
    title: string;
    /** Rendered by the build (ADR 31). */
    html: string;
};

/** One page of a rendered section. */
type PageGroup = {
    id: string;
    title: string;
    /** Content before the first page boundary. */
    isIntro: boolean;
    heading: HTMLElement | null;
    nodes: HTMLElement[];
};

type FlatPage = {
    id: string;
    title: string;
    isIntro: boolean;
    sectionId: string;
    sectionTitle: string;
    scope: DocumentationScope;
    groupIndex: number;
};

type DocsMenuItem = {
    id: string;
    title: string;
    items?: DocsMenuItem[];
    selectable?: boolean;
    kind: "scope" | "section" | "page" | "heading";
    /** `-1` for "on this page" anchors. */
    pageIndex: number;
    headingId: string | null;
};

const scopeTitle = (scope: DocumentationScope) =>
    scope.name || scopeLabel(scope);

/** The slug paths of the scopes above `path`, nearest first. */
const ancestorPaths = (path: string) => {
    const segments = path.split("/");
    return segments
        .slice(1)
        .map((_, index) => segments.slice(0, -(index + 1)).join("/"));
};

const isHeading = (element: Element) => HEADING_TAG.test(element.tagName);

const headingLevel = (element: Element) => Number(element.tagName.slice(1));

/**
 * Includes the headings in collapsed sections: links reach them, but only the
 * block itself opens a page or joins the menu.
 */
const headingsIn = (block: HTMLElement): HTMLElement[] => [
    ...(isHeading(block) ? [block] : []),
    ...Array.from(
        block.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6"),
    ).filter((heading) => heading.closest("details")),
];

const textOf = (element: Element | null) => (element?.textContent ?? "").trim();

const escapeHtml = (value: string) =>
    value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

/**
 * The section title never opens a page. Each heading at the shallowest
 * remaining level does, and what comes before the first is the intro.
 */
function splitIntoPages(root: HTMLElement | null): PageGroup[] {
    // The footnotes list belongs to whichever page is on screen.
    const blocks = (Array.from(root?.children ?? []) as HTMLElement[]).filter(
        (block) => !isFootnotes(block),
    );
    if (!blocks.length) return [];

    const headings = blocks.filter(isHeading);
    // A document that opens straight into `## Something` has no title, and
    // that heading opens a page like any other.
    const [first, ...rest] = headings;
    const titleHeading =
        first &&
        rest.every((other) => headingLevel(other) > headingLevel(first))
            ? first
            : null;

    const bodyHeadings = titleHeading ? rest : headings;
    const shallowest = bodyHeadings.length
        ? Math.min(...bodyHeadings.map(headingLevel))
        : 0;
    const boundaries = new Set(
        bodyHeadings.filter((heading) => headingLevel(heading) === shallowest),
    );

    const pages: PageGroup[] = [];
    let current: PageGroup | null = null;

    for (const block of blocks) {
        if (boundaries.has(block)) {
            current = {
                id: block.id,
                title: textOf(block),
                isIntro: false,
                heading: block,
                nodes: [],
            };
            pages.push(current);
        } else if (!current) {
            current = {
                id: titleHeading?.id || "overview",
                title: textOf(titleHeading),
                isIntro: true,
                heading: titleHeading,
                nodes: [],
            };
            pages.push(current);
        }

        current.nodes.push(block);
    }

    // An intro holding only the section title gets no page of its own.
    const [intro] = pages;
    if (
        pages.length > 1 &&
        intro.isIntro &&
        intro.nodes.every((node) => node === intro.heading)
    ) {
        intro.heading?.remove();
        pages.shift();
    }

    return pages;
}

function retag(element: HTMLElement, level: number): HTMLElement {
    const tag = `h${level}`;
    if (element.tagName.toLowerCase() === tag) return element;

    const next = document.createElement(tag);
    for (const attribute of Array.from(element.attributes)) {
        next.setAttribute(attribute.name, attribute.value);
    }
    next.innerHTML = element.innerHTML;
    element.replaceWith(next);

    return next;
}

/**
 * A page titled by an `h4` under no `h1` broke the screen reader outline. The
 * map keeps the order of levels, so the menu's nesting stays the same.
 */
function normalizeHeadingLevels(groups: PageGroup[]): void {
    for (const group of groups) {
        const headings = group.nodes.flatMap(headingsIn);
        if (!headings.length) continue;

        const levels = [...new Set(headings.map(headingLevel))].sort(
            (a, b) => a - b,
        );
        const depth = new Map(
            levels.map((level, index) => [level, Math.min(index + 1, 6)]),
        );

        const replaced = new Map<HTMLElement, HTMLElement>();
        for (const heading of headings) {
            const next = retag(heading, depth.get(headingLevel(heading)) ?? 1);
            if (next !== heading) replaced.set(heading, next);
        }

        if (!replaced.size) continue;

        group.nodes = group.nodes.map((node) => replaced.get(node) ?? node);
        if (group.heading) {
            group.heading = replaced.get(group.heading) ?? group.heading;
        }
    }
}

function buildHeadingTree(headings: HTMLElement[]): DocsMenuItem[] {
    const roots: DocsMenuItem[] = [];
    const stack: { level: number; item: DocsMenuItem }[] = [];

    for (const heading of headings) {
        if (!heading.id) continue;

        const level = headingLevel(heading);
        const item: DocsMenuItem = {
            id: `heading:${heading.id}`,
            title: textOf(heading),
            kind: "heading",
            // Scrolling the page being read is not a navigation.
            selectable: false,
            pageIndex: -1,
            headingId: heading.id,
            items: [],
        };

        while (stack.length && stack[stack.length - 1].level >= level) {
            stack.pop();
        }

        if (stack.length) stack[stack.length - 1].item.items?.push(item);
        else roots.push(item);

        stack.push({ level, item });
    }

    return roots;
}

export default class Docs extends Page {
    #sections: DocSection[] = [];

    // Built once, from the rendered HTML, and reused for the life of the page.
    #menuItems: DocsMenuItem[] = [];
    #sectionPages = new Map<string, DocsMenuItem[]>();
    #flatPages: FlatPage[] = [];
    #pageOwners = new Map<number, DocsMenuItem>();
    /** `section:heading` -> the page that holds it, across every section. */
    #headingIndex = new Map<string, number>();
    #modelBuilt = false;
    #scopes: DocumentationScope[] = [];
    #scopeItems = new Map<string, DocsMenuItem>();
    #scopeSections = new Map<string, DocsMenuItem[]>();
    /** False keeps the flat list when no element carries sections. */
    #scoped = false;

    #groups: PageGroup[] = [];
    #renderedSectionId: string | null = null;
    #headingPages = new Map<string, number>();
    #footnotes: PageFootnotes | null = null;
    #currentIndex = -1;
    #pendingHeadingId: string | null = null;

    #menu: Menu<DocsMenuItem> | null = null;
    #viewer: MarkdownRenderer | null = null;
    #spy: ScrollSpy | null = null;
    #unlisten: (() => void) | null = null;

    constructor(
        container: HTMLElement | null = null,
        name = "Docs",
        scopes: DocumentationScope[] = [],
    ) {
        super(container, name);

        this.#scopes = scopes.filter((scope) => scope.sections.length);
        this.#scoped = this.#scopes.some((scope) => scope.type !== "Workspace");
        this.#sections = this.#scopes.flatMap((scope) =>
            this.#sectionsOf(scope),
        );
    }

    #sectionsOf(scope: DocumentationScope): DocSection[] {
        return scope.sections
            .toSorted((a, b) => (a.order < b.order ? -1 : 1))
            .map((section) => ({
                id: scopedId(scope.path, sectionId(section)),
                scope,
                title: section.title,
                html: section.content,
            }));
    }

    /** Parses each section once, off screen, for the build's heading ids. */
    #buildModel() {
        if (this.#modelBuilt) return;
        this.#modelBuilt = true;

        const host = document.createElement("div");
        const parser = new MarkdownRenderer(host);

        for (const section of this.#sections) {
            if (section.html?.trim()) parser.setContent(section.html);
            else host.innerHTML = "";

            const groups = splitIntoPages(
                host.querySelector<HTMLElement>(".markdown-renderer") ?? host,
            );

            const sectionItem: DocsMenuItem = {
                id: `section:${section.id}`,
                title: section.title,
                kind: "section",
                pageIndex: groups.length ? this.#flatPages.length : -1,
                headingId: null,
                items: [],
            };
            const pageItems: DocsMenuItem[] = [];

            groups.forEach((group, groupIndex) => {
                const index = this.#flatPages.length;

                for (const node of group.nodes.flatMap(headingsIn)) {
                    if (node.id) {
                        this.#headingIndex.set(
                            `${section.id}:${node.id}`,
                            index,
                        );
                    }
                }

                this.#flatPages.push({
                    id: group.id,
                    title: group.title || section.title,
                    isIntro: group.isIntro,
                    sectionId: section.id,
                    sectionTitle: section.title,
                    scope: section.scope,
                    groupIndex,
                });

                if (group.isIntro) {
                    this.#pageOwners.set(index, sectionItem);
                    return;
                }

                const pageItem: DocsMenuItem = {
                    id: `page:${section.id}:${group.id}`,
                    title: group.title,
                    kind: "page",
                    pageIndex: index,
                    headingId: null,
                    items: [],
                };

                pageItems.push(pageItem);
                this.#pageOwners.set(index, pageItem);
            });

            sectionItem.items = pageItems;
            this.#sectionPages.set(sectionItem.id, pageItems);
            this.#menuItems.push(sectionItem);

            const { path } = section.scope;
            const scopeItem = this.#scopeItems.get(path) ?? {
                id: `scope:${path}`,
                title: scopeTitle(section.scope),
                kind: "scope",
                pageIndex: -1,
                headingId: null,
                items: [],
            };
            if (scopeItem.pageIndex < 0)
                scopeItem.pageIndex = sectionItem.pageIndex;
            this.#scopeItems.set(path, scopeItem);
            this.#scopeSections.set(path, [
                ...(this.#scopeSections.get(path) ?? []),
                sectionItem,
            ]);
        }

        parser.clear();
    }

    #indexFromUrl(search: string): number {
        if (!this.#flatPages.length) return -1;

        const params = new URLSearchParams(search);
        const sectionId = params.get(SECTION_PARAM);
        const pageId = params.get(SUBSECTION_PARAM);

        if (!sectionId) return 0;

        if (pageId) {
            const exact = this.#flatPages.findIndex(
                (page) => page.sectionId === sectionId && page.id === pageId,
            );
            if (exact >= 0) return exact;

            // A heading inside a page, as a link from another section has.
            const holder = this.#headingIndex.get(`${sectionId}:${pageId}`);
            if (holder !== undefined) {
                this.#pendingHeadingId = pageId;
                return holder;
            }
        }

        const first = this.#flatPages.findIndex(
            (page) => page.sectionId === sectionId,
        );
        if (first >= 0) return first;

        const scope = [sectionId, ...ancestorPaths(sectionId)].find((path) =>
            this.#scopeItems.has(path),
        );
        const scopeFirst = scope
            ? (this.#scopeItems.get(scope)?.pageIndex ?? -1)
            : -1;

        return Math.max(scopeFirst, 0);
    }

    #setUrl(page: FlatPage, push: boolean) {
        const search = new URLSearchParams(history.location.search);

        search.set(SECTION_PARAM, page.sectionId);
        if (page.isIntro) search.delete(SUBSECTION_PARAM);
        else search.set(SUBSECTION_PARAM, page.id);

        const next = searchOf(search);
        if (next === history.location.search.replace(/^\?/, "")) return;

        // The page the reader arrives on is where they already are.
        if (push) history.push({ search: next });
        else history.replace({ search: next });
    }

    #renderSection(sectionId: string) {
        const content = document.getElementById("docs-content");
        const section = this.#sections.find((item) => item.id === sectionId);

        if (!(content && section && this.#viewer)) return;

        // `MarkdownRenderer.render()` bails on empty content, which would
        // leave the previous section on screen.
        if (section.html?.trim()) this.#viewer.setContent(section.html);
        else content.innerHTML = "";

        const root =
            content.querySelector<HTMLElement>(".markdown-renderer") ?? content;
        this.#groups = splitIntoPages(root);
        this.#footnotes = new PageFootnotes(root);
        // After the split, so the boundaries are still decided by the levels
        // the author wrote.
        normalizeHeadingLevels(this.#groups);
        this.#renderedSectionId = sectionId;

        const base = this.#flatPages.findIndex(
            (page) => page.sectionId === sectionId,
        );

        this.#headingPages.clear();
        this.#groups.forEach((group, groupIndex) => {
            for (const node of group.nodes.flatMap(headingsIn)) {
                if (node.id) this.#headingPages.set(node.id, base + groupIndex);
            }
        });
    }

    #paintGroup(current: PageGroup | undefined) {
        for (const group of this.#groups) {
            const hidden = group !== current;

            for (const node of group.nodes) {
                node.classList.toggle(styles.pageHidden, hidden);
                node.classList.remove(styles.pageHeading);
            }
        }

        current?.heading?.classList.add(styles.pageHeading);
    }

    /** Only the page on screen carries heading anchors, to keep the menu short. */
    #syncMenu(index: number, headings: HTMLElement[]) {
        for (const sectionItem of this.#menuItems) {
            const pages = this.#sectionPages.get(sectionItem.id) ?? [];

            for (const pageItem of pages) pageItem.items = [];
            sectionItem.items = [...pages];
        }

        const owner = this.#pageOwners.get(index);

        if (owner) {
            const tree = buildHeadingTree(headings);
            owner.items =
                owner.kind === "section"
                    ? [...tree, ...(owner.items ?? [])]
                    : tree;
        }

        this.#menu?.setItems(
            this.#scoped
                ? this.#scopeTree(this.#flatPages[index].scope)
                : this.#menuItems,
        );
        // Re-entrant: `setActive` emits, and the callback lands back in
        // `#goToPage`, which bails on the page it is already showing.
        if (owner) this.#menu?.setActive(owner);
    }

    /** Only `current` holds its sections; other scopes hold only their children. */
    #scopeTree(current: DocumentationScope): DocsMenuItem[] {
        const roots: DocsMenuItem[] = [];

        for (const scope of this.#scopes) {
            const item = this.#scopeItems.get(scope.path);
            if (!item) continue;
            item.items =
                scope.path === current.path
                    ? [...(this.#scopeSections.get(scope.path) ?? [])]
                    : [];

            const parent = scope.path
                ? ancestorPaths(scope.path)
                      .map((path) => this.#scopeItems.get(path))
                      .find(Boolean)
                : undefined;
            if (parent) parent.items?.push(item);
            else roots.push(item);
        }

        return roots;
    }

    #pagerButton(
        direction: "previous" | "next",
        targetIndex: number,
        target: FlatPage,
        current: FlatPage,
    ): string {
        const crossesSection = target.sectionId !== current.sectionId;
        const crossesScope = target.scope !== current.scope;
        const next = direction === "next";
        const section = crossesScope
            ? `${scopeTitle(target.scope)} › ${target.sectionTitle}`
            : target.sectionTitle;

        return `
            <button
                type="button"
                class="${styles.pagerButton} ${next ? styles.pagerNext : ""}"
                data-page-index="${targetIndex}"
            >
                <span class="${styles.pagerLabel}">${next ? "Next" : "Previous"}</span>
                ${crossesSection ? `<span class="${styles.pagerSection}">${escapeHtml(section)}</span>` : ""}
                <span class="${styles.pagerTitle}">${escapeHtml(target.title)}</span>
            </button>
        `;
    }

    #renderPager(index: number) {
        const pager = document.getElementById("docs-pager");
        if (!pager) return;

        const current = this.#flatPages[index];
        const previous = this.#flatPages[index - 1];
        const next = this.#flatPages[index + 1];

        pager.innerHTML = [
            previous
                ? this.#pagerButton("previous", index - 1, previous, current)
                : "",
            next ? this.#pagerButton("next", index + 1, next, current) : "",
        ].join("");
    }

    #startSpy(headings: HTMLElement[]) {
        this.#spy?.clear();
        this.#spy = new ScrollSpy({
            targets: headings,
            onChange: (id) =>
                this.#menu?.setHighlighted(id ? `heading:${id}` : null),
        });
        this.#spy.render();
    }

    /** Upstream's `scroll-margin-top` already clears the sticky header. */
    #scrollToHeading(id: string | null) {
        if (!id) return;

        const heading = document.getElementById(id);
        openAround(heading);
        heading?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    #goToPage(index: number, push = true) {
        if (index < 0 || index >= this.#flatPages.length) return;
        if (index === this.#currentIndex) {
            // Already on the page; a link to a heading further down it only
            // has to scroll there.
            const heading = this.#pendingHeadingId;
            this.#pendingHeadingId = null;
            this.#scrollToHeading(heading);
            if (heading) this.#setUrl(this.#flatPages[index], false);
            return;
        }

        const target = this.#flatPages[index];
        this.#currentIndex = index;

        // Taken now: the menu and URL updates below re-enter this method, and
        // that path consumes a pending heading of its own.
        const heading = this.#pendingHeadingId;
        this.#pendingHeadingId = null;

        if (this.#renderedSectionId !== target.sectionId) {
            this.#renderSection(target.sectionId);
        }

        const group = this.#groups[target.groupIndex];
        const headings = (group?.nodes ?? []).filter(
            (node) => isHeading(node) && node !== group?.heading,
        );

        this.#paintGroup(group);
        this.#footnotes?.show(group?.nodes ?? []);

        const breadcrumb = document.getElementById("docs-breadcrumb");
        if (breadcrumb) {
            breadcrumb.textContent = [
                target.scope.type === "Workspace"
                    ? ""
                    : `${target.scope.type}: ${target.scope.name}`,
                target.isIntro ? "" : target.sectionTitle,
            ]
                .filter(Boolean)
                .join(" › ");
        }

        this.#renderPager(index);
        this.#syncMenu(index, headings);
        this.#setUrl(target, push);

        if (heading) this.#scrollToHeading(heading);
        else window.scrollTo({ top: 0 });

        this.#startSpy(headings);
    }

    #onMenuSelection = (item: DocsMenuItem) => {
        if (item.kind === "heading") {
            this.#scrollToHeading(item.headingId);
            return;
        }

        this.#goToPage(item.pageIndex);
    };

    /** `MarkdownRenderer` cannot scroll to a heading on a hidden page. */
    #onContentClick = (event: Event) => {
        // The icon inside an alert box is an SVGElement, not an HTMLElement.
        const target = event.target;
        if (!(target instanceof Element)) return;

        const link = target.closest("a");
        const href = link?.getAttribute("href");
        if (!href?.startsWith("#") || href.length < 2) return;

        const id = decodeURIComponent(href.slice(1));
        const index = this.#headingPages.get(id);
        if (index === undefined || index === this.#currentIndex) return;

        event.preventDefault();
        this.#pendingHeadingId = id;
        this.#goToPage(index);
    };

    #onPagerClick = (event: Event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;

        const button = target.closest<HTMLElement>("[data-page-index]");

        if (button) this.#goToPage(Number(button.dataset.pageIndex));
    };

    render() {
        if (!this.container) return;
        showDisclaimer("docs");

        this.container.innerHTML = `
            <div class="${styles.docs}">
                <nav id="docs-menu" class="${styles.menu}" aria-label="Documentation"></nav>
                <article class="${styles.section}">
                    <p id="docs-breadcrumb" class="${styles.breadcrumb}"></p>
                    <div id="docs-content" class="${styles.docBody}"></div>
                    <nav id="docs-pager" class="${styles.pager}" aria-label="Documentation pages"></nav>
                </article>
            </div>
        `;

        this.#groups = [];
        this.#footnotes = null;
        this.#headingPages.clear();
        this.#renderedSectionId = null;
        this.#currentIndex = -1;
        this.#pendingHeadingId = null;

        this.#viewer = this.addComponent(
            new MarkdownRenderer(document.getElementById("docs-content")!),
        );

        this.#buildModel();

        this.#menu = this.addComponent(
            new Menu<DocsMenuItem>(
                document.getElementById("docs-menu")!,
                this.#menuItems,
            ),
        );

        this.#menu.onSelectionChange(this.#onMenuSelection);

        // `Menu.render()` builds synchronously, so the first `setActive` in
        // `#goToPage` below has a menu to paint.
        this.renderAllComponents();

        document
            .getElementById("docs-pager")
            ?.addEventListener("click", this.#onPagerClick);
        this.container.addEventListener("click", this.#onContentClick);

        this.#goToPage(this.#indexFromUrl(history.location.search), false);

        const shown = workspaceOf(history.location.pathname);
        this.#unlisten = history.listen((update) => {
            // An address in another workspace waits for that one's pages.
            if (inOtherWorkspace(update.location.pathname, shown)) return;
            const params = new URLSearchParams(update.location.search);
            if (params.get("page") !== "docs") return;

            this.#goToPage(this.#indexFromUrl(update.location.search), false);
        });
    }

    clear(): void {
        this.#unlisten?.();
        this.#unlisten = null;

        this.#spy?.clear();
        this.#spy = null;

        document
            .getElementById("docs-pager")
            ?.removeEventListener("click", this.#onPagerClick);
        this.container?.removeEventListener("click", this.#onContentClick);

        this.removeAllComponents();
        this.#menu = null;
        this.#viewer = null;
        this.#groups = [];
        this.#footnotes = null;
        this.#headingPages.clear();
        this.#renderedSectionId = null;
        this.#currentIndex = -1;
        this.#pendingHeadingId = null;

        this.container!.innerHTML = "";
    }
}
