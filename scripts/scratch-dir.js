/**
 * Temporary folders that outlive the function that made them but not the
 * process, such as a font's static faces or the bundled export engine.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function scratchDir(prefix) {
    const dir = mkdtempSync(join(tmpdir(), prefix));
    process.once("exit", () => rmSync(dir, { recursive: true, force: true }));
    return dir;
}
