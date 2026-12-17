/**
 * Makes the static faces resvg reads from Google Fonts' woff2 faces (spec #364).
 * wawoff2 and harfbuzzjs load on first use, so a build without a font skips them.
 */

/** The face the text's ascent and descent come from. */
export const REGULAR = 400;

export const BOLD = 700;

const tag = (text) =>
    ((text.charCodeAt(0) << 24) |
        (text.charCodeAt(1) << 16) |
        (text.charCodeAt(2) << 8) |
        text.charCodeAt(3)) >>>
    0;

const UNNAMED = "the face";

function tables(bytes, name = UNNAMED) {
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const version = data.getUint32(0);
    if (version !== 0x00010000 && version !== tag("OTTO")) {
        throw new Error(`${name} is not a TrueType or OpenType font`);
    }
    const found = new Map();
    const count = data.getUint16(4);
    for (let at = 12; at < 12 + count * 16; at += 16) {
        const table = String.fromCharCode(
            ...bytes.subarray(at, at + 4).values(),
        );
        const offset = data.getUint32(at + 8);
        const length = data.getUint32(at + 12);
        found.set(
            table,
            new DataView(bytes.buffer, bytes.byteOffset + offset, length),
        );
    }
    return found;
}

export function isVariable(ttf, name = UNNAMED) {
    const fvar = tables(ttf, name).get("fvar");
    if (!fvar) return false;
    const axesAt = fvar.getUint16(4);
    const count = fvar.getUint16(8);
    const size = fvar.getUint16(10);
    for (let axis = 0; axis < count; axis += 1) {
        if (fvar.getUint32(axesAt + axis * size) === tag("wght")) return true;
    }
    return false;
}

/** Unrounded multiples of the font size: what the page and the CLI set text on. */
export function hheaMetrics(ttf, name = UNNAMED) {
    const faceTables = tables(ttf, name);
    const head = faceTables.get("head");
    const hhea = faceTables.get("hhea");
    if (!head || !hhea) throw new Error(`${name} has no head or hhea table`);
    const unitsPerEm = head.getUint16(18);
    return {
        ascent: hhea.getInt16(4) / unitsPerEm,
        // hhea stores the descent below the baseline as negative.
        descent: -hhea.getInt16(6) / unitsPerEm || 0,
    };
}

let decompress;

let queue = Promise.resolve();

/** One at a time: two calls into wawoff2's shared wasm module can swap their bytes. */
export function decompressWoff2(woff2) {
    decompress ??= import("wawoff2/decompress.js").then(
        (module) => module.default,
    );
    const run = queue.then(async () =>
        Buffer.from(await (await decompress)(woff2)),
    );
    queue = run.catch(() => {});
    return run;
}

let harfbuzz;

async function subsetter() {
    harfbuzz ??= (async () => {
        const { readFile } = await import("node:fs/promises");
        const wasm = await readFile(
            new URL(
                import.meta.resolve("harfbuzzjs/dist/harfbuzz-subset.wasm"),
            ),
        );
        const { instance } = await WebAssembly.instantiate(wasm);
        instance.exports._initialize?.();
        return instance.exports;
    })();
    return harfbuzz;
}

/** harfbuzz's mode for a blob it may write to. */
const WRITABLE = 2;

export async function pinWeight(ttf, weight, name = UNNAMED) {
    const hb = await subsetter();
    const at = hb.malloc(ttf.length);
    new Uint8Array(hb.memory.buffer).set(ttf, at);
    const blob = hb.hb_blob_create(at, ttf.length, WRITABLE, 0, 0);
    const face = hb.hb_face_create(blob, 0);
    const input = hb.hb_subset_input_create_or_fail();
    try {
        hb.hb_subset_input_keep_everything(input);
        if (
            !hb.hb_subset_input_pin_axis_location(
                input,
                face,
                tag("wght"),
                weight,
            )
        ) {
            throw new Error(
                `harfbuzz could not pin the wght axis of ${name} at weight ${weight}`,
            );
        }
        const pinned = hb.hb_subset_or_fail(face, input);
        if (!pinned)
            throw new Error(
                `harfbuzz could not instance ${name} at weight ${weight}`,
            );
        const out = hb.hb_face_reference_blob(pinned);
        const data = hb.hb_blob_get_data(out, 0);
        const length = hb.hb_blob_get_length(out);
        // Copied out before the memory it sits in is freed.
        const bytes = Buffer.from(
            new Uint8Array(hb.memory.buffer, data, length),
        );
        hb.hb_blob_destroy(out);
        hb.hb_face_destroy(pinned);
        return bytes;
    } finally {
        hb.hb_subset_input_destroy(input);
        hb.hb_face_destroy(face);
        hb.hb_blob_destroy(blob);
        hb.free(at);
    }
}
