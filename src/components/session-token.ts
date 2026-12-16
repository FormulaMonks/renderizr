/**
 * The edit-mode session token (spec 4.5), moved from the URL to session
 * storage so it never lands in a bookmark or a screenshot.
 */

export const SESSION_TOKEN_KEY = "renderizr:session-token";

const TOKEN_PARAM = "token";

export type TokenWindow = {
    location: Pick<Location, "search" | "pathname" | "hash">;
    storage: Pick<Storage, "getItem" | "setItem">;
    replaceUrl(url: string): void;
};

const pageWindow = (): TokenWindow => ({
    location: window.location,
    storage: window.sessionStorage,
    replaceUrl: (url) =>
        window.history.replaceState(window.history.state, "", url),
});

/** Kept in memory, so a page without session storage still saves. */
let taken: string | null | undefined;

/** `null` without one; the author reopens the URL the terminal printed. */
export function takeSessionToken(
    page: TokenWindow = pageWindow(),
): string | null {
    const { location, storage } = page;
    const search = new URLSearchParams(location.search);
    const fromUrl = search.get(TOKEN_PARAM);

    if (fromUrl) {
        taken = fromUrl;
        try {
            storage.setItem(SESSION_TOKEN_KEY, fromUrl);
        } catch {
            // Without session storage the token lasts until a reload.
        }
        search.delete(TOKEN_PARAM);
        const rest = search.toString();
        page.replaceUrl(
            `${location.pathname}${rest ? `?${rest}` : ""}${location.hash}`,
        );
        return fromUrl;
    }

    try {
        taken = storage.getItem(SESSION_TOKEN_KEY);
    } catch {
        taken = null;
    }
    return taken;
}

export const sessionToken = () =>
    taken === undefined ? takeSessionToken() : taken;
