/** The documentation of a workspace as the page receives it, rendered to HTML by the build (ADR 31). */

import { renderDocumentation } from "../../scripts/documentation/index.js";

/**
 * A copy, so a test's source constants stay source for the next test.
 *
 * @template W
 * @param {W} workspace
 * @returns {Promise<W>}
 */
export const rendered = (workspace) =>
    renderDocumentation(structuredClone(workspace));
