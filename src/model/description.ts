/** Splits a view's description from the author Structurizr appends to it. */

export type SplitDescription = { description: string; author?: string };

const AUTHOR_MARKER = "Author: ";

export function splitAuthor(stored: string): SplitDescription {
    const [description, author] = stored.split(AUTHOR_MARKER);
    return { description: description.trim(), author: author?.trim() };
}
