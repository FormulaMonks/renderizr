/**
 * The Tabler outline icon an icon-only element with no icon draws by its
 * type (ADR 34), and the notice that names those elements.
 */
import type { ElementType } from "../../model/index";

/** An SVG as a data URI, percent-encoded like the build's. */
const uriOf = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

/** Tabler's `user`, as 3.59.0 ships it: for a person. */
const USER = uriOf(
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-tabler icons-tabler-outline icon-tabler-user"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0"/><path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/></svg>`,
);

/** Tabler's `box`, as 3.59.0 ships it: for a software system (instance). */
const BOX = uriOf(
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-tabler icons-tabler-outline icon-tabler-box"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M12 3l8 4.5l0 9l-8 4.5l-8 -4.5l0 -9l8 -4.5"/><path d="M12 12l8 -4.5"/><path d="M12 12l0 9"/><path d="M12 12l-8 -4.5"/></svg>`,
);

/** Tabler's `container`, as 3.59.0 ships it: for a container (instance). */
const CONTAINER = uriOf(
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-tabler icons-tabler-outline icon-tabler-container"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M20 4v.01"/><path d="M20 20v.01"/><path d="M20 16v.01"/><path d="M20 12v.01"/><path d="M20 8v.01"/><path d="M8 5a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-6a1 1 0 0 1 -1 -1l0 -14"/><path d="M4 4v.01"/><path d="M4 20v.01"/><path d="M4 16v.01"/><path d="M4 12v.01"/><path d="M4 8v.01"/></svg>`,
);

/** Tabler's `puzzle`, as 3.59.0 ships it: for a component. */
const PUZZLE = uriOf(
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-tabler icons-tabler-outline icon-tabler-puzzle"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M4 7h3a1 1 0 0 0 1 -1v-1a2 2 0 0 1 4 0v1a1 1 0 0 0 1 1h3a1 1 0 0 1 1 1v3a1 1 0 0 0 1 1h1a2 2 0 0 1 0 4h-1a1 1 0 0 0 -1 1v3a1 1 0 0 1 -1 1h-3a1 1 0 0 1 -1 -1v-1a2 2 0 0 0 -4 0v1a1 1 0 0 1 -1 1h-3a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1h1a2 2 0 0 0 0 -4h-1a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1"/></svg>`,
);

/** Tabler's `server`, as 3.59.0 ships it: for any kind of node. */
const SERVER = uriOf(
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-tabler icons-tabler-outline icon-tabler-server"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M3 7a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-2"/><path d="M3 15a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3l0 -2"/><path d="M7 8l0 .01"/><path d="M7 16l0 .01"/></svg>`,
);

/** The fallback icon of each element type that has one. */
const BY_TYPE: Partial<Record<ElementType, string>> = {
    Person: USER,
    SoftwareSystem: BOX,
    SoftwareSystemInstance: BOX,
    Container: CONTAINER,
    ContainerInstance: CONTAINER,
    Component: PUZZLE,
    InfrastructureNode: SERVER,
    DeploymentNode: SERVER,
};

/** The icon an element of `type` draws with no icon of its own, if any. */
export const fallbackIcon = (type: ElementType): string | undefined =>
    BY_TYPE[type];

/** `items` joined as prose: `A`, `A and B`, `A, B and C`. */
const prose = (items: string[]) =>
    items.length < 2
        ? items.join("")
        : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/**
 * The notice view `key` earns for the elements `names` that draw a fallback
 * icon, each named once; none when there are none. It never fails a build.
 */
export function fallbackIconNotice(
    key: string,
    names: string[],
): string | undefined {
    const unique = [...new Set(names)];
    if (!unique.length) return undefined;
    const quoted = prose(unique.map((name) => `"${name}"`));
    return unique.length > 1
        ? `View "${key}": ${quoted} have no icon, so they draw a fallback icon.`
        : `View "${key}": ${quoted} has no icon, so it draws a fallback icon.`;
}
