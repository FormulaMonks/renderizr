/**
 * Warns the author of sibling slug collisions in a toast (ADR 30). A built
 * site never warns.
 */

import {
    type DocumentedWorkspace,
    slugCollisions,
    slugCollisionWarning,
} from "../model/documentation";
import { showNotice } from "./toast";

/** Tells once per distinct set of collisions. */
export function createSlugCollisionWarner(
    notify: (text: string) => void = showNotice,
) {
    let told: string | null = null;
    return (workspace: DocumentedWorkspace) => {
        const warning = slugCollisionWarning(slugCollisions(workspace));
        if (warning && warning !== told) notify(warning);
        told = warning;
    };
}
