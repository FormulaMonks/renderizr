import { error as servedError } from "virtual:renderizr/workspace";
import { type SetError, showSetError } from "./components/set-error";

/**
 * The page's side of `pnpm dev`'s set errors (spec 264). Builds compile it
 * out, and edit mode has its own in `pages/diagrams-edit.ts`.
 */

/** `scripts/dev-set.js` names it too. */
const SET_ERROR_EVENT = "renderizr:set-error";

let failure: SetError | null = null;

let canvas: HTMLElement | null = null;

export function followDevSet() {
    const hot = import.meta.hot;
    if (!hot || __RENDERIZR_EDIT_MODE__) return;
    failure = servedError as SetError | null;
    if (failure && !failure.blank) showSetError(failure, null);
    hot.on(SET_ERROR_EVENT, (error: SetError) => {
        failure = error;
        showSetError(error, canvas);
    });
}

export function showDevBlank(target: HTMLElement): boolean {
    if (!import.meta.hot || __RENDERIZR_EDIT_MODE__ || !failure?.blank)
        return false;
    canvas = target;
    showSetError(failure, target);
    return true;
}
