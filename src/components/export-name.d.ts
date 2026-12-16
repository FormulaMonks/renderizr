/** The types of `export-name.js`, which stays plain JavaScript for the CLI. */

import type { ColorScheme, ExportFormat } from "../engine/contract";

export type ExportedView = {
    /** A nameless workspace exports as "workspace". */
    workspace: string;
    view: string;
    perspective?: string | null;
    step?: number | null;
    /** Only dark shows in the name. */
    scheme?: ColorScheme;
    format: ExportFormat;
};

export declare function exportFileName(exported: ExportedView): string;
