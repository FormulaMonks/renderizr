/** Tests for the comment length lint and its baseline. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { isChecked, readBaseline, violations } from "./comments.js";

const CASES = [
    [
        "a two-line doc comment passes",
        "a.ts",
        "/**\n * One.\n * Two.\n */\nconst a = 1;",
        [],
    ],
    [
        "a three-line doc comment fails",
        "a.ts",
        "/**\n * One.\n * Two.\n * Three.\n */\nconst a = 1;",
        [3],
    ],
    [
        "a run of line comments counts as one",
        "a.js",
        "// One.\n// Two.\n// Three.\nf();",
        [3],
    ],
    [
        "code between line comments splits them",
        "a.js",
        "// One.\n// Two.\nf();\n// Three.\nf();",
        [],
    ],
    [
        "a blank line splits line comments",
        "a.js",
        "// One.\n// Two.\n\n// Three.\n// Four.\nf();",
        [],
    ],
    [
        "slashes inside strings are not comments",
        "a.js",
        'const u = "//a\\n//b\\n//c";',
        [],
    ],
    [
        "slashes inside a template are not comments",
        "a.ts",
        "const t = `\n// a\n// b\n// c\n`;",
        [],
    ],
    [
        "a regular expression is not a comment",
        "a.js",
        "const r = /\\/\\/x/;\n// One.",
        [],
    ],
    [
        "JSX comments count",
        "a.tsx",
        "const j = <div>{/* One.\n Two.\n Three. */}</div>;",
        [3],
    ],
    [
        "type tags do not count",
        "a.js",
        "/**\n * @typedef {object} A\n * @property {string} b\n * @property {number} c\n * Prose.\n */",
        [],
    ],
    [
        "prose after a type tag counts",
        "a.js",
        "/**\n * @param {string} a\n *   One.\n *   Two.\n *   Three.\n */",
        [3],
    ],
    [
        "a biome-ignore reason does not count",
        "a.ts",
        "// biome-ignore lint/x: one\n// two\n// three\nf();",
        [],
    ],
    [
        "a license notice does not count",
        "a.ts",
        "/*\n * Derived from X.\n *\n * Copyright X. Licensed under the Apache License, Version 2.0.\n * More terms.\n */",
        [],
    ],
    [
        "an MIT notice does not count",
        "a.js",
        "/*\n * Copyright X.\n *\n * Permission is hereby granted, free of charge,\n * to any person.\n */",
        [],
    ],
    [
        "a CSS block counts",
        "a.css",
        "/* One.\n   Two.\n   Three. */\na {}",
        [3],
    ],
    [
        "a comment opener inside a CSS string is not a comment",
        "a.css",
        'a { content: "/* x"; }\n/* One. */',
        [],
    ],
    [
        "YAML comments run together",
        "a.yml",
        "# One.\n# Two.\n# Three.\nkey: 1",
        [3],
    ],
    [
        "a shebang is not a comment",
        "a.sh",
        "#!/bin/bash\n# One.\n# Two.\necho",
        [],
    ],
];

for (const [name, path, source, expected] of CASES) {
    test(name, () => {
        assert.deepEqual(
            violations(source, path).map(({ lines }) => lines),
            expected,
            `${path}: ${JSON.stringify(source)}`,
        );
    });
}

test("a violation reports the line the comment starts on", () => {
    assert.deepEqual(violations("f();\n\n// a\n// b\n// c\n", "a.js"), [
        { line: 3, lines: 3 },
    ]);
});

test("fixtures, the generated parser and the lockfile are not checked", () => {
    for (const path of [
        "test/__fixtures__/x.js",
        "scripts/mermaid/parser.js",
        "pnpm-lock.yaml",
        "README.md",
    ]) {
        assert.equal(isChecked(path), false, path);
    }
    assert.equal(isChecked("src/main.ts"), true);
});

test("the baseline reads one path and count per line", () => {
    assert.deepEqual(
        [...readBaseline("a.js 2\nb.ts 1\n")],
        [
            ["a.js", 2],
            ["b.ts", 1],
        ],
    );
});
