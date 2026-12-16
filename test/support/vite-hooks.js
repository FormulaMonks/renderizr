/**
 * Module hooks that let `node --test` import `src/*.ts` with Vite's Oxc transform, extensionless
 * imports, `?raw`, `?inline` and CSS modules, whose class names come back as written.
 */

import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { transformWithOxc } from "vite";

const CSS_PREFIX = "renderizr-css:";
const RAW_PREFIX = "renderizr-raw:";

const isRelative = (specifier) => /^\.{1,2}\//.test(specifier);

/** Anything but a bare package. */
const isPath = (specifier) =>
    isRelative(specifier) ||
    specifier.startsWith("/") ||
    specifier.startsWith("file:");

/** A directory is no match, so a barrel import reaches its `index.ts`, as under Vite. */
function resolveTs(specifier, parentURL) {
    for (const candidate of [
        specifier,
        `${specifier}.ts`,
        `${specifier}/index.ts`,
    ]) {
        const url = new URL(candidate, parentURL);
        if (statSync(fileURLToPath(url), { throwIfNoEntry: false })?.isFile())
            return url.href;
    }
    return null;
}

export async function resolve(specifier, context, next) {
    const parentURL = context.parentURL ?? import.meta.url;

    if (specifier.endsWith(".css") && isPath(specifier)) {
        return {
            url: CSS_PREFIX + new URL(specifier, parentURL).href,
            format: "module",
            shortCircuit: true,
        };
    }

    if (/\?(raw|inline)\b/.test(specifier)) {
        const [path] = specifier.split("?");
        const url = isPath(path)
            ? new URL(path, parentURL).href
            : pathToFileURL(createRequire(parentURL).resolve(path)).href;
        return {
            url: RAW_PREFIX + url,
            format: "module",
            shortCircuit: true,
        };
    }

    if (isPath(specifier)) {
        const url = resolveTs(specifier, parentURL);
        if (url?.endsWith(".ts")) {
            return { url, format: "module", shortCircuit: true };
        }
    }

    try {
        return await next(specifier, context);
    } catch (error) {
        // Vite resolves extensionless deep imports such as `history/hash`
        // and Node does not.
        if (
            error?.code !== "ERR_MODULE_NOT_FOUND" ||
            /\.[a-z]+$/.test(specifier)
        ) {
            throw error;
        }
        return next(`${specifier}.js`, context);
    }
}

export async function load(url, context, next) {
    if (url.startsWith(CSS_PREFIX)) {
        return {
            format: "module",
            shortCircuit: true,
            source:
                "export default new Proxy({}, {" +
                "  get: (_, key) => (typeof key === 'string' ? key : undefined)," +
                "});",
        };
    }

    if (url.startsWith(RAW_PREFIX)) {
        const path = fileURLToPath(url.slice(RAW_PREFIX.length));
        const text = readFileSync(path, "utf-8");
        return {
            format: "module",
            shortCircuit: true,
            source: `export default ${JSON.stringify(text)};`,
        };
    }

    if (url.endsWith(".ts")) {
        const path = fileURLToPath(url);
        // Lets coverage report TypeScript line numbers.
        const { code, map } = await transformWithOxc(
            readFileSync(path, "utf-8"),
            path,
            { lang: "ts", target: "esnext", sourcemap: true },
        );
        const inlineMap = Buffer.from(JSON.stringify(map)).toString("base64");
        return {
            format: "module",
            shortCircuit: true,
            source: `${code}\n//# sourceMappingURL=data:application/json;base64,${inlineMap}\n`,
        };
    }

    return next(url, context);
}
