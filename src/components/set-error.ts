/**
 * What the page says when `pnpm dev`'s set doesn't load (spec 264, _The
 * toast_). Only `pnpm dev` sends one (`scripts/dev-set.js`).
 */

import { showError, showErrorInPlace } from "./toast";

export type SetError = {
    message: string;
    /** `null` for a set error rather than a refused `workspace.dsl`. */
    source: string | null;
    blank: boolean;
};

const failedInput = ({ source }: SetError) => source ?? "The set";

export function showSetError(error: SetError, canvas: HTMLElement | null) {
    if (error.blank && canvas) {
        showErrorInPlace(
            canvas,
            `${failedInput(error)} didn't load, so there is nothing to draw yet. The page follows once you fix it.`,
            error.message,
        );
        return;
    }
    showError(
        `${failedInput(error)} didn't load. The page keeps the last set that did, and follows once you fix it.`,
        { detail: error.message },
    );
}
