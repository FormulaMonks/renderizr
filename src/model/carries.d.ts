/** The types of `carries.js`, for the page's TypeScript. */

export type DocumentList = "sections" | "decisions";

export declare const carries: (
    documentation:
        | { sections?: readonly unknown[]; decisions?: readonly unknown[] }
        | undefined,
    lists?: readonly DocumentList[],
) => boolean;

export declare function anyScopeCarries(
    workspace: object | undefined,
    lists?: readonly DocumentList[],
): boolean;
