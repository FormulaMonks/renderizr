/**
 * ANSI styles for what edit mode prints, plain off a terminal. `NO_COLOR` and
 * `TERM=dumb` turn them off; `FORCE_COLOR` forces them unless it is `0`.
 */

const CODES = {
    bold: [1, 22],
    dim: [2, 22],
    underline: [4, 24],
    red: [31, 39],
    green: [32, 39],
    yellow: [33, 39],
    cyan: [36, 39],
};

export function takesColor(stream = process.stdout, env = process.env) {
    if (env.FORCE_COLOR !== undefined) return env.FORCE_COLOR !== "0";
    if (env.NO_COLOR) return false;
    return Boolean(stream.isTTY) && env.TERM !== "dumb";
}

/**
 * @returns {Record<keyof typeof CODES, (text: string) => string>}
 */
export function styles(stream = process.stdout, env = process.env) {
    const on = takesColor(stream, env);
    return Object.fromEntries(
        Object.entries(CODES).map(([name, [open, close]]) => [
            name,
            (text) => (on ? `\x1b[${open}m${text}\x1b[${close}m` : text),
        ]),
    );
}
