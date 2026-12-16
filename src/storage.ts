/**
 * Reader preferences in localStorage, which throws in the opaque-origin frame
 * a published artifact runs in; a lost setting must never break the page.
 */
export function readSetting(key: string): string | null {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

export function writeSetting(key: string, value: string): void {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        /* the setting does not persist */
    }
}
