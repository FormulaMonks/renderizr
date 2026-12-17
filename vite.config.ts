import { defineConfig } from "vite";
// @ts-expect-error — plain ESM shared with scripts/main.js
import { colorError } from "./scripts/branding.js";
// @ts-expect-error — plain ESM shared with scripts/main.js
import { createConfig } from "./scripts/config.js";
// @ts-expect-error — plain ESM shared with scripts/main.js
import { devArgs, devSet } from "./scripts/dev-set.js";
// @ts-expect-error — plain ESM shared with scripts/main.js
import { UNNAMED_WORKSPACE } from "./scripts/plugins.js";

/** Whatever this repository documents about itself. */
const DEFAULT_WORKSPACE = "architecture/workspace.json";

/**
 * Dev-server entry only. Production builds go through `scripts/main.js`, and
 * both share `scripts/config.js`.
 */
export default async () => {
    const { positionals, flags, singleFile } = devArgs(process.argv.slice(2));

    // The build refuses the same flag with its usage.
    const wrongColor = colorError(flags.primaryColor);
    if (wrongColor) throw new Error(wrongColor);

    // With no workspace, `pnpm dev` falls back to this repository's own.
    const dev = await devSet({
        positionals:
            positionals.length > 0
                ? positionals
                : [process.env.RENDERIZR_WORKSPACE ?? DEFAULT_WORKSPACE],
        flags,
        singleFile,
    });
    const { workspace, branding } = dev.landscape;

    process.env.VITE_WORKSPACE_NAME = workspace.name ?? UNNAMED_WORKSPACE;

    return defineConfig(
        createConfig({
            workspace,
            branding,
            devSet: dev.plugins,
            output: singleFile ? "single-file" : "site",
            mode: "serve",
        }),
    );
};
