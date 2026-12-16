/**
 * The page theme, apart from the diagrams' own (`current-view.ts`). It mirrors
 * onto `<html data-theme>` so CSS never branches on `prefers-color-scheme`.
 */

import { readSetting, writeSetting } from "../storage";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "renderizr:theme";

const MODES: ThemeMode[] = ["system", "light", "dark"];

const listeners = new Set<(resolved: ResolvedTheme, mode: ThemeMode) => void>();

const darkQuery = () => window.matchMedia("(prefers-color-scheme: dark)");

function readStoredMode(): ThemeMode {
    const stored = readSetting(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
        return stored;
    }

    return "system";
}

let mode: ThemeMode = readStoredMode();

export function getMode(): ThemeMode {
    return mode;
}

export function getResolvedTheme(): ResolvedTheme {
    if (mode !== "system") return mode;
    return darkQuery().matches ? "dark" : "light";
}

function apply() {
    const resolved = getResolvedTheme();
    const root = document.documentElement;

    root.dataset.theme = resolved;
    root.dataset.themeMode = mode;

    for (const listener of listeners) listener(resolved, mode);
}

export function setMode(next: ThemeMode): void {
    mode = next;
    writeSetting(THEME_STORAGE_KEY, next);
    apply();
}

/** Cycles system -> light -> dark -> system. */
export function cycleMode(): ThemeMode {
    const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
    setMode(next);
    return next;
}

export function onThemeChange(
    listener: (resolved: ResolvedTheme, mode: ThemeMode) => void,
): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

let initialized = false;

export function initTheme(): void {
    if (initialized) return;
    initialized = true;

    darkQuery().addEventListener("change", () => {
        // Only the "system" mode tracks the OS preference.
        if (mode === "system") apply();
    });

    apply();
}
