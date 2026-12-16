/** Summarizes a workspace JSON for the header and documentation pages. */

import type { WorkspaceSummary } from "../components/navigation";
import {
    type DocumentedWorkspace,
    documentationScopes,
} from "../model/documentation";

/**
 * `offers` covers every documentation scope, `documentation` only the
 * workspace's own.
 */
export function summarizeWorkspace(
    json: Record<string, unknown> & {
        documentation?: Partial<WorkspaceSummary["documentation"]>;
    },
): WorkspaceSummary {
    const documentation = json.documentation ?? {};
    const scopes = documentationScopes(json as DocumentedWorkspace);
    return {
        ...(json as unknown as WorkspaceSummary),
        name: typeof json.name === "string" ? json.name : "",
        description:
            typeof json.description === "string" ? json.description : "",
        lastModifiedDate:
            typeof json.lastModifiedDate === "string"
                ? json.lastModifiedDate
                : new Date().toISOString(),
        documentation: {
            sections: documentation.sections ?? [],
            decisions: documentation.decisions ?? [],
            images: documentation.images ?? [],
        },
        offers: {
            sections: scopes.some((scope) => scope.sections.length > 0),
            decisions: scopes.some((scope) => scope.decisions.length > 0),
        },
    };
}
