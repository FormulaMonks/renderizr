#! /usr/bin/env node

/**
 * The `renderizr` bin: checks Node against the floor (ADR 27), then loads the
 * CLI through `import()`, since static imports would load before the check.
 */

import { meetsNodeFloor, nodeRefusal } from "./node-version.js";

if (!meetsNodeFloor(process.versions.node)) {
    process.stderr.write(nodeRefusal(process.version));
    process.exit(1);
}

await import("./main.js");
