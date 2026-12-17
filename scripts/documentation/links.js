/**
 * The link resolver (ADR 31): a relative link between the author's files opens
 * the page that shows that document, and headings take GitHub's ids.
 */

import {
    scopedId,
    searchOf,
    sectionId,
} from "../../src/model/documentation-scopes.js";
import { decodeAddress, HAS_SCHEME } from "./addresses.js";

/**
 * `null` marks a document outside the workspace, `undefined` a link left alone.
 *
 * @typedef {string | null | undefined} ResolvedLink
 * @typedef {(href: string) => ResolvedLink} LinkResolver
 * @typedef {"docs" | "decisions"} LinkContext Where the link sits, which
 *   decides how a bare `0003-foo.md` is read.
 */

const DOCUMENT_FILE = /\.(md|markdown|adoc|asciidoc)$/i;
const DECISION_FILE = /^(\d+)[-_. ]/;
const DECISIONS_DIRECTORY = /^(decisions?|adrs?)$/i;

/**
 * `github-slugger`'s rule, so links written for GitHub (`#customs--terms`) land
 * here. GitHub neither trims nor collapses hyphens: `A & B` is `a--b`.
 *
 * @param {string} text
 * @returns {string}
 */
export const githubSlug = (text) =>
    text
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
        .replace(/ /g, "-");

/**
 * Every section and decision lives behind a hash router, so a relative link
 * left as written leads nowhere. An element's own documents come first.
 *
 * @param {{ docs?: { page: string, sections: object[], scopes?: object[] } | null, decisions?: { page: string, decisions: object[], scopes?: object[] } | null }} options
 * @returns {(context: LinkContext, scope?: string) => LinkResolver}
 */
export function createLinkResolver({ docs, decisions }) {
    const sectionsIn = (path, list) =>
        new Map(
            list.map((section) => [
                ((section.filename ?? "").split("/").pop() ?? "").toLowerCase(),
                scopedId(path, sectionId(section)),
            ]),
        );
    const sections = sectionsIn("", docs?.sections ?? []);
    const scopeSections = new Map(
        (docs?.scopes ?? [])
            .filter((scope) => scope.path)
            .map((scope) => [
                scope.path,
                sectionsIn(scope.path, scope.sections),
            ]),
    );
    const decisionsIn = (path, list) =>
        new Map(
            list.map((decision) => [
                Number(decision.id),
                scopedId(path, decision.id),
            ]),
        );
    const decisionIds = decisionsIn("", decisions?.decisions ?? []);
    const scopeDecisions = new Map(
        (decisions?.scopes ?? [])
            .filter((scope) => scope.path)
            .map((scope) => [
                scope.path,
                decisionsIn(scope.path, scope.decisions),
            ]),
    );

    const route = (search) => `#/?${searchOf(search)}`;

    return (context, scope) => (href) => {
        if (!href || href.startsWith("#") || href.startsWith("/")) return;
        if (HAS_SCHEME.test(href)) return;

        const hashAt = href.indexOf("#");
        const path = (hashAt >= 0 ? href.slice(0, hashAt) : href).split("?")[0];
        const fragment =
            hashAt >= 0 ? decodeAddress(href.slice(hashAt + 1)) : "";

        // An image or a CSV next to the markdown is not ours to reroute.
        if (!DOCUMENT_FILE.test(path)) return;

        const segments = decodeAddress(path).split("/").filter(Boolean);
        const name = (segments.pop() ?? "").toLowerCase();

        const section =
            docs &&
            (scopeSections.get(scope ?? "")?.get(name) ?? sections.get(name));
        if (docs && section) {
            return route({
                page: docs.page,
                section,
                ...(fragment ? { subsection: fragment } : {}),
            });
        }

        // `0003-foo.md` is a decision when it sits in a decisions directory,
        // or next to the decision linking to it.
        const number = name.match(DECISION_FILE)?.[1];
        const inDecisions =
            segments.some((segment) => DECISIONS_DIRECTORY.test(segment)) ||
            (context === "decisions" && !segments.length);
        const decision =
            number !== undefined && inDecisions
                ? (scopeDecisions.get(scope ?? "")?.get(Number(number)) ??
                  decisionIds.get(Number(number)))
                : undefined;

        if (decisions && decision !== undefined) {
            return route({ page: decisions.page, adr: decision });
        }

        return null;
    };
}
