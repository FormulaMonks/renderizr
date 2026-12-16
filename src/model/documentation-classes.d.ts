/** The types of `documentation-classes.js`, for the page's TypeScript. */

type ClassRole =
    | "tableWrap"
    | "alert"
    | "alertTitle"
    | "alertNote"
    | "alertTip"
    | "alertImportant"
    | "alertWarning"
    | "alertCaution"
    | "unresolvedLink"
    | "mathDisplay"
    | "collapsed"
    | "collapsedSummary"
    | "taskList"
    | "taskListItem"
    | "taskListCheckbox"
    | "menu"
    | "schemeLight"
    | "schemeDark"
    | "footnotes"
    | "footnoteRef"
    | "footnoteBackref"
    | "diagramCard"
    | "diagramCardIcon"
    | "diagramCardText"
    | "diagramCardType"
    | "diagramCardTitle"
    | "diagramCardOpen"
    | "diagramNote"
    | "diagramNoteSource";

export declare const CLASSES: Readonly<Record<ClassRole, string>>;
