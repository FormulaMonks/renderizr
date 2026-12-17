/**
 * `renderizr export`: every view of a workspace, exported in Node with no
 * browser (ADR 32). `scripts/main.js` imports it only for the subcommand.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { exportFileName } from "../../src/components/export-name.js";
import { loadFont } from "../assets.js";
import { chooseBranding } from "../branding.js";
import { version } from "../config.js";
import { loadExportEngine } from "./engine.js";
import { rasterize } from "./raster.js";
import { exportText, glyphCoverage } from "./text.js";
import {
    drawnText,
    familyWarning,
    glyphWarning,
    offlineError,
    prose,
    unloadableFamilies,
} from "./warnings.js";
import { exportUsage } from "../cli.js";
import { setMemberOf } from "../plugins.js";
import { loadSet, writeSetMessages } from "../workspace-set.js";

/* -------------------------------------------------------------------- font */

/**
 * Arimo shares Arial's widths, and Arial Helvetica's, so it measures the
 * fallback stack alike on every machine.
 */
export const STAND_IN_FAMILY = "Arimo";

/** Picks as the build brands; without a font, Arimo stands in (`standIn`). */
export function exportFont({
    flags,
    workspace,
    source,
    landscape = null,
    cwd,
}) {
    const chosen = chooseBranding({ flags, workspace, source, landscape, cwd });
    const { primaryColor } = chosen;
    if (chosen.font) return { font: chosen.font, standIn: false, primaryColor };
    return {
        font: {
            family: STAND_IN_FAMILY,
            weights: flags.fontWeights,
            subsets: flags.fontSubsets,
            italic: flags.fontItalic,
        },
        standIn: true,
        primaryColor,
    };
}

function typesetFor(fonts, { font, standIn }, cwd) {
    const key = JSON.stringify({ font, standIn });
    if (!fonts.has(key)) {
        fonts.set(
            key,
            loadFont(font, { cwd, announce: !standIn }).then(
                async (loaded) => ({
                    loaded,
                    text: await exportText(loaded, { standIn }),
                    missingGlyphsIn: await glyphCoverage(loaded.faces),
                }),
                (error) => {
                    throw offlineError(font, error, { standIn }) ?? error;
                },
            ),
        );
    }
    return fonts.get(key);
}

/* -------------------------------------------------------------------- jobs */

/** `runExport` skips a perspective job whose view carries none of it. */
export const exportJobs = (
    views,
    { schemes = ["light"], views: keys = null, perspectives = [] } = {},
) =>
    views
        .filter((view) => !keys || keys.includes(view.key))
        .flatMap((view) =>
            [null, ...perspectives].flatMap((perspective) =>
                schemes.map((scheme) => ({
                    key: view.key,
                    scheme,
                    perspective,
                })),
            ),
        );

function setMembers(set) {
    const workspaces = set.workspaces.map((member) =>
        setMemberOf({ ...member, payload: { workspace: member.workspace } }),
    );
    const links = (member) => ({
        workspaces,
        crossings: member.crossings ?? [],
    });
    return [
        { ...set.landscape, links: links(set.landscape), landscape: null },
        ...set.workspaces.map((member) => ({
            ...member,
            links: links(member),
            landscape: set.landscape,
        })),
    ];
}

function unknownViews(engine, members, keys) {
    const known = new Set(
        members.flatMap(({ model }) =>
            engine.exportableViews(model).map(({ key }) => key),
        ),
    );
    return (keys ?? []).filter((key) => !known.has(key));
}

/* ----------------------------------------------------------------- writers */

export const WRITERS = {
    svg: ({ exported }) => exported.svg,
    png: ({
        exported: { svg, width, height },
        loaded,
        engine,
        missingGlyphs,
    }) =>
        rasterize(svg, engine.pngSize(width, height), {
            family: loaded.family,
            files: loaded.faces.map((face) => face.file),
            systemFonts: missingGlyphs,
        }),
};

/* --------------------------------------------------------------------- run */

async function writeFiles(run, member, job, result, missingGlyphs) {
    for (const format of run.options.formats) {
        const name = exportFileName({
            workspace: member.workspace.name ?? "",
            view: job.key,
            perspective: result.perspective,
            step: null,
            scheme: job.scheme,
            format,
        });
        const contents = await WRITERS[format]({
            exported: result.exported,
            loaded: member.typeset.loaded,
            engine: run.engine,
            missingGlyphs,
        });
        await writeFile(join(run.outDir, name), contents);
        run.stdout.write(`Wrote ${join(run.options.out, name)}\n`);
    }
}

async function exportViewJobs(run, member, key, jobs) {
    const { workspace, model, standIn } = member;
    const { loaded, text, missingGlyphsIn } = member.typeset;
    const label = run.inSet ? `${key} (${workspace.name})` : key;
    const missing = new Set();
    const families = new Set();
    let failed = 0;
    for (const job of jobs) {
        try {
            const result = run.engine.exportView(model, workspace, key, {
                scheme: job.scheme,
                perspective: job.perspective,
                text,
                built: run.now.toISOString(),
                version,
            });
            if (result.kind !== "svg") {
                run.stderr.write(
                    `Skipped ${label}: ${result.kind === "image" ? "an image view has no export" : result.message}\n`,
                );
                break;
            }
            // The plain export already shows a view without the perspective.
            if (job.perspective !== null && result.perspective === null)
                continue;
            const { svg } = result.exported;
            const missingInJob = missingGlyphsIn(drawnText(svg));
            for (const character of missingInJob) missing.add(character);
            const unloadable = unloadableFamilies(svg, {
                family: loaded.family,
                standIn,
            });
            for (const name of unloadable) families.add(name);
            await writeFiles(run, member, job, result, missingInJob.length > 0);
        } catch (error) {
            failed++;
            run.stderr.write(`Failed ${label}: ${error.message}\n`);
        }
    }
    const warned = {
        view: key,
        workspace: workspace.name,
        family: loaded.family,
    };
    if (families.size)
        run.stderr.write(
            `${familyWarning({ ...warned, families: [...families] })}\n`,
        );
    if (missing.size)
        run.stderr.write(
            `${glyphWarning({ ...warned, missing: [...missing], ranges: loaded.ranges ?? {}, subsets: member.font.subsets })}\n`,
        );
    return failed;
}

/**
 * Resolves with the exit status; an unknown view key writes nothing. `now`
 * is the date the title block falls back to.
 */
export async function runExport(
    options,
    {
        cwd = process.cwd(),
        stdout = process.stdout,
        stderr = process.stderr,
        now = new Date(),
    } = {},
) {
    const set = await loadSet(options.workspaces, { cwd, output: stderr });
    writeSetMessages(set, stderr);

    const engine = await loadExportEngine();
    const members = setMembers(set).map((member) => ({
        ...member,
        model: new engine.WorkspaceModel(member.workspace, member.links),
    }));

    const unknown = unknownViews(engine, members, options.views);
    if (unknown.length) {
        stderr.write(
            `No workspace has the view${unknown.length > 1 ? "s" : ""} ${prose(unknown)}.\n\n`,
        );
        exportUsage(stderr);
        return 1;
    }

    const outDir = resolve(cwd, options.out);
    await mkdir(outDir, { recursive: true });
    const run = {
        engine,
        options,
        outDir,
        now,
        stdout,
        stderr,
        // In a set, a view key may repeat.
        inSet: members.length > 1,
    };
    const fonts = new Map();

    let failed = 0;
    for (const member of members) {
        const { font, standIn, primaryColor } = exportFont({
            flags: options.branding,
            workspace: member.workspace,
            source: member.source,
            landscape: member.landscape,
            cwd,
        });
        const typeset = await typesetFor(fonts, { font, standIn }, cwd);
        engine.setMermaidPrimaryColor(primaryColor);
        const jobs = Map.groupBy(
            exportJobs(engine.exportableViews(member.model), options),
            (job) => job.key,
        );
        for (const [key, viewJobs] of jobs)
            failed += await exportViewJobs(
                run,
                { ...member, font, standIn, typeset },
                key,
                viewJobs,
            );
    }
    return failed ? 1 : 0;
}
