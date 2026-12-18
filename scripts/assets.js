/**
 * Reads what a workspace names (themes, icons, images, the logo and the font)
 * and folds it into the workspace, so the page needs no network.
 */

import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderDocumentation } from "./documentation/index.js";
import {
    cacheFileName,
    cacheRoot,
    fontEntry,
    readCached,
    writeCached,
} from "./font-cache.js";
import {
    decompressWoff2,
    hheaMetrics,
    isVariable,
    pinWeight,
    REGULAR,
} from "./fonts.js";
import { viewStyleWarnings } from "../src/model/view-style.js";
import { fallbackIconNotices } from "./fallback-icons.js";
import { readMermaidDiagrams } from "./mermaid/index.js";
import { scratchDir } from "./scratch-dir.js";
import { packagedTheme } from "./themes.js";

/** Google only serves woff2 to browsers it recognizes. */
const BROWSER_UA =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

export const isUrl = (value) => /^https?:\/\//i.test(value);

const isFileUrl = (value) => /^file:/i.test(value);

const DATA_URI = /^data:[^,]*?(;base64)?,/is;

export const isDataUri = (value) => DATA_URI.test(value);

const decodeDataUri = (uri) => {
    const [head, base64] = DATA_URI.exec(uri);
    const data = uri.slice(head.length);
    return base64
        ? Buffer.from(data, "base64")
        : Buffer.from(decodeURIComponent(data), "utf8");
};

export const DOWNLOAD_TIMEOUT_MS = 10_000;

async function fetchBytes(url) {
    let response;
    try {
        response = await fetch(url, {
            signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
        });
    } catch (error) {
        if (error?.name === "TimeoutError") {
            throw new Error(
                `${url} took longer than ${DOWNLOAD_TIMEOUT_MS / 1000}s to answer`,
            );
        }
        throw error;
    }
    if (!response.ok) {
        throw new Error(
            `${url} responded ${response.status} ${response.statusText}`,
        );
    }
    return Buffer.from(await response.arrayBuffer());
}

const readBytes = (url) =>
    isFileUrl(url) ? readFile(fileURLToPath(url)) : fetchBytes(url);

const readSource = async (source) =>
    isDataUri(source)
        ? decodeDataUri(source)
        : isUrl(source) || isFileUrl(source)
          ? readBytes(source)
          : readFile(resolve(process.cwd(), source));

/* --------------------------------------------------------------- downloads */

export const RETRY_FAILED_MS = 60_000;

/**
 * Edit mode loads the workspace again on every save: without these, a theme's
 * icons would download each time, and a save would wait on each failure.
 */
const downloads = new Map();

/** So a remembered failure doesn't warn again. */
const reported = new WeakSet();

/** Once per process; a failure stands for `RETRY_FAILED_MS`. */
function download(url, read) {
    // A file on disk is read again on every load, so edit mode picks up an
    // edited theme with the next save.
    if (isFileUrl(url)) return read(url);
    const known = downloads.get(url);
    if (
        known &&
        (known.failedAt === undefined ||
            Date.now() - known.failedAt < RETRY_FAILED_MS)
    ) {
        return known.value;
    }
    const entry = { value: inTurn(read, url), failedAt: undefined };
    entry.value.catch(() => {
        entry.failedAt = Date.now();
    });
    downloads.set(url, entry);
    return entry.value;
}

/** Asked for all at once, a theme's icons would time out waiting in line. */
const PARALLEL_DOWNLOADS = 16;

let running = 0;
const queue = [];

async function inTurn(read, url) {
    if (running >= PARALLEL_DOWNLOADS) {
        await new Promise((start) => queue.push(start));
    } else {
        running += 1;
    }
    try {
        return await read(url);
    } finally {
        const next = queue.shift();
        if (next) next();
        else running -= 1;
    }
}

/** For tests. */
export function forgetDownloads() {
    downloads.clear();
}

function warnOnce(error, message) {
    if (error && typeof error === "object") {
        if (reported.has(error)) return;
        reported.add(error);
    }
    process.stderr.write(`warning: ${message} — ${error.message}\n`);
}

/* ------------------------------------------------------------------ images */

/** Sniffs from the bytes, since a mislabeled extension would break an <img>. */
function describeImage(buffer) {
    if (buffer.length > 24 && buffer.readUInt32BE(0) === 0x89504e47) {
        return {
            mime: "image/png",
            width: buffer.readUInt32BE(16),
            height: buffer.readUInt32BE(20),
        };
    }

    if (buffer.length > 10 && buffer.subarray(0, 3).toString() === "GIF") {
        return {
            mime: "image/gif",
            width: buffer.readUInt16LE(6),
            height: buffer.readUInt16LE(8),
        };
    }

    if (buffer.length > 4 && buffer.readUInt16BE(0) === 0xffd8) {
        for (let at = 2; at < buffer.length - 9; ) {
            if (buffer[at] !== 0xff) {
                at += 1;
                continue;
            }
            const marker = buffer[at + 1];
            // SOF0-SOF15, skipping the four that are not frame headers.
            if (
                marker >= 0xc0 &&
                marker <= 0xcf &&
                ![0xc4, 0xc8, 0xcc].includes(marker)
            ) {
                return {
                    mime: "image/jpeg",
                    height: buffer.readUInt16BE(at + 5),
                    width: buffer.readUInt16BE(at + 7),
                };
            }
            at += 2 + buffer.readUInt16BE(at + 2);
        }
        return { mime: "image/jpeg" };
    }

    if (
        buffer.length > 30 &&
        buffer.subarray(0, 4).toString() === "RIFF" &&
        buffer.subarray(8, 12).toString() === "WEBP"
    ) {
        return { mime: "image/webp" };
    }

    const head = buffer.subarray(0, 1024).toString("utf8");
    if (/<svg[\s>]/i.test(head)) {
        const svg = buffer.toString("utf8");
        const viewBox = svg.match(
            /viewBox\s*=\s*["']\s*[-\d.]+[,\s]+[-\d.]+[,\s]+([\d.]+)[,\s]+([\d.]+)/i,
        );
        return {
            mime: "image/svg+xml",
            width: viewBox ? Math.round(Number(viewBox[1])) : undefined,
            height: viewBox ? Math.round(Number(viewBox[2])) : undefined,
        };
    }

    throw new Error("Unrecognized image format");
}

/** Removing one comment can join the halves of another. */
function withoutComments(svg) {
    let previous;
    let current = svg;
    do {
        previous = current;
        current = current.replace(/<!--[\s\S]*?-->/g, "");
    } while (current !== previous);
    return current;
}

/** Namespaces only editors read, which the minifier drops. */
const EDITOR_NAMESPACES = "sodipodi|inkscape|rdf|cc|dc";

/**
 * Once its namespace goes, an element left behind makes the SVG invalid XML,
 * and the browser draws a broken image (#409).
 */
function withoutEditorElements(svg) {
    const paired = new RegExp(
        `<(${EDITOR_NAMESPACES}):([\\w-]+)\\b[^>]*?(?<!/)>[\\s\\S]*?</\\1:\\2\\s*>`,
        "gi",
    );
    const empty = new RegExp(`<(${EDITOR_NAMESPACES}):[\\w-]+\\b[^>]*/>`, "gi");
    let previous;
    let current = svg;
    do {
        previous = current;
        current = current.replace(empty, "").replace(paired, "");
    } while (current !== previous);
    return current;
}

/** Editor cruft is where the savings are; path data is left alone. */
const minifySvg = (svg) =>
    withoutEditorElements(
        withoutComments(
            svg
                .replace(/<\?xml[\s\S]*?\?>/g, "")
                .replace(/<!DOCTYPE[\s\S]*?>/gi, ""),
        ).replace(/<metadata[\s\S]*?<\/metadata>/gi, ""),
    )
        .replace(/<(desc|title)[\s\S]*?<\/\1>/gi, "")
        .replace(/\s(sodipodi|inkscape|rdf|cc|dc):[\w-]+\s*=\s*"[^"]*"/gi, "")
        .replace(/\sxmlns:(sodipodi|inkscape|rdf|cc|dc)\s*=\s*"[^"]*"/gi, "")
        .replace(/>\s+</g, "><")
        .trim();

function encodeSvg(svg) {
    // Percent-encoding usually beats base64 for markup; take whichever is smaller.
    const percent = `data:image/svg+xml,${encodeURIComponent(svg)
        .replace(/'/g, "%27")
        .replace(/%20/g, " ")
        .replace(/%3D/g, "=")
        .replace(/%3A/g, ":")
        .replace(/%2F/g, "/")}`.replace(/"/g, "'");
    const base64 = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

    return percent.length <= base64.length ? percent : base64;
}

export function toDataUri(buffer, mime) {
    if (mime === "image/svg+xml") {
        return encodeSvg(minifySvg(buffer.toString("utf8")));
    }

    return `data:${mime};base64,${buffer.toString("base64")}`;
}

/* -------------------------------------------------------------------- logo */

const SVG_SCRIPT = /<script[\s>]|\son\w+\s*=/i;

/**
 * Takes the type from the bytes whatever the source, refuses an SVG that
 * carries script and warns about an oversized logo.
 */
export async function loadLogo(logo) {
    if (!logo) return null;

    const buffer = await readSource(logo.source);
    const { mime, width, height } = describeImage(buffer);

    if (mime === "image/svg+xml" && SVG_SCRIPT.test(buffer.toString("utf8"))) {
        // A data: URI would fill the terminal.
        const name = isDataUri(logo.source)
            ? "The data: URI logo"
            : logo.source;
        throw new Error(
            `${name} contains script, which would run in the page. Export a flattened SVG instead.`,
        );
    }

    // The logo renders at 40px tall; anything beyond 4x that is wasted bytes.
    if (height && height > 160) {
        process.stderr.write(
            `warning: logo is ${width ?? "?"}x${height}px but renders at 40px tall — scale it down to save ${Math.round(buffer.length / 1024)}KB\n`,
        );
    }

    return {
        src: toDataUri(buffer, mime),
        alt: logo.alt || "",
        href: logo.href || null,
        width: width ?? null,
        height: height ?? null,
    };
}

/* -------------------------------------------------------------------- font */

const FACE_RE = /\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g;
const FACE_URL_RE = /url\((https:\/\/[^)]+)\)/g;
const familyParam = (family) => family.trim().replace(/\s+/g, "+");

const CSS_FILE = "fonts.css";

function fontCandidates({ family, weights, italic }) {
    const numeric = weights
        .map(Number)
        .filter((weight) => Number.isFinite(weight))
        .sort((a, b) => a - b);
    const min = numeric[0] ?? 400;
    const max = numeric[numeric.length - 1] ?? 700;
    const name = familyParam(family);
    const list = numeric.length ? numeric.join(";") : "400";

    // A variable range is one file for every weight, and usually half the bytes
    // of two static faces. Not every family has one, hence the ladder.
    return italic
        ? [
              `${name}:ital,wght@0,${min}..${max};1,${min}..${max}`,
              `${name}:ital,wght@${numeric.flatMap((w) => [`0,${w}`, `1,${w}`]).join(";")}`,
              name,
          ]
        : [`${name}:wght@${min}..${max}`, `${name}:wght@${list}`, name];
}

async function fetchFontCss(font) {
    for (const candidate of fontCandidates(font)) {
        const response = await fetch(
            `https://fonts.googleapis.com/css2?family=${candidate}&display=block`,
            { headers: { "User-Agent": BROWSER_UA } },
        );
        if (response.ok) return response.text();
    }
    return null;
}

async function fetchFontFile(url) {
    const response = await fetch(url, {
        headers: { "User-Agent": BROWSER_UA },
    });
    if (!response.ok) {
        throw new Error(
            `${url} responded ${response.status} ${response.statusText}`,
        );
    }
    return Buffer.from(await response.arrayBuffer());
}

/** With no cache (`path` null), every call reads afresh. */
async function cached(path, read) {
    const kept = path && (await readCached(path));
    if (kept) return kept;
    const bytes = await read();
    if (path) await writeCached(path, bytes);
    return bytes;
}

/** Holds the static faces of a run with no cache until the process exits. */
let scratchFaces = null;

const scratchFacesDir = () => (scratchFaces ??= scratchDir("renderizr-fonts-"));

function faceDeclaration(face) {
    const style = /font-style:\s*([\w-]+)/.exec(face)?.[1] ?? "normal";
    const [, low = "400", high] =
        /font-weight:\s*(\d+)(?:\s+(\d+))?/.exec(face) ?? [];
    return { style, min: Number(low), max: Number(high ?? low) };
}

/** The weights `font` asks for in the range, else the lightest it covers. */
function weightsToPin(font, { min, max }) {
    const asked = [
        ...new Set(
            font.weights
                .map(Number)
                .filter((weight) => weight >= min && weight <= max),
        ),
    ].sort((a, b) => a - b);
    return asked.length ? asked : [min];
}

/**
 * resvg reads TTF and OTF only, so this pins each variable face at the weights
 * it needs and decompresses each static one. A face a run already wrote stays.
 */
async function staticFaces(font, faces, woff2Of, dir) {
    const written = new Map();
    for (const { subset, face, url } of faces) {
        const declared = faceDeclaration(face);
        const name = cacheFileName(url, ".woff2");
        const label = `the ${font.family} ${subset} ${declared.style} face at ${url}`;
        let ttf;
        const decompressed = async () => {
            ttf ??= await decompressWoff2(woff2Of(url));
            return ttf;
        };
        const variable = async () => isVariable(await decompressed(), label);
        const weights =
            declared.min === declared.max
                ? [declared.min]
                : weightsToPin(font, declared);
        for (const weight of weights) {
            const file = join(dir, `${name}-${weight}.ttf`);
            if (!written.has(file)) {
                await cached(file, async () =>
                    (await variable())
                        ? pinWeight(await decompressed(), weight, label)
                        : decompressed(),
                );
            }
            written.set(file, {
                file,
                subset,
                style: declared.style,
                weight,
            });
        }
    }
    return [...written.values()];
}

/** The upright face nearest the regular weight holds the text's `hhea`. */
const metricsFace = (faces) =>
    [...faces].sort(
        (a, b) =>
            (a.style === "normal" ? 0 : 1) - (b.style === "normal" ? 0 : 1) ||
            Math.abs(a.weight - REGULAR) - Math.abs(b.weight - REGULAR),
    )[0];

/**
 * `font` from Google Fonts: its faces embedded in `css`, the static TTFs
 * resvg draws with, its `hhea` metrics and each subset's `unicode-range`.
 */
export async function loadFont(
    font,
    { cwd = process.cwd(), announce = true } = {},
) {
    if (!font) return null;

    const root = cacheRoot(cwd);
    const entry = root && fontEntry(root, font);
    const inEntry = (file) => entry && join(entry, file);

    let css = (await readCached(inEntry(CSS_FILE)))?.toString("utf8") ?? null;
    const fresh = !css;
    if (fresh) {
        css = await fetchFontCss(font);

        if (!css) {
            throw new Error(
                `Google Fonts has no family called "${font.family}". Check the name at fonts.google.com.`,
            );
        }

        if (!css.includes("format('woff2')")) {
            throw new Error(
                "Google Fonts returned a format other than woff2, which would triple the embedded size.",
            );
        }
    }

    // css2 ignores &subset=; the subset name only appears in a comment per face.
    const wanted = new Set(font.subsets);
    const faces = [];
    const ranges = {};

    for (const [, subset, face] of css.matchAll(FACE_RE)) {
        ranges[subset] ??=
            /unicode-range:\s*([^;}]+)/.exec(face)?.[1].trim() ?? null;
        if (!wanted.has(subset)) continue;
        for (const [, url] of face.matchAll(FACE_URL_RE)) {
            faces.push({ subset, face, url });
        }
    }

    if (!faces.length) {
        throw new Error(
            `"${font.family}" has no ${font.subsets.join("/")} subset.`,
        );
    }

    const woff2 = new Map(faces.map(({ url }) => [url, null]));

    await Promise.all(
        [...woff2.keys()].map(async (url) => {
            const file = cacheFileName(url);
            woff2.set(
                url,
                await cached(inEntry(file), () => fetchFontFile(url)),
            );
        }),
    );

    // Only once every face is in: a CSS kept alone would name faces a later
    // run has to fetch anyway.
    if (entry && fresh) await writeCached(join(entry, CSS_FILE), css);

    const rules = [...new Set(faces.map(({ face }) => face))];
    const embedded = rules
        .map((face) =>
            face.replace(FACE_URL_RE, (match, url) => {
                const bytes = woff2.get(url);
                return bytes
                    ? `url(data:font/woff2;base64,${bytes.toString("base64")})`
                    : match;
            }),
        )
        .join("");

    const ttfs = await staticFaces(
        font,
        faces,
        (url) => woff2.get(url),
        entry ?? scratchFacesDir(),
    );
    const { file: metricsFile } = metricsFace(ttfs);
    const metrics = hheaMetrics(await readFile(metricsFile), metricsFile);

    const count = rules.length;
    if (announce)
        process.stdout.write(
            `Embedded ${font.family} (${count} face${count === 1 ? "" : "s"}, ${Math.round(embedded.length / 1024)}KB)\n`,
        );

    return {
        family: font.family,
        css: `${embedded}:root{--renderizr-font:'${font.family.replace(/'/g, "")}',Helvetica,Arial,sans-serif}`,
        metrics,
        faces: ttfs,
        ranges,
    };
}

/* --------------------------------------------------------------- workspace */

/** `src/model/resolve-view.ts` names the same three (spec 14). */
const IMAGE_FIELDS = ["content", "contentLight", "contentDark"];

/**
 * A published theme names its icons relative to its own URL, and once the
 * theme folds into the workspace nothing remains to resolve them against.
 */
function withThemeIcon(style, themeUrl) {
    const { icon } = style;
    if (
        typeof icon !== "string" ||
        !icon.trim() ||
        isUrl(icon) ||
        icon.startsWith("data:")
    ) {
        return style;
    }
    return { ...style, icon: new URL(icon, themeUrl).href };
}

/** `base` is the workspace file's URL. */
function themeLocation(entry, base) {
    if (typeof entry !== "string" || isUrl(entry) || isFileUrl(entry)) {
        return entry;
    }
    return isFileUrl(base)
        ? pathToFileURL(resolve(dirname(fileURLToPath(base)), entry)).href
        : new URL(entry, base).href;
}

const readTheme = async (url) =>
    JSON.parse((await readBytes(url)).toString("utf8"));

async function readImage(url) {
    const buffer = await readBytes(url);
    return toDataUri(buffer, describeImage(buffer).mime);
}

/**
 * Tags the engine styles by without any item carrying them: Structurizr's
 * built-in tags (`authorTags` in `provider-style.ts`), boundaries and Mermaid.
 */
const IMPLIED_TAGS = new Set([
    "Element",
    "Person",
    "Software System",
    "Container",
    "Component",
    "Deployment Node",
    "Infrastructure Node",
    "Software System Instance",
    "Container Instance",
    "Custom Element",
    "Group",
    "Boundary",
    "Relationship",
    "Synchronous",
    "Asynchronous",
    "Mermaid",
]);

/** Styles named from a group's path, a boundary's type or a perspective. */
const IMPLIED_PREFIXES = ["Group:", "Boundary:", "Perspective:"];

/** Every tag an element or relationship of `model` carries, at any depth. */
function modelTags(model) {
    const tags = new Set();
    const pending = [model];
    while (pending.length) {
        const item = pending.pop();
        if (Array.isArray(item)) {
            pending.push(...item);
        } else if (item && typeof item === "object") {
            if (typeof item.tags === "string") {
                for (const tag of item.tags.split(",")) tags.add(tag.trim());
            }
            pending.push(...Object.values(item));
        }
    }
    return tags;
}

/**
 * A theme style no tag in the model uses never draws, and its icon is often
 * most of the page, so the build leaves it out (#445).
 */
function usedThemeStyles(styles, tags) {
    return styles.filter((style) => {
        if (style.fromTheme !== true) return true;
        const tag = String(style.tag ?? "").trim();
        return (
            tags.has(tag) ||
            IMPLIED_TAGS.has(tag) ||
            IMPLIED_PREFIXES.some((prefix) => tag.startsWith(prefix))
        );
    });
}

/**
 * A self-contained page cannot fetch themes, icons or images, so this folds
 * them in; an image that fails keeps its URL and draws as a placeholder.
 */
async function inlineWorkspaceAssets(workspace, base) {
    const views = workspace.views ?? {};
    views.configuration ??= {};
    const configuration = views.configuration;
    configuration.styles ??= {};
    const styles = configuration.styles;
    const themes = configuration.themes ?? [];
    const local = isFileUrl(base);
    const readable = (url) => isUrl(url) || (local && isFileUrl(url));
    const themeUrls = themes.map((entry) => themeLocation(entry, base));

    // Downloaded side by side, merged in order below.
    const loadTheme = (url) => {
        // A theme Renderizr hosts reads the copy in the package, whatever
        // workspace names it, so the build needs no network for it.
        const packaged = packagedTheme(url);
        if (packaged) return readTheme(packaged);
        return readable(url)
            ? download(url, readTheme)
            : Promise.reject(
                  new Error("a remote workspace can't read a local theme"),
              );
    };
    const loaded = await Promise.all(
        themes.map((entry, index) =>
            loadTheme(themeUrls[index]).then(
                // The download is shared, and the styles change below.
                (theme) => structuredClone(theme),
                (error) => {
                    warnOnce(error, `could not load theme ${entry}`);
                    return null;
                },
            ),
        ),
    );
    // Themes lay their styles under the workspace's own, in the order named, so a
    // later theme restyles an earlier one's tag; `fromTheme` ranks catalogs (ADR 34).
    styles.elements = [
        ...loaded.flatMap((theme, index) =>
            (theme?.elements ?? []).map((style) => ({
                ...withThemeIcon(style, themeUrls[index]),
                fromTheme: true,
            })),
        ),
        ...(styles.elements ?? []),
    ];
    styles.relationships = [
        ...loaded.flatMap((theme) =>
            (theme?.relationships ?? []).map((style) => ({
                ...style,
                fromTheme: true,
            })),
        ),
        ...(styles.relationships ?? []),
    ];

    if (themes.length) {
        // Leaving these in makes the renderer wait on the network at startup.
        configuration.themes = [];
        // Before the icons download; edit mode prunes again on every reload.
        const tags = modelTags(workspace.model);
        styles.elements = usedThemeStyles(styles.elements, tags);
        styles.relationships = usedThemeStyles(styles.relationships, tags);
    }

    const remote = new Map();
    const unread = [];
    const collect = (value) => {
        if (typeof value === "string" && readable(value)) {
            remote.set(value, null);
        }
    };

    for (const style of styles.elements ?? []) collect(style.icon);
    // A Mermaid diagram draws from its source; its picture is never fetched.
    const imageViews = (views.imageViews ?? []).filter((view) => !view.mermaid);
    for (const view of imageViews) {
        for (const field of IMAGE_FIELDS) collect(view[field]);
    }

    await Promise.all(
        [...remote.keys()].map(async (url) => {
            try {
                remote.set(url, await download(url, readImage));
            } catch (error) {
                if (isFileUrl(url)) unread.push({ url, error });
                else warnOnce(error, `could not inline ${url}`);
            }
        }),
    );
    if (unread.length) {
        // A theme copy often keeps only the icons its workspace uses: one
        // warning stands for every icon it left out.
        const [{ url, error }] = unread.sort((a, b) =>
            a.url.localeCompare(b.url),
        );
        const count = unread.length === 1 ? "1 icon" : `${unread.length} icons`;
        process.stderr.write(
            `warning: could not read ${count} on disk, so their styles draw none; the first is ${fileURLToPath(url)} (${error.code ?? error.message})\n`,
        );
    }
    // A path on this machine means nothing to the page, so an element icon
    // that stays a `file:` URL is dropped.
    const inlined = (value) =>
        remote.get(value) || (isFileUrl(value) ? undefined : value);

    for (const style of styles.elements ?? []) {
        if (style.icon) style.icon = inlined(style.icon);
        if (style.icon === undefined) delete style.icon;
    }
    for (const view of imageViews) {
        for (const field of IMAGE_FIELDS) {
            if (view[field] && remote.get(view[field])) {
                view[field] = remote.get(view[field]);
            }
        }
    }

    return workspace;
}

/** Relationships live on their source element, at any depth of the model. */
function modelIndex(model) {
    const names = new Map();
    const relationships = new Map();
    const pending = [model];
    while (pending.length) {
        const item = pending.pop();
        if (Array.isArray(item)) {
            pending.push(...item);
        } else if (item && typeof item === "object") {
            if (typeof item.sourceId === "string") {
                relationships.set(item.id, item);
            } else if (typeof item.id === "string" && item.name) {
                names.set(item.id, item.name);
            }
            pending.push(...Object.values(item));
        }
    }
    return { names, relationships };
}

/**
 * Refuses a workspace the engine could not draw (spec 11, 13). `findViewError`
 * in `src/model/filter.ts` checks both again with the same messages.
 */
export function validateWorkspace(workspace) {
    const filtered = workspace.views?.filteredViews ?? [];
    const keys = new Set(filtered.map((view) => view.key));
    for (const view of filtered) {
        if (keys.has(view.baseViewKey)) {
            throw new Error(
                `Filtered view "${view.key}" has filtered view "${view.baseViewKey}" as its base; the base of a filtered view must not be filtered.`,
            );
        }
    }

    const dynamic = workspace.views?.dynamicViews ?? [];
    const invalid = (placement) =>
        placement.order !== undefined &&
        placement.order !== null &&
        !/^\d+$/.test(String(placement.order).trim());
    if (!dynamic.some((view) => view.relationships?.some(invalid))) return;
    const { names, relationships } = modelIndex(workspace.model);
    for (const view of dynamic) {
        const placement = view.relationships?.find(invalid);
        if (!placement) continue;
        const relationship = relationships.get(placement.id);
        const name = (id) => names.get(id) ?? id;
        const label = relationship
            ? `${name(relationship.sourceId)} → ${name(relationship.destinationId)}`
            : placement.id;
        throw new Error(
            `Dynamic view "${view.key}": relationship "${label}" has order "${placement.order}"; orders must be integers.`,
        );
    }
}

export function readWorkspace(source, { cwd = process.cwd() } = {}) {
    return isUrl(source)
        ? fetch(source).then((response) => {
              if (!response.ok) {
                  throw new Error(
                      `${source} responded ${response.status} ${response.statusText}`,
                  );
              }
              return response.text();
          })
        : readFile(resolve(cwd, source), "utf-8");
}

export function parseWorkspace(raw, source) {
    try {
        return JSON.parse(raw);
    } catch (error) {
        throw new Error(`${source} is not valid JSON — ${error.message}`);
    }
}

export async function loadWorkspace(source, { cwd = process.cwd() } = {}) {
    return prepareWorkspace(
        parseWorkspace(await readWorkspace(source, { cwd }), source),
        { source, cwd },
    );
}

/** Without a source, a file in `cwd`. */
function workspaceUrl(source, cwd) {
    if (source === undefined) {
        return pathToFileURL(join(cwd, "workspace.json")).href;
    }
    return isUrl(source) || isFileUrl(source)
        ? source
        : pathToFileURL(resolve(cwd, source)).href;
}

/** Changes `workspace` in place and returns it. */
export async function prepareWorkspace(
    workspace,
    { source, cwd = process.cwd() } = {},
) {
    validateWorkspace(workspace);
    // Every section and decision of every documentation scope, rendered to
    // HTML once for every mode (ADR 31). The page reads the HTML.
    await renderDocumentation(workspace);
    // Before inlining, so a Mermaid diagram's picture never comes from the
    // Mermaid server. One that can't be drawn only warns.
    for (const notice of readMermaidDiagrams(workspace)) {
        process.stderr.write(`warning: ${notice}\n`);
    }
    // A provider style named wrong, or asked of a view that is not a
    // deployment view, draws as before and the build goes on (ADR 34).
    for (const notice of viewStyleWarnings(workspace)) {
        process.stderr.write(`warning: ${notice}\n`);
    }
    await inlineWorkspaceAssets(workspace, workspaceUrl(source, cwd));
    // After inlining, since themes give icons: an element of a provider
    // style's view with none draws a fallback icon, and the build goes on.
    for (const notice of await fallbackIconNotices(workspace)) {
        process.stderr.write(`warning: ${notice}\n`);
    }

    return workspace;
}
