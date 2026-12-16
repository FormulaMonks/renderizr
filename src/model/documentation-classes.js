/**
 * The stable class names the build writes into rendered documentation, which
 * module CSS targets through `:global()` (ADR 31).
 */

/** The `rz-` prefix keeps clear of an author's own classes. */
export const CLASSES = Object.freeze({
    tableWrap: "rz-table",
    alert: "rz-alert",
    alertTitle: "rz-alert-title",
    alertNote: "rz-alert-note",
    alertTip: "rz-alert-tip",
    alertImportant: "rz-alert-important",
    alertWarning: "rz-alert-warning",
    alertCaution: "rz-alert-caution",
    unresolvedLink: "rz-unresolved-link",
    mathDisplay: "rz-math-display",
    collapsed: "rz-collapsed",
    collapsedSummary: "rz-collapsed-summary",
    taskList: "rz-task-list",
    taskListItem: "rz-task-list-item",
    taskListCheckbox: "rz-task-list-checkbox",
    /** AsciiDoc's `menu:File[Save]`. */
    menu: "rz-menu",
    schemeLight: "rz-scheme-light",
    schemeDark: "rz-scheme-dark",
    footnotes: "rz-footnotes",
    footnoteRef: "rz-footnote-ref",
    footnoteBackref: "rz-footnote-backref",
    diagramCard: "rz-diagram-card",
    diagramCardIcon: "rz-diagram-card-icon",
    diagramCardText: "rz-diagram-card-text",
    diagramCardType: "rz-diagram-card-type",
    diagramCardTitle: "rz-diagram-card-title",
    diagramCardOpen: "rz-diagram-card-open",
    /** In a diagram card's place when there is no diagram to open. */
    diagramNote: "rz-diagram-note",
    diagramNoteSource: "rz-diagram-note-source",
});
