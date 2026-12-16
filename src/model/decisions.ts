/**
 * Decision order, status and numbering, shared by the decisions page and the
 * decision graph so they never disagree.
 */

import type { Decision } from "../types/structurizr-documentation";
import {
    type DocumentationScope,
    scopedId,
    WORKSPACE_SCOPE,
} from "./documentation";

export type DecisionStatus = "draft" | "accepted" | "amended" | "superseded";

/** "Amended" still stands, though a later decision changed part of it. */
export const DECISION_STATUS: Record<string, DecisionStatus> = {
    draft: "draft",
    proposed: "draft",
    accepted: "accepted",
    amended: "amended",
    superseded: "superseded",
    rejected: "superseded",
    deprecated: "superseded",
};

export function decisionStatus(status = ""): DecisionStatus {
    return DECISION_STATUS[status.trim().toLowerCase()] ?? "draft";
}

export function decisionNumber(id: string): string {
    return /^\d+$/.test(id) ? id.padStart(4, "0") : id;
}

function takenAt(decision: Pick<Decision, "date">): number {
    const time = new Date(decision.date ?? "").getTime();
    return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/**
 * Newest first, then higher number; the address breaks ties so arrival order
 * never matters (an undated decision once compared as NaN).
 */
export function decisionOrder<D extends Decision>(decisions: D[]): D[] {
    const numberOf = (decision: D) =>
        (decision as Partial<ScopedDecision>).number ?? decision.id;
    return decisions.toSorted((a, b) => {
        const [newer, older] = [takenAt(b), takenAt(a)];
        if (newer !== older) return newer > older ? 1 : -1;
        return (
            numberOf(b).localeCompare(numberOf(a), "en", { numeric: true }) ||
            a.id.localeCompare(b.id, "en", { numeric: true })
        );
    });
}

/* ---------------------------------------------------- documentation scopes */

/**
 * `id` and its links' ids are addresses, so ids repeated across scopes stay
 * apart.
 */
export type ScopedDecision = Decision & {
    scope: DocumentationScope;
    /** The decision's own id. */
    number: string;
};

/** The workspace scope adds nothing, so its addresses stay as they were. */
export function decisionAddress(
    scope: Pick<DocumentationScope, "path">,
    id: string,
): string {
    return scopedId(scope.path, id);
}

export const FILTER_PARAM = "filter";

export const EVERY_SCOPE = "All documentation scopes";

export const scopeFilterOf = (scope: Pick<DocumentationScope, "path">) =>
    scope.path || WORKSPACE_SCOPE;

/** Links stay inside their scope, so the decision graph's lanes never cross. */
export function scopedDecisions(
    scopes: readonly DocumentationScope[],
): ScopedDecision[] {
    return decisionOrder(
        scopes.flatMap((scope) => {
            const ids = new Set(scope.decisions.map((d) => d.id));
            return scope.decisions.map(
                (decision): ScopedDecision => ({
                    ...decision,
                    id: decisionAddress(scope, decision.id),
                    number: decision.id,
                    scope,
                    links: (decision.links ?? [])
                        .filter((link) => ids.has(link.id))
                        .map((link) => ({
                            ...link,
                            id: decisionAddress(scope, link.id),
                        })),
                }),
            );
        }),
    );
}

/** A filter no scope answers to keeps every scope's decisions. */
export function filterByScope(
    decisions: readonly ScopedDecision[],
    filter: string | null,
): ScopedDecision[] {
    const kept = decisions.filter((d) => scopeFilterOf(d.scope) === filter);
    return filter && kept.length ? kept : [...decisions];
}

export const mixesScopes = (decisions: readonly ScopedDecision[]) =>
    new Set(decisions.map((d) => d.scope)).size > 1;

/** Golden-angle steps, so neighbors in the list never look alike. */
export function scopeHue(
    scopes: readonly DocumentationScope[],
    scope: DocumentationScope,
): number {
    return Math.round((210 + scopes.indexOf(scope) * 137.5) % 360);
}

export type ScopeFilterOption = {
    /** `""` for every scope. */
    value: string;
    label: string;
    /** Counts only ancestors that carry decisions. */
    depth: number;
};

export function scopeFilterOptions(
    scopes: readonly DocumentationScope[],
): ScopeFilterOption[] {
    const byPath = new Map(scopes.map((scope) => [scope.path, scope]));
    const parentOf = (scope: DocumentationScope) =>
        scope.parent === null ? undefined : byPath.get(scope.parent);
    const depthOf = (scope: DocumentationScope) => {
        let depth = 0;
        for (let above = parentOf(scope); above; above = parentOf(above))
            if (above.decisions.length) depth += 1;
        return depth;
    };
    return [
        { value: "", label: EVERY_SCOPE, depth: 0 },
        ...scopes
            .filter((scope) => scope.decisions.length)
            .map((scope) => ({
                value: scopeFilterOf(scope),
                label: `[${scope.type}] ${scope.name} (${scope.decisions.length})`,
                depth: depthOf(scope),
            })),
    ];
}
