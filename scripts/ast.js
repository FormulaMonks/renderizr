/** Walks Vite's `parseAst` tree for the steps that rewrite literals in a chunk. */

const NOT_A_CHILD = new Set(["type", "start", "end", "loc", "range", "parent"]);

/** Property names, module specifiers and import attributes are strings no call can replace. */
export function isValuePosition(node, parent) {
    if (!parent) return true;

    switch (parent.type) {
        case "Property":
        case "PropertyDefinition":
        case "MethodDefinition":
            return !(parent.key === node && !parent.computed);
        case "ImportDeclaration":
        case "ExportNamedDeclaration":
        case "ExportAllDeclaration":
            return parent.source !== node;
        case "ImportAttribute":
        case "ImportSpecifier":
        case "ExportSpecifier":
            return false;
        // Rewriting a directive would turn "use strict" into a no-op statement.
        case "ExpressionStatement":
            return parent.directive === undefined;
        default:
            return true;
    }
}

/** A `TemplateElement`'s tag, if any, is its grandparent. */
export function walk(node, parent, visit, grandparent = null) {
    if (!node || typeof node !== "object") return;

    if (Array.isArray(node)) {
        for (const child of node) walk(child, parent, visit, grandparent);
        return;
    }

    if (typeof node.type !== "string") return;
    visit(node, parent, grandparent);

    for (const key of Object.keys(node)) {
        if (NOT_A_CHILD.has(key)) continue;
        walk(node[key], node, visit, parent);
    }
}
