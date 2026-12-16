/*
 * Portions derived from Structurizr
 * (https://github.com/structurizr/structurizr), file
 * structurizr-application/src/main/resources/static/static/js/structurizr-diagram.js
 * (includeElementOnDiagram, includeRelationshipOnDiagram, includeOnDiagram).
 *
 * Copyright Structurizr. Licensed under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 *
 * Modified by Renderizr: ported to typed TypeScript as pure predicates over
 * the model, with the element's tags trimmed as well as the filter's, and the
 * check for a filtered view whose base is filtered added (spec 12, 13).
 */

/** Filtered views' tag filters, and why a view cannot be drawn. */

import { findOrderError } from "./animation";
import type { ModelElement, ModelRelationship, ModelView } from "./types";
import type { WorkspaceModel } from "./workspace";

export type ViewFilter = {
    baseViewKey: string;
    mode: "Include" | "Exclude";
    tags: string[];
};

export function filterOf(view: ModelView): ViewFilter {
    return {
        baseViewKey: view.baseViewKey ?? "",
        mode: view.mode === "Include" ? "Include" : "Exclude",
        tags: Array.isArray(view.tags) ? view.tags : [],
    };
}

/** Both sides compare trimmed (spec 12). */
function passes(filter: ViewFilter, tags: string[]): boolean {
    const carried = new Set(tags.map((tag) => tag.trim()));
    const matches = filter.tags.some((tag) => carried.has(tag.trim()));
    return filter.mode === "Include" ? matches : !matches;
}

export const elementPasses = (
    model: WorkspaceModel,
    filter: ViewFilter,
    element: ModelElement,
) => passes(filter, model.getAllTagsForElement(element));

export const relationshipPasses = (
    model: WorkspaceModel,
    filter: ViewFilter,
    relationship: ModelRelationship,
) => passes(filter, model.getAllTagsForRelationship(relationship));

/**
 * The build's `validateWorkspace` (`scripts/assets.js`) checks the same, with
 * the same messages (spec 13).
 */
export function findViewError(
    model: WorkspaceModel,
    key: string,
): string | undefined {
    const view = model.findViewByKey(key);
    if (!view) return undefined;
    // Matches what the build printed (`scripts/mermaid/warnings.js`).
    if (view.type === "Mermaid" && view.mermaid?.error) {
        return `Mermaid diagram "${view.key}": ${view.mermaid.error}.`;
    }
    if (view.type !== "Filtered") return findOrderError(model, view);
    const base = model.findViewByKey(view.baseViewKey);
    if (!base) return undefined;
    if (base.type === "Filtered") {
        return `Filtered view "${view.key}" has filtered view "${base.key}" as its base; the base of a filtered view must not be filtered.`;
    }
    return findOrderError(model, base);
}
