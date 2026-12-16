/**
 * Where activating an element or a relationship takes the reader, in the
 * spec's order (spec 6.1); in a set, into another workspace too (ADR 26).
 */

import {
    decisionOrder,
    EVERY_SCOPE,
    FILTER_PARAM,
    scopeFilterOf,
} from "./decisions";
import {
    type DocumentationScope,
    scopedId,
    scopeLabel,
    searchOf,
    sectionId,
    slugOf,
    WORKSPACE_SCOPE,
} from "./documentation";
import type { ModelElement, ModelRelationship } from "./types";
import type { WorkspaceModel } from "./workspace";

/**
 * Also the indicator drawn for it. A `link` is the element link or an
 * `http(s)` property.
 */
export type TargetKind =
    | "view"
    | "documentation"
    | "decisions"
    | "workspace"
    | "link";

export type PageKind = "documentation" | "decisions";

/**
 * `null` is the target's default view. A document `id` carries its scope's
 * slug path, which alone opens the scope's first section (ADR 30).
 */
export type Landing =
    | { view: string }
    | { page: PageKind; id: string; filter?: string }
    | null;

/**
 * A `trail` replaces the reader's. `shows` marks a crossing into the scoped
 * software system's documents, drawn as the element's own.
 */
export type WorkspaceTarget = {
    kind: "workspace";
    slug: string;
    label: string;
    landing: Landing;
    trail?: string[];
    shows?: PageKind;
};

export type Target =
    | { kind: "view"; key: string; label: string }
    | { kind: "documentation"; search: string; label: string }
    | { kind: "decisions"; search: string; label: string }
    | WorkspaceTarget
    | { kind: "link"; url: string; label: string };

/**
 * As the set loader records it (`scripts/workspace-set.js`); `element` is
 * the id of an element or relationship.
 */
export type Crossing = {
    element: string;
    slug: string;
    via: "workspace-link" | "followed-link" | "name";
    url?: string;
};

/**
 * What the software system a workspace is scoped to carries; `scope` is its
 * slug path in that workspace.
 */
export type SetDocuments = {
    scope: string;
    documentation: boolean;
    decisions: boolean;
};

/**
 * Another workspace of the set, named before it loads (`setMemberOf` in
 * `scripts/plugins.js`).
 */
export type SetMember = {
    slug: string;
    name: string;
    documents?: SetDocuments;
};

export type SetLinks = {
    workspaces: readonly SetMember[];
    crossings: readonly Crossing[];
};

export const NO_SET: SetLinks = { workspaces: [], crossings: [] };

/**
 * `page` is the router's name as `main.ts` registers it; each key is also
 * Structurizr's path segment for the same page.
 */
const PAGES: Record<
    PageKind,
    {
        page: string;
        param: string;
        ids: "sections" | "decisions";
        label: string;
    }
> = {
    documentation: {
        page: "docs",
        param: "section",
        ids: "sections",
        label: "Documentation",
    },
    decisions: {
        page: "adrs",
        param: "adr",
        ids: "decisions",
        label: "Decisions",
    },
};

const PAGE_KINDS = Object.keys(PAGES) as PageKind[];

/** Schemes that run code in the page that opens them. */
const UNSAFE_SCHEME = /^(javascript|data|vbscript):/i;

/** Structurizr's stand-in for the workspace's own address in a link. */
const WORKSPACE_TOKEN = "{workspace}";

/** Structurizr's link into the workspace with server id `N`. */
const WORKSPACE_LINK = /^\{workspace:\d+\}/;

/** An authored address that names a full workspace trail: `#/orders/…`. */
const TRAIL_ADDRESS = /^#(\/[^?#]*[^/?#][^?#]*)(?:\?(.*))?$/;

const HTTP = /^https?:\/\//i;

const STRUCTURIZR_HOST = /(^|\.)structurizr\.com$/i;

const decode = (value: string) => {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
};

function viewTarget(model: WorkspaceModel, key: string): Target | undefined {
    const view = model.getViews().find((v) => v.key === key);
    if (!view) return undefined;
    return { kind: "view", key, label: model.getTitleForView(view) };
}

const scopesWith = (model: WorkspaceModel, kind: PageKind) =>
    model.scopes.filter((scope) => scope[PAGES[kind].ids].length);

const idsOf = (scope: DocumentationScope, kind: PageKind): string[] =>
    kind === "documentation"
        ? scope.sections
              .toSorted((a, b) => (a.order < b.order ? -1 : 1))
              .map(sectionId)
        : decisionOrder(scope.decisions).map((decision) => decision.id);

type PageRoute = {
    scope?: DocumentationScope;
    id?: string;
    /** As `scopeFilterOf` names a scope. */
    filter?: string | null;
};

/**
 * An id `scope` lacks opens its first document, or the page's landing for
 * the workspace's own; `undefined` when no scope carries `kind`.
 */
function pageTarget(
    model: WorkspaceModel,
    kind: PageKind,
    { scope, id = "", filter = null }: PageRoute = {},
): Target | undefined {
    const { page, param, label } = PAGES[kind];
    const scopes = scopesWith(model, kind);
    if (scopes.length === 0) return undefined;
    const query: Record<string, string> = { page };
    if (scope && scopes.includes(scope)) {
        const ids = idsOf(scope, kind);
        const known = ids.includes(id) ? id : scope.path ? ids[0] : undefined;
        if (known !== undefined) query[param] = scopedId(scope.path, known);
    }
    if (filter && scopes.some((s) => scopeFilterOf(s) === filter)) {
        query[FILTER_PARAM] = filter;
    }
    return { kind, search: searchOf(query), label };
}

/**
 * `address` is a scope's slug path, then the document's own id (ADR 30); an
 * id of the workspace's own reads as written.
 */
function addressed(
    model: WorkspaceModel,
    kind: PageKind,
    address: string,
): [DocumentationScope | undefined, string] {
    const own = model.scopes.find((scope) => scope.path === "");
    const slash = address.lastIndexOf("/");
    if (slash < 0 || (own && idsOf(own, kind).includes(address))) {
        return [own, address];
    }
    const path = address.slice(0, slash);
    const scope = model.scopes.find((s) => s.path !== "" && s.path === path);
    return [scope, address.slice(slash + 1)];
}

function routeTarget(model: WorkspaceModel, query: string): Target | undefined {
    const params = new URLSearchParams(query);
    const kind = PAGE_KINDS.find((k) => PAGES[k].page === params.get("page"));
    if (kind) {
        const address = params.get(PAGES[kind].param) ?? "";
        const [scope, id] = addressed(model, kind, address);
        const filter = kind === "decisions" ? params.get(FILTER_PARAM) : null;
        return pageTarget(model, kind, { scope, id, filter });
    }
    const view = params.get("view");
    return view === null ? undefined : viewTarget(model, view);
}

function routeLanding(query: string): Landing {
    const params = new URLSearchParams(query);
    const page = PAGE_KINDS.find((k) => PAGES[k].page === params.get("page"));
    if (page) {
        const id = params.get(PAGES[page].param) ?? "";
        const filter = page === "decisions" && params.get(FILTER_PARAM);
        return filter ? { page, id, filter } : { page, id };
    }
    const view = params.get("view");
    return view ? { view } : null;
}

function pageSegments(
    segments: readonly string[],
): { kind: PageKind; names: string[] } | undefined {
    const at = segments.findIndex((segment) =>
        PAGE_KINDS.includes(segment as PageKind),
    );
    if (at < 0) return undefined;
    return { kind: segments[at] as PageKind, names: segments.slice(at + 1) };
}

/**
 * A scope's slug path in a workspace not loaded here. No name, or `*`, is
 * the workspace's own.
 */
const namedPath = (names: readonly string[]) =>
    names.length === 0 || (names.length === 1 && names[0] === WORKSPACE_SCOPE)
        ? ""
        : names.map((name) => slugOf(decode(name))).join("/");

/**
 * Reads the path after `{workspace:N}` the way `structurizrTarget` does;
 * anything else lands at the default view.
 */
function linkLanding(link: string): Landing {
    const rest = link.replace(WORKSPACE_LINK, "");
    const hashAt = rest.indexOf("#");
    const path = (hashAt >= 0 ? rest.slice(0, hashAt) : rest).split("?")[0];
    const fragment = hashAt >= 0 ? decode(rest.slice(hashAt + 1)) : "";
    const segments = path.split("/").filter(Boolean);
    if (segments[segments.length - 1] === "diagrams") {
        return fragment ? { view: fragment } : null;
    }
    const named = pageSegments(segments);
    if (!named) return null;
    const page = named.kind;
    const scope = namedPath(named.names);
    if (!scope || fragment) return { page, id: scopedId(scope, fragment) };
    return page === "documentation"
        ? { page, id: scope }
        : { page, id: "", filter: scope };
}

export function landingSearch(landing: Landing): string {
    if (landing && "page" in landing) {
        const { page, param } = PAGES[landing.page];
        const query = new URLSearchParams({ page });
        if (landing.id) query.set(param, landing.id);
        if (landing.filter) query.set(FILTER_PARAM, landing.filter);
        return searchOf(query);
    }
    const query = new URLSearchParams({ page: "diagrams" });
    if (landing) query.set("view", landing.view);
    return query.toString();
}

/**
 * As the reader is told it ("view Deployment"). A page that lacks only the
 * named document still opens at its first.
 */
export function missingLanding(
    model: WorkspaceModel,
    landing: Landing,
): string | null {
    if (!landing) return null;
    if ("view" in landing) {
        return model.findViewByKey(landing.view)
            ? null
            : `view ${landing.view}`;
    }
    return scopesWith(model, landing.page).length === 0 ? landing.page : null;
}

function workspaceTarget(
    model: WorkspaceModel,
    slug: string,
    landing: Landing,
): WorkspaceTarget | undefined {
    const member = model.set.workspaces.find((w) => w.slug === slug);
    if (!member) return undefined;
    return { kind: "workspace", slug, label: member.name, landing };
}

/** A followed raw-file link lands at the default view. */
function crossingTarget(
    model: WorkspaceModel,
    link: string,
    element: string | undefined,
): WorkspaceTarget | undefined {
    if (element === undefined) return undefined;
    const crossing = model.set.crossings.find(
        (c) => c.element === element && c.via !== "name" && c.url === link,
    );
    if (!crossing) return undefined;
    const landing =
        crossing.via === "workspace-link" ? linkLanding(link) : null;
    return workspaceTarget(model, crossing.slug, landing);
}

function trailTarget(
    model: WorkspaceModel,
    path: string,
    query: string,
): WorkspaceTarget | undefined {
    const trail = path.split("/").filter(Boolean).map(decode);
    const known = (slug: string) =>
        model.set.workspaces.some((w) => w.slug === slug);
    if (!trail.every(known)) return undefined;
    const target = workspaceTarget(
        model,
        trail[trail.length - 1],
        routeLanding(query),
    );
    return target && { ...target, trail };
}

/** Matches each name as written or percent-encoded, ignoring case. */
function scopeNamed(
    model: WorkspaceModel,
    names: readonly string[],
): DocumentationScope | undefined {
    const wanted = names.map((name) => decode(name).toLowerCase());
    if (wanted.length === 0 || wanted.join("/") === WORKSPACE_SCOPE) {
        return model.scopes.find((scope) => scope.path === "");
    }
    return model.scopes.find(
        (scope) =>
            scope.names.length === wanted.length &&
            scope.names.every((name, i) => name.toLowerCase() === wanted[i]),
    );
}

/**
 * Structurizr's own pages: `…/diagrams#key`, `…/documentation[/<name>…]#id`
 * and `…/decisions[/<name>…]#id`.
 */
function structurizrTarget(
    model: WorkspaceModel,
    path: string,
    fragment: string,
): Target | undefined {
    const segments = path.split("/").filter(Boolean);
    if (segments[segments.length - 1] === "diagrams") {
        return viewTarget(model, fragment);
    }
    const named = pageSegments(segments);
    if (!named) return undefined;
    return pageTarget(model, named.kind, {
        scope: scopeNamed(model, named.names),
        id: fragment,
    });
}

function structurizrPath(url: string): string | undefined {
    try {
        const { hostname, pathname } = new URL(url);
        return STRUCTURIZR_HOST.test(hostname) ? pathname : undefined;
    } catch {
        return undefined;
    }
}

function hostOf(url: string): string {
    try {
        return new URL(url).host || url;
    } catch {
        return url;
    }
}

/**
 * Only Renderizr's own routes, `{workspace}/…` and Structurizr's hosts lead
 * inside; a dead link or a script leads nowhere (spec 6.1, rule 1; ADR 26).
 */
export function classifyLink(
    model: WorkspaceModel,
    url: string | undefined,
    element?: string,
): Target | undefined {
    const link = url?.trim() ?? "";
    if (!link || UNSAFE_SCHEME.test(link)) return undefined;

    const crossing = crossingTarget(model, link, element);
    if (crossing) return crossing;
    if (WORKSPACE_LINK.test(link)) return undefined;

    const hashAt = link.indexOf("#");
    const before = hashAt >= 0 ? link.slice(0, hashAt) : link;
    const fragment = hashAt >= 0 ? decode(link.slice(hashAt + 1)) : "";

    // Renderizr's hash routes: `#/?page=…`, and `#/orders/?…` in a set.
    if (link.startsWith("#/?") || link.startsWith("#?")) {
        return routeTarget(model, link.slice(link.indexOf("?") + 1));
    }
    const trail = TRAIL_ADDRESS.exec(link);
    if (trail) return trailTarget(model, trail[1], trail[2] ?? "");
    if (link.startsWith("#")) return viewTarget(model, fragment);
    if (link.startsWith("?")) return routeTarget(model, before.slice(1));

    if (link.startsWith(WORKSPACE_TOKEN)) {
        const path = before.slice(WORKSPACE_TOKEN.length).split("?")[0];
        return structurizrTarget(model, path, fragment);
    }

    // A Structurizr page this workspace lacks opens there, like any link.
    const hosted = structurizrPath(link);
    const own = hosted && structurizrTarget(model, hosted, fragment);
    return own || { kind: "link", url: link, label: hostOf(link) };
}

/** Rule 5 (spec 6.1). */
function propertyTargets(properties: Record<string, string>): Target[] {
    return Object.entries(properties)
        .filter(([, value]) => HTTP.test(value.trim()))
        .map(([name, value]) => ({
            kind: "link",
            url: value.trim(),
            label: `${name} (${hostOf(value.trim())})`,
        }));
}

/**
 * Rule 2 (spec 6.1). Deployment nodes have none; an author who wants one
 * sets the node's `url`.
 */
function drillDownViews(model: WorkspaceModel, element: ModelElement) {
    switch (element.type) {
        case "SoftwareSystem":
        case "SoftwareSystemInstance": {
            const id =
                element.type === "SoftwareSystem"
                    ? element.id
                    : (element.softwareSystemId ?? "");
            return [
                ...model.findSystemContextViewsForSoftwareSystem(id),
                ...model.findContainerViewsForSoftwareSystem(id),
            ];
        }
        case "Container":
        case "ContainerInstance":
            return model.findComponentViewsForContainer(
                element.type === "Container"
                    ? element.id
                    : (element.containerId ?? ""),
            );
        default:
            return [];
    }
}

/** A crossing into another workspace's documents draws their glyph. */
export const indicatorOf = (target: Target): TargetKind =>
    target.kind === "workspace" && target.shows ? target.shows : target.kind;

const identity = (target: Target) => {
    switch (target.kind) {
        case "view":
            return `view:${target.key}`;
        case "documentation":
        case "decisions":
            return `${target.kind}:${target.search}`;
        case "workspace":
            return target.shows
                ? `workspace:${target.slug}:${target.shows}`
                : `workspace:${target.slug}`;
        case "link":
            return `link:${target.url}`;
    }
};

/** Leaves out the view on screen: following it would go nowhere. */
function distinct(targets: (Target | undefined)[], current: string) {
    const seen = new Set<string>();
    const kept: Target[] = [];
    for (const target of targets) {
        if (!target) continue;
        if (target.kind === "view" && target.key === current) continue;
        const id = identity(target);
        if (seen.has(id)) continue;
        seen.add(id);
        kept.push(target);
    }
    return kept;
}

/**
 * Never the workspace scoped to `element` itself: the set loader records no
 * such crossing.
 */
const nameMatches = (model: WorkspaceModel, element: ModelElement) =>
    model.set.crossings
        .filter((c) => c.element === element.id && c.via === "name")
        .map((c) => workspaceTarget(model, c.slug, null));

/** An instance offers its element's scope; none offers an ancestor's. */
function ownScope(
    model: WorkspaceModel,
    element: ModelElement,
): DocumentationScope | undefined {
    const id =
        element.type === "SoftwareSystemInstance"
            ? element.softwareSystemId
            : element.type === "ContainerInstance"
              ? element.containerId
              : element.id;
    if (!id) return undefined;
    return model.scopes.find((scope) => scope.elementId === id);
}

function scopeTargets(
    model: WorkspaceModel,
    scope: DocumentationScope,
): Target[] {
    const targets: (Target | undefined)[] = [
        scope.sections.length
            ? pageTarget(model, "documentation", { scope })
            : undefined,
        scope.decisions.length
            ? pageTarget(model, "decisions", { filter: scopeFilterOf(scope) })
            : undefined,
    ];
    return targets.filter((target) => target !== undefined);
}

function landingScope(
    model: WorkspaceModel,
    target: Target & { kind: PageKind },
): DocumentationScope | undefined {
    const params = new URLSearchParams(target.search);
    const address = params.get(PAGES[target.kind].param);
    if (address !== null) return addressed(model, target.kind, address)[0];
    if (target.kind === "documentation") {
        return scopesWith(model, "documentation")[0];
    }
    const filter = params.get(FILTER_PARAM);
    return model.scopes.find((scope) => scopeFilterOf(scope) === filter);
}

/**
 * A link to another scope's page names that scope after a middle dot; one
 * to `own`'s page of the same kind stands in for `own`'s target.
 */
function ownDocuments(
    model: WorkspaceModel,
    link: Target | undefined,
    own: DocumentationScope | undefined,
): [Target | undefined, Target[]] {
    if (!own) return [link, []];
    const targets = scopeTargets(model, own);
    if (link?.kind !== "documentation" && link?.kind !== "decisions") {
        return [link, targets];
    }
    const scope = landingScope(model, link);
    if (scope === own) {
        return [link, targets.filter((target) => target.kind !== link.kind)];
    }
    const named = scope ? scopeLabel(scope) : EVERY_SCOPE;
    return [{ ...link, label: `${link.label} · ${named}` }, targets];
}

/**
 * By the slug on the crossing, not the slug of `element`'s name: a
 * `{workspace:N}` link matches by id too.
 */
function scopedWorkspace(model: WorkspaceModel, element: ModelElement) {
    if (element.type !== "SoftwareSystem") return undefined;
    for (const crossing of model.set.crossings) {
        if (crossing.element !== element.id) continue;
        const { slug } = crossing;
        const member = model.set.workspaces.find((w) => w.slug === slug);
        if (member?.documents) return { slug, documents: member.documents };
    }
    return undefined;
}

function landingPath(landing: Landing): string | undefined {
    if (!landing || !("page" in landing)) return undefined;
    if (landing.filter) return landing.filter;
    const slash = landing.id.lastIndexOf("/");
    if (slash >= 0) return landing.id.slice(0, slash);
    // A slug path alone names the scope whose first section opens.
    return landing.page === "documentation" ? landing.id : undefined;
}

/**
 * Crossings into the documents of the workspace scoped to `element` (spec:
 * _Across a set_); a link that lands on one stands in for it.
 */
function crossingDocuments(
    model: WorkspaceModel,
    link: Target | undefined,
    element: ModelElement,
): [Target | undefined, Target[]] {
    const scoped = scopedWorkspace(model, element);
    if (!scoped) return [link, []];
    const { slug, documents } = scoped;
    const landings: Record<PageKind, Landing> = {
        documentation: { page: "documentation", id: documents.scope },
        decisions: { page: "decisions", id: "", filter: documents.scope },
    };
    const targets = PAGE_KINDS.filter((kind) => documents[kind]).map(
        (kind): WorkspaceTarget => ({
            kind: "workspace",
            slug,
            label: PAGES[kind].label,
            landing: landings[kind],
            shows: kind,
        }),
    );
    if (link?.kind !== "workspace" || link.slug !== slug) {
        return [link, targets];
    }
    const landing = link.landing;
    const merged = targets.find(
        (target) =>
            landing !== null &&
            "page" in landing &&
            target.shows === landing.page &&
            landingPath(landing) === documents.scope,
    );
    if (!merged) return [link, targets];
    return [
        { ...link, label: merged.label, shows: merged.shows },
        targets.filter((target) => target !== merged),
    ];
}

export function elementTargets(
    model: WorkspaceModel,
    element: ModelElement,
    current: string,
): Target[] {
    const link = classifyLink(model, element.url, element.id);
    const own = ownScope(model, element);
    const [first, documents] = own
        ? ownDocuments(model, link, own)
        : crossingDocuments(model, link, element);
    return distinct(
        [
            first,
            ...nameMatches(model, element),
            ...drillDownViews(model, element).map((view) =>
                viewTarget(model, view.key),
            ),
            ...model
                .findImageViewsForElement(element.id)
                .map((view) => viewTarget(model, view.key)),
            ...documents,
            ...propertyTargets(element.properties ?? {}),
        ],
        current,
    );
}

/** Relationships have no drill-down (spec 10.9). */
export function relationshipTargets(
    model: WorkspaceModel,
    relationship: ModelRelationship,
    current: string,
): Target[] {
    return distinct(
        [
            classifyLink(model, relationship.url, relationship.id),
            ...propertyTargets(relationship.properties ?? {}),
        ],
        current,
    );
}

/**
 * Classified as an element link (spec: Activation targets); the graph and
 * the page both ask here, since `findElementById` doesn't know the node.
 */
export function mermaidNodeTargets(
    model: WorkspaceModel,
    link: string | undefined,
    current: string,
): Target[] {
    return distinct([classifyLink(model, link)], current);
}
