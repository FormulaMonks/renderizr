/**
 * The page's side of an export (ADR 21): it names and saves the file the
 * engine builds, through the browser or the Claude artifact viewer.
 */

export { type ExportedView, exportFileName } from "./export-name.js";

/** Settles when the save starts or the reader declines it, ending busy. */
export type SaveExport = (blob: Blob, name: string) => void | Promise<void>;

const REVOKE_DELAY = 1000;

/** Rejects with a `code` such as `declined` or `rate_limited`. */
type Downloads = {
    save(file: { filename: string; data: Blob }): Promise<unknown>;
};

type ArtifactViewer = {
    use(capability: "downloads"): Promise<Downloads | null>;
};

const DECLINED = "declined";

/**
 * Null inside an artifact published without `downloads`, where the toolbar
 * hides its export group.
 */
export async function exportSaver(): Promise<SaveExport | null> {
    // Only the artifact viewer defines `window.claude`.
    const viewer = (window as Window & { claude?: ArtifactViewer }).claude;
    if (!viewer) return saveWithLink;
    // A viewer that fails to answer grants nothing, and the page still loads.
    const downloads = await viewer.use("downloads").catch(() => null);
    if (!downloads) return null;
    return (blob, name) => saveWithDownloads(downloads, blob, name);
}

async function saveWithDownloads(
    downloads: Downloads,
    blob: Blob,
    name: string,
): Promise<void> {
    try {
        await downloads.save({ filename: name, data: blob });
    } catch (error) {
        if ((error as { code?: unknown } | null)?.code !== DECLINED)
            throw error;
    }
}

export function saveWithLink(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    // Revoked at once, the URL can be gone before the browser reads it.
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY);
}
