/**
 * The cache of fonts `loadFont` fetches and the static faces it makes (spec #364).
 * Entries never expire; deleting the folder refreshes them.
 */

import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

/**
 * An empty `RENDERIZR_CACHE_DIR` means no cache, for the tests that stub Google
 * Fonts. `null` outside a project (`npx`, a global install).
 */
export function cacheRoot(cwd = process.cwd(), env = process.env) {
    if (env.RENDERIZR_CACHE_DIR !== undefined) {
        return env.RENDERIZR_CACHE_DIR
            ? resolve(env.RENDERIZR_CACHE_DIR)
            : null;
    }
    let dir = resolve(cwd);
    for (;;) {
        if (
            existsSync(join(dir, "package.json")) &&
            existsSync(join(dir, "node_modules"))
        ) {
            return join(dir, "node_modules", ".cache", "renderizr");
        }
        const parent = dirname(dir);
        if (parent === dir) return null;
        dir = parent;
    }
}

const nameSegment = (text) =>
    String(text)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

export function fontKey({ family, weights, subsets, italic }) {
    const sorted = (list) =>
        [...new Set(list.map(String))].sort().map(nameSegment);
    return [
        nameSegment(family),
        sorted(weights).join("-"),
        sorted(subsets).join("+"),
        ...(italic ? ["italic"] : []),
    ].join("_");
}

const SAFE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

/** A hash replaces a segment like `..`, so a CSS file that names odd URLs never writes outside the cache. */
export function cacheFileName(url, ext) {
    const segment = basename(new URL(url).pathname, ext);
    if (SAFE_NAME.test(segment)) return segment;
    return createHash("sha256").update(url).digest("hex").slice(0, 32);
}

export const fontEntry = (root, font) => join(root, "fonts", fontKey(font));

export async function readCached(path) {
    if (!path) return null;
    try {
        return await readFile(path);
    } catch (error) {
        if (error?.code === "ENOENT") return null;
        throw error;
    }
}

/**
 * Written beside, then renamed, so no reader sees half a file. Each write has
 * its own partial file, so two writes of one face never rename each other's.
 */
export async function writeCached(path, bytes) {
    await mkdir(dirname(path), { recursive: true });
    const partial = `${path}.${process.pid}.${randomUUID()}.partial`;
    await writeFile(partial, bytes);
    await rename(partial, path);
}
