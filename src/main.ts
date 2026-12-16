/** The page's entry: draws the header and routes between its pages. */
import history from "history/hash";
import { disclaimerHtml } from "./components/disclaimer.ts";
import { initTheme } from "./components/theme.ts";
import { applyBranding } from "./components/branding";
import "./main.css";
import Router from "./components/router.ts";
import Navigation, { type WorkspaceSummary } from "./components/navigation.ts";
import { takeSessionToken } from "./components/session-token.ts";
import { createSlugCollisionWarner } from "./components/slug-collisions.ts";
import {
    currentWorkspace,
    followWorkspaceTrail,
    onWorkspaceEntered,
    parentWorkspace,
} from "./current-workspace";
import { followDevSet } from "./dev-set";
import type { SetWorkspace } from "./workspace-set";
import { inOtherWorkspace } from "./workspace-trail";
import { summarizeWorkspace } from "./engine/workspace-summary";
import {
    type DocumentedWorkspace,
    documentationScopes,
} from "./model/documentation";
import type Page from "./pages/_page.ts";
import DiagramsPage from "./pages/diagrams";
import { startLiveReload } from "./pages/diagrams-edit";

/**
 * Scrolling into view must clear the sticky header, whose height varies; a
 * fixed offset in CSS left heading anchors underneath it.
 */
function trackHeaderHeight() {
    const header = document.querySelector(".workspace-header");
    if (!header) return;

    const publish = () =>
        document.documentElement.style.setProperty(
            "--header-height",
            `${Math.round(header.getBoundingClientRect().height)}px`,
        );

    publish();
    new ResizeObserver(publish).observe(header);
}

async function pagesOf(
    workspace: WorkspaceSummary,
    nav: Navigation,
    diagrams: Page,
): Promise<Page[]> {
    const routes: Page[] = [diagrams];

    // Links and images resolve in their own documentation scope (ADR 31).
    const scopes = documentationScopes(workspace as DocumentedWorkspace);

    if (nav.hasDocs) {
        const { DocsPage } = await import("./pages/documentation.ts");
        routes.push(new DocsPage(null, "docs", scopes));
    }

    if (nav.hasDecisions) {
        const { DecisionsPage } = await import("./pages/documentation.ts");
        routes.push(new DecisionsPage(null, "adrs", scopes));
    }

    return routes;
}

async function init() {
    // Edit mode's token leaves the address bar before the router writes its
    // first route there (spec 4.5). Builds compile this out (ADR 15).
    if (__RENDERIZR_EDIT_MODE__) {
        takeSessionToken();
        // Changes to workspace.json reach the page from here on (spec 6.1).
        startLiveReload();
    }
    // `pnpm dev`'s set errors (spec 264); builds compile this out.
    followDevSet();

    // The inline script in index.html stamps `data-theme` for the first paint.
    initTheme();

    document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
        <main>
            <section class="workspace-header">
                <nav id="workspace-navigation"></nav>
                <hr />
            </section>
            <section id="page-content"></section>
            <footer id="disclaimer">${disclaimerHtml("c4", __RENDERIZR_VERSION__)}</footer>
        </main>
    `;

    const header = document.getElementById("workspace-navigation")!;
    const content = document.getElementById("page-content")!;
    const diagrams = new DiagramsPage(null, "diagrams");
    let nav: Navigation | null = null;
    let router: Router | null = null;
    /** So a slow workspace never overrides a later one. */
    let shown = 0;
    let headerPath: string | null = null;
    const warnOfSlugCollisions = createSlugCollisionWarner();

    const headerOf = (entered: SetWorkspace) => {
        headerPath = history.location.pathname;
        return new Navigation(
            header,
            summarizeWorkspace(entered.workspace),
            entered.branding.logo,
            parentWorkspace(headerPath),
        );
    };

    const show = async (entered: SetWorkspace) => {
        shown += 1;
        const showing = shown;
        const next = headerOf(entered);
        const routes = await pagesOf(
            summarizeWorkspace(entered.workspace),
            next,
            diagrams,
        );
        if (showing !== shown) return;

        nav?.clear();
        nav = next;
        nav.render();
        if (router) router.replacePages(routes);
        else router = new Router(content, routes);
        // Authors only (ADR 30).
        if (import.meta.hot || __RENDERIZR_EDIT_MODE__)
            warnOfSlugCollisions(entered.workspace);
    };

    // Under `--artifact` the branding arrives with `workspace.json`, and
    // Mermaid's fill reads it from here (ADR 26).
    applyBranding(currentWorkspace().branding);
    onWorkspaceEntered((entered) => {
        applyBranding(entered.branding);
        document.title = `${entered.name} | Structurizr`;
        if (router) void show(entered);
    });

    // A trail that ends at the workspace on screen changes only the header.
    history.listen(({ location }) => {
        const entered = currentWorkspace();
        if (!router || location.pathname === headerPath) return;
        if (inOtherWorkspace(location.pathname, entered.slug)) return;
        nav?.clear();
        nav = headerOf(entered);
        nav.render();
    });

    await followWorkspaceTrail();
    await show(currentWorkspace());
    trackHeaderHeight();
}

init();
