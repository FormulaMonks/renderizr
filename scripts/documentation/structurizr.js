/**
 * Renderizr's own highlight.js grammar for Structurizr DSL (`structurizr`), in the
 * token classes `markdown-renderer.module.css` already colors, so it adds no CSS.
 */

const DIRECTIVES = [
    "!adrs",
    "!components",
    "!const",
    "!constant",
    "!decisions",
    "!docs",
    "!element",
    "!elements",
    "!extend",
    "!identifiers",
    "!impliedrelationships",
    "!include",
    "!plugin",
    "!ref",
    "!relationship",
    "!relationships",
    "!script",
    "!var",
];

const BLOCKS = [
    "workspace",
    "model",
    "archetypes",
    "group",
    "deploymentenvironment",
    "views",
    "styles",
    "configuration",
    "properties",
    "perspectives",
    "animation",
    "branding",
    "terminology",
    "users",
    "light",
    "dark",
];

const TYPES = [
    "person",
    "softwaresystem",
    "container",
    "component",
    "deploymentgroup",
    "deploymentnode",
    "infrastructurenode",
    "softwaresysteminstance",
    "containerinstance",
    "element",
    "relationship",
    "systemlandscape",
    "systemcontext",
    "filtered",
    "dynamic",
    "deployment",
    "custom",
    "image",
];

const STATEMENTS = [
    "include",
    "exclude",
    "autolayout",
    "default",
    "title",
    "name",
    "description",
    "technology",
    "tag",
    "tags",
    "url",
    "instances",
    "instanceof",
    "healthcheck",
    "theme",
    "themes",
    "scope",
    "visibility",
    "logo",
    "font",
    "plantuml",
    "mermaid",
    "kroki",
    // style properties
    "shape",
    "icon",
    "iconposition",
    "width",
    "height",
    "background",
    "color",
    "colour",
    "stroke",
    "strokewidth",
    "fontsize",
    "border",
    "opacity",
    "metadata",
    "thickness",
    "dashed",
    "style",
    "linestyle",
    "routing",
    "jump",
    "position",
];

const LITERALS = [
    "true",
    "false",
    // autoLayout directions
    "tb",
    "bt",
    "lr",
    "rl",
    // shapes
    "box",
    "roundedbox",
    "circle",
    "ellipse",
    "hexagon",
    "diamond",
    "cylinder",
    "bucket",
    "pipe",
    "robot",
    "folder",
    "webbrowser",
    "window",
    "terminal",
    "shell",
    "mobiledeviceportrait",
    "mobiledevicelandscape",
    // border, line style and routing
    "solid",
    "dashed",
    "dotted",
    "direct",
    "orthogonal",
    "curved",
    // !identifiers and configuration scope
    "flat",
    "hierarchical",
    "landscape",
    "none",
];

/**
 * @param {import("highlight.js").HLJSApi} hljs
 * @returns {import("highlight.js").Language}
 */
export default function structurizr(hljs) {
    const SUBSTITUTION = {
        scope: "template-variable",
        begin: /\$\{/,
        end: /\}/,
    };

    return {
        name: "Structurizr DSL",
        case_insensitive: true,
        keywords: {
            $pattern: /!?[A-Za-z_][\w.-]*/,
            // Not `meta`: the page draws it in the comments' gray.
            keyword: [...DIRECTIVES, ...BLOCKS],
            type: TYPES,
            attr: STATEMENTS,
            literal: LITERALS,
        },
        contains: [
            // `//` after a scheme (`!include https://…`) stays part of the URL.
            hljs.COMMENT(/(?<![:\w])\/\//, /$/),
            hljs.C_BLOCK_COMMENT_MODE,
            // `#` starts a comment only as a line's first character; after a
            // keyword it starts a color.
            hljs.COMMENT(/(?<=^[ \t]*)#(?![0-9a-f]{3,8}\b)/, /$/),
            {
                scope: "string",
                begin: /"""/,
                end: /"""/,
                contains: [SUBSTITUTION],
            },
            {
                scope: "string",
                begin: /"/,
                end: /"/,
                illegal: /\n/,
                contains: [hljs.BACKSLASH_ESCAPE, SUBSTITUTION],
            },
            // `customer = person …`: the identifier the line assigns.
            {
                match: [/^[ \t]*/, /[A-Za-z_][\w.-]*/, /[ \t]*/, /=(?!=)/],
                scope: { 2: "title", 4: "operator" },
            },
            { scope: "operator", match: /->/ },
            { scope: "number", match: /#[0-9a-f]{3,8}\b/ },
            { scope: "number", match: /\b\d+(?:\.\d+)?\b/ },
        ],
    };
}
