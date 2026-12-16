/**
 * The editing route (spec 4.6): `mode=edit` beside the view key, so a reload
 * stays in editing.
 */

const MODE_PARAM = "mode";
const EDITING = "edit";

export const isEditingRoute = (search: string) =>
    new URLSearchParams(search).get(MODE_PARAM) === EDITING;

export function editingSearch(search: string, key: string): string {
    const params = new URLSearchParams(search);
    params.set("view", key);
    params.set(MODE_PARAM, EDITING);
    return params.toString();
}

/** The notice a view shows before its first edit (spec 8). */
export function layoutNotice(
    layout: "automatic" | "stored" | "unplaced",
    unplaced: number,
): string | null {
    if (layout === "automatic")
        return "This view has no stored layout yet; your first edit saves the positions shown";
    if (layout === "unplaced")
        return `${unplaced} unplaced ${unplaced === 1 ? "element" : "elements"}; your first edit saves where they appear`;
    return null;
}

export function readingSearch(search: string): string {
    const params = new URLSearchParams(search);
    params.delete(MODE_PARAM);
    return params.toString();
}
