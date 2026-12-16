/** The types of `view-titles.js`, for the page's TypeScript. */

import type { ModelElement, ModelView } from "./types";

export type TitleLookups = {
    element: (id: string | undefined) => ModelElement | undefined;
    view: (key: string | undefined) => ModelView | undefined;
    enterprise?: { name: string } | undefined;
};

export declare function viewTitle(
    view: ModelView,
    lookups: TitleLookups,
): string;

export declare function defaultViewName(
    view: ModelView,
    lookups: TitleLookups,
): string;
