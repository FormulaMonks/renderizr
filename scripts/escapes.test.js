/** Tests that the artifact-safe rewrite keeps every value and refuses what it cannot respell. */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { findUnspellable, makeArtifactSafe } from "./escapes.js";

const FFFD = String.fromCharCode(65533);

const PRESERVED = [
    // The literals the bundle actually carries: mdurl's runs of U+FFFD,
    // markdown-it's NUL replacement, jQuery's selector escaping.
    `"x${FFFD}y"`,
    `"${FFFD}${FFFD}${FFFD}${FFFD}"`,
    `1 + "${FFFD}".length`,
    `\`a${FFFD}b\``,

    // uc.micro's Unicode tables.
    String.raw`/[\uD800-\uDBFF][\uDC00-\uDFFF]/.source`,
    String.raw`/[\uD800-\uDBFF]/gi.flags`,
    String.raw`/[\uD800-\uDBFF]/.test(String.fromCharCode(0xd800))`,
    String.raw`"a\uD800b"`,

    // A surrogate with a partner is an ordinary character, not a broken escape.
    String.raw`"hi 😀 there"`,
    String.raw`String(/[!-#%-\*,-\/:;\?@\[-\]_\{\}𐄀]/)`,
    String.raw`"tab\there \"q\" \\ \x41 \u{1F600} end"`,
    String.raw`"\\uD800 is already text"`,
    `({ok: 1, "k": 2}).ok`,
    `"'"`,
    `'"'`,
    `""`,
];

for (const source of PRESERVED) {
    test(`preserves ${source}`, () => {
        const rewritten = makeArtifactSafe(`(${source})`);

        assert.deepEqual(
            findUnspellable(rewritten),
            [],
            "rewritten code still says something the upload rejects",
        );
        assert.deepEqual(
            // biome-ignore lint/security/noGlobalEval: comparing results is the test
            String(eval(rewritten)),
            // biome-ignore lint/security/noGlobalEval: same
            String(eval(source)),
            "rewriting changed what the expression evaluates to",
        );
    });
}

test("finds what it cannot fix", () => {
    assert.equal(findUnspellable(`const a = "${FFFD}"`).length, 1);
    assert.equal(findUnspellable(String.raw`const a = /\uD800/`).length, 1);
    assert.equal(findUnspellable(String.raw`const a = "\\uD800"`).length, 0);
    assert.equal(findUnspellable(`const a = "😀"`).length, 0);
});

test("leaves code with nothing to fix untouched", () => {
    const code = `const a = "plain", b = /[a-z]/g;`;
    assert.equal(makeArtifactSafe(code), code);
});

/* ----------------------------------------------------------- brace escapes */

/** Each case carries a lone surrogate too: only then is the brace escape read at all. */
test("a brace escape above the BMP is carried through untouched", () => {
    const rewritten = makeArtifactSafe(String.raw`("\u{1F600}\uD800")`);

    assert.ok(
        rewritten.includes(String.raw`\u{1F600}`),
        `the astral escape should survive verbatim: ${rewritten}`,
    );
    assert.deepEqual(findUnspellable(rewritten), []);
    // biome-ignore lint/security/noGlobalEval: comparing results is the test
    assert.equal(eval(rewritten), "\u{1F600}\uD800");
});

test("a brace escape inside the BMP is carried through too", () => {
    const rewritten = makeArtifactSafe(String.raw`("\u{41}\uD800")`);

    assert.ok(rewritten.includes(String.raw`\u{41}`), rewritten);
    // biome-ignore lint/security/noGlobalEval: same
    assert.equal(eval(rewritten), "A\uD800");
});

/* ------------------------------------------------------------- the refusal */

const REFUSED = {
    // The parser refuses a lone surrogate in an export name; only U+FFFD reaches the check.
    "an import binding named by a string": `import { "${FFFD}" as x } from "y";`,
    "an export binding named by a string": `const x = 1; export { x as "${FFFD}" };`,
    "a property key": `({ "${FFFD}": 1 })`,
    "a destructured key": `const { "${FFFD}": a } = o;`,
};

for (const [position, source] of Object.entries(REFUSED)) {
    test(`refuses to rewrite ${position}`, () => {
        assert.throws(() => makeArtifactSafe(source), {
            message:
                /Cannot make this bundle artifact-safe: a string sits where an expression cannot/,
        });
    });
}

/** Rollup's parser once panicked on `"\uD800";`, so this asserts a refusal, not which check gave it. */
test("refuses to rewrite a directive prologue, whoever gives up first", () => {
    assert.throws(
        () => makeArtifactSafe(String.raw`"\uD800";`),
        /Cannot make this bundle artifact-safe:/,
    );
});

test("a bundle the parser cannot read is refused, never passed through", () => {
    assert.throws(
        () => makeArtifactSafe("const = ;"),
        /Cannot make this bundle artifact-safe: it could not be parsed/,
    );
});

test("the refusal says where in the bundle it gave up", () => {
    assert.throws(
        () => makeArtifactSafe(`({ "${FFFD}": 1 })`),
        (error) => {
            assert.match(error.message, /at offset \d+:/);
            assert.match(error.message, new RegExp(FFFD));
            return true;
        },
    );
});

/** Pins a bug: `walk` gave no grandparent, so every tagged template was quietly rewritten. */
test("a tagged template holding an unspellable unit is refused", () => {
    const source = `String.raw\`a${FFFD}b\``;

    assert.throws(
        () => makeArtifactSafe(source),
        /a tagged template holds an unspellable unit/,
        "the quasi was rewritten instead of refused",
    );
});

test("an untagged template with the same content is rewritten, not refused", () => {
    const source = `\`a${FFFD}b\``;
    const rewritten = makeArtifactSafe(source);

    assert.ok(
        rewritten.includes("${String.fromCharCode(65533)}"),
        `expected an interpolation, got: ${rewritten}`,
    );
    assert.deepEqual(findUnspellable(rewritten), []);
    assert.equal(
        // biome-ignore lint/security/noGlobalEval: comparing results is the test
        eval(rewritten),
        // biome-ignore lint/security/noGlobalEval: same
        eval(source),
    );
});

/** The regex refusal is unreachable: every position `isValuePosition` rejects is a string by grammar. */
test("a regex in every position it can occupy is rewritten, never refused", () => {
    for (const source of [
        String.raw`({ re: /[\uD800-\uDBFF]/ })`,
        String.raw`({ [/[\uD800-\uDBFF]/.source]: 1 })`,
        String.raw`class A { static re = /[\uD800-\uDBFF]/; }`,
        String.raw`(function () { return /[\uD800-\uDBFF]/; })()`,
    ]) {
        const rewritten = makeArtifactSafe(source);

        assert.ok(rewritten.includes("RegExp("), rewritten);
        assert.deepEqual(findUnspellable(rewritten), [], source);
    }
});

/* ------------------------------------------------- regression: escapes read whole */

/** Each case once came out of `makeArtifactSafe` wrong. */
const BACKTICK = "`";
const ESCAPED = {
    "a surrogate escape in a template": `(${BACKTICK}a\\uD800b${BACKTICK})`,
    "an escaped U+FFFD in a string": `("a\\${FFFD}b")`,
    "an escaped U+FFFD in a template": `(${BACKTICK}a\\${FFFD}b${BACKTICK})`,
};

for (const [what, source] of Object.entries(ESCAPED)) {
    test(`rewrites ${what} and keeps its value`, () => {
        const rewritten = makeArtifactSafe(source);

        assert.deepEqual(
            findUnspellable(rewritten),
            [],
            `rewritten code still says something the upload rejects: ${rewritten}`,
        );
        assert.equal(
            // biome-ignore lint/security/noGlobalEval: comparing results is the test
            eval(rewritten),
            // biome-ignore lint/security/noGlobalEval: same
            eval(source),
            `rewriting changed what the expression evaluates to: ${rewritten}`,
        );
    });
}

/* -------------------------------------------------------------- properties */

/**
 * Lone surrogates and U+FFFD come up often on purpose. A lone surrogate is never
 * spelled as itself: no file can hold one, and `makeArtifactSafe` refuses it.
 */

const NOT_AN_IDENTITY_ESCAPE = new Set([
    ..."bfnrtvux0123456789",
    "\n",
    "\r",
    " ",
    " ",
]);

const isSurrogate = (code) => code >= 0xd800 && code <= 0xdfff;
const hex = (code, upper) => {
    const digits = code.toString(16).padStart(4, "0");
    return upper ? digits.toUpperCase() : digits;
};

const codeUnit = fc.oneof(
    { weight: 4, arbitrary: fc.integer({ min: 0x20, max: 0x7e }) },
    { weight: 2, arbitrary: fc.integer({ min: 0, max: 0xffff }) },
    {
        weight: 3,
        arbitrary: fc.constantFrom(
            0xfffd,
            0xd800,
            0xdbff,
            0xdc00,
            0xdfff,
            ..."\\\"'`${\n".split("").map((c) => c.charCodeAt(0)),
        ),
    },
);

const token = fc.oneof(
    {
        weight: 5,
        arbitrary: fc.record({
            code: codeUnit,
            spelling: fc.constantFrom("itself", "u", "U", "brace", "identity"),
        }),
    },
    {
        weight: 1,
        arbitrary: fc.record({
            point: fc.integer({ min: 0x10000, max: 0x10ffff }),
            spelling: fc.constantFrom("itself", "brace", "pair"),
        }),
    },
);

function spell({ code, point, spelling }, quote) {
    if (point !== undefined) {
        if (spelling === "itself") return String.fromCodePoint(point);
        if (spelling === "brace") return `\\u{${point.toString(16)}}`;
        const pair = String.fromCodePoint(point);
        return `\\u${hex(pair.charCodeAt(0))}\\u${hex(pair.charCodeAt(1))}`;
    }

    const character = String.fromCharCode(code);
    const special =
        isSurrogate(code) ||
        code < 0x20 ||
        code === 0x2028 ||
        code === 0x2029 ||
        character === "\\" ||
        character === quote ||
        (quote === "`" && character === "$");
    if (spelling === "itself" && !special) return character;
    if (
        spelling === "identity" &&
        !isSurrogate(code) &&
        !NOT_AN_IDENTITY_ESCAPE.has(character)
    )
        return `\\${character}`;
    if (spelling === "brace") return `\\u{${code.toString(16)}}`;
    return `\\u${hex(code, spelling === "U")}`;
}

const spelledValue = (tokens) =>
    tokens
        .map(({ code, point }) =>
            point === undefined
                ? String.fromCharCode(code)
                : String.fromCodePoint(point),
        )
        .join("");

function literal(tokens, quote) {
    return `(${quote}${tokens.map((each) => spell(each, quote)).join("")}${quote})`;
}

for (const quote of [`"`, `'`, "`"]) {
    test(`a ${quote}-quoted literal keeps its value and spells nothing the upload rejects`, () => {
        fc.assert(
            fc.property(fc.array(token, { maxLength: 16 }), (tokens) => {
                const source = literal(tokens, quote);
                const rewritten = makeArtifactSafe(source);

                assert.deepEqual(
                    findUnspellable(rewritten),
                    [],
                    `${source} became ${rewritten}`,
                );
                assert.equal(
                    // biome-ignore lint/security/noGlobalEval: comparing results is the test
                    eval(rewritten),
                    spelledValue(tokens),
                    `${source} became ${rewritten}`,
                );
            }),
        );
    });

    test(`rewriting a ${quote}-quoted literal twice changes nothing the second time`, () => {
        fc.assert(
            fc.property(fc.array(token, { maxLength: 16 }), (tokens) => {
                const once = makeArtifactSafe(literal(tokens, quote));
                assert.equal(makeArtifactSafe(once), once);
            }),
        );
    });
}

test("a regular expression keeps its source and flags and spells nothing the upload rejects", () => {
    const piece = fc.oneof(
        fc.constantFrom(..."abcxyz019"),
        fc
            .record({ code: codeUnit, upper: fc.boolean() })
            .map(({ code, upper }) => `\\u${hex(code, upper)}`),
    );
    const flags = fc
        .subarray(["g", "i", "m", "s", "y"])
        .map((each) => each.join(""));

    fc.assert(
        fc.property(
            fc.array(piece, { minLength: 1, maxLength: 12 }),
            flags,
            (pieces, flag) => {
                const source = `(/(?:${pieces.join("")})/${flag})`;
                const rewritten = makeArtifactSafe(source);

                assert.deepEqual(
                    findUnspellable(rewritten),
                    [],
                    `${source} became ${rewritten}`,
                );
                // biome-ignore lint/security/noGlobalEval: comparing results is the test
                const [before, after] = [eval(source), eval(rewritten)];
                assert.equal(after.source, before.source, rewritten);
                assert.equal(after.flags, before.flags, rewritten);
            },
        ),
    );
});

/** Rollup's parser once rejected `"\uD800\u{20}"`, which fast-check found. */
test("a high-surrogate escape before a brace escape is rewritten", () => {
    for (const source of [
        String.raw`("\uD800\u{20}")`,
        `(${BACKTICK}\\uDBFF\\u{20}${BACKTICK})`,
    ]) {
        const rewritten = makeArtifactSafe(source);
        assert.deepEqual(findUnspellable(rewritten), [], rewritten);
        // biome-ignore lint/security/noGlobalEval: comparing results is the test
        assert.equal(eval(rewritten), eval(source), rewritten);
    }
});
