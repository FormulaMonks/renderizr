/**
 * Render a page in headless Chrome and hand back the DOM, console and screenshots it produced,
 * which catches a build that ships and renders a blank page.
 */

import { spawn } from "node:child_process";
import { accessSync, constants, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";

const CANDIDATES = [
    process.env.CHROME_PATH,
    process.env.CHROME_BIN,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
];

/** `RENDERIZR_NO_BROWSER=1` forces null, to exercise the skip path on a machine with a browser. */
export function findChrome() {
    if (process.env.RENDERIZR_NO_BROWSER) return null;

    for (const candidate of CANDIDATES) {
        if (!candidate) continue;
        try {
            accessSync(candidate, constants.X_OK);
            return candidate;
        } catch {
            /* try the next one */
        }
    }
    return null;
}

const FLAGS = [
    "--headless=new",
    // Headless defaults to 800x600, below the 900px breakpoint of the phone layout.
    "--window-size=1400,1000",
    "--disable-gpu",
    // The sandbox needs privileges a CI container usually lacks.
    "--no-sandbox",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-sync",
    "--disable-component-update",
    "--disable-default-apps",
    "--disable-extensions",
    "--disable-client-side-phishing-detection",
    "--metrics-recording-only",
    "--mute-audio",
    "--disable-features=Translate,MediaRouter,OptimizationHints",
    "--virtual-time-budget=8000",
    // The acceptance harness reads warnings from the `:CONSOLE` lines on stderr.
    "--enable-logging=stderr",
    "--v=0",
];

/** A pending request holds virtual time still, so every host but the loopback fails at once. */
const OFFLINE_FLAGS = [
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
];

/** Never throws: Chrome's helpers keep writing after it exits, so `rmSync` hits ENOTEMPTY on Linux. */
function removeProfile(profile) {
    try {
        rmSync(profile, {
            recursive: true,
            force: true,
            maxRetries: 10,
            retryDelay: 50,
        });
    } catch {
        // Left for the OS to reap.
    }
}

function runChrome(chrome, url, extra, { timeout, isDone }) {
    const profile = mkdtempSync(join(tmpdir(), "renderizr-chrome-"));

    return new Promise((resolve, reject) => {
        const child = spawn(
            chrome,
            [...FLAGS, ...extra, `--user-data-dir=${profile}`, url],
            { stdio: ["ignore", "pipe", "pipe"] },
        );

        let out = "";
        let err = "";
        let settled = false;

        const finish = (error, value) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            child.kill("SIGKILL");
            removeProfile(profile);
            if (error) reject(error);
            else resolve(value);
        };

        const timer = setTimeout(
            () =>
                finish(
                    new Error(
                        `headless Chrome did not finish ${url} within ${timeout}ms\n${err}`,
                    ),
                ),
            timeout,
        );

        child.stdout.on("data", (chunk) => {
            out += chunk;
            // Chrome does not reliably exit after printing.
            if (isDone(out, err)) finish(null, { out, err });
        });

        child.stderr.on("data", (chunk) => {
            err += chunk;
            if (isDone(out, err)) finish(null, { out, err });
        });

        child.on("error", finish);
        child.on("exit", (code) => {
            if (isDone(out, err)) finish(null, { out, err });
            else finish(new Error(`Chrome exited with ${code}\n${err}`));
        });
    });
}

const documentComplete = (out) => out.trimEnd().endsWith("</html>");

/** Chrome writes each as `[…:INFO:CONSOLE:12] "message", source: url (12)`, whatever its level. */
export function consoleMessages(stderr) {
    const messages = [];
    for (const match of stderr.matchAll(
        /:CONSOLE[:(]?\d*\)?\] "([\s\S]*?)", source: /g,
    )) {
        messages.push(match[1]);
    }
    return messages;
}

/**
 * `elapsed` comes from Node's clock, since virtual time fakes the page's, and includes
 * Chrome's start: take `launchCost` off it, and time one page at a time.
 */
export async function renderPage(
    chrome,
    url,
    { timeout = 120_000, offline = false, flags = [] } = {},
) {
    const launched = performance.now();
    const { out, err } = await runChrome(
        chrome,
        url,
        ["--dump-dom", ...(offline ? OFFLINE_FLAGS : []), ...flags],
        { timeout, isDone: documentComplete },
    );
    return {
        html: out,
        console: consoleMessages(err),
        elapsed: performance.now() - launched,
    };
}

const BLANK_PAGE = "data:text/html,<!doctype html><title>blank</title>";

/** The least of `runs`, since the first launch also pays for a cold disk cache. */
export async function launchCost(chrome, { runs = 3 } = {}) {
    let least = Number.POSITIVE_INFINITY;
    for (let run = 0; run < runs; run++) {
        const { elapsed } = await renderPage(chrome, BLANK_PAGE, {
            offline: true,
        });
        least = Math.min(least, elapsed);
    }
    return least;
}

export async function screenshot(
    chrome,
    url,
    path,
    { timeout = 60_000, offline = false, dark = false } = {},
) {
    const extra = [
        `--screenshot=${path}`,
        ...(offline ? OFFLINE_FLAGS : []),
        // The page follows the system's color scheme when no choice is saved.
        ...(dark ? ["--force-dark-mode"] : []),
    ];
    await runChrome(chrome, url, extra, {
        timeout,
        isDone: (out, err) => /bytes written to file/.test(`${out}${err}`),
    });
}

/** The DevTools protocol over `--remote-debugging-pipe`: NUL-separated JSON on fds 3 and 4. */
export async function openBrowser(chrome, { extraFlags = [] } = {}) {
    const profile = mkdtempSync(join(tmpdir(), "renderizr-chrome-"));
    const flags = FLAGS.filter(
        // Virtual time would run the page's timers ahead of the pointer.
        (flag) => !flag.startsWith("--virtual-time-budget"),
    );
    const child = spawn(
        chrome,
        [
            ...flags,
            ...extraFlags,
            "--remote-debugging-pipe",
            `--user-data-dir=${profile}`,
            "about:blank",
        ],
        { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
    );
    const [, , , toChrome, fromChrome] = child.stdio;

    let next = 0;
    let buffer = "";
    const pending = new Map();
    fromChrome.setEncoding("utf8");
    fromChrome.on("data", (chunk) => {
        buffer += chunk;
        for (let end = buffer.indexOf("\0"); end >= 0; ) {
            const message = JSON.parse(buffer.slice(0, end));
            buffer = buffer.slice(end + 1);
            end = buffer.indexOf("\0");
            const waiting = pending.get(message.id);
            if (!waiting) continue;
            pending.delete(message.id);
            if (message.error) waiting.reject(new Error(message.error.message));
            else waiting.resolve(message.result);
        }
    });
    // A pipe Chrome closes on exit fails with ECONNRESET or EPIPE; the
    // waiting calls fail with it, and nothing throws past the test.
    const fail = (error) => {
        for (const { reject } of pending.values()) reject(error);
        pending.clear();
    };
    toChrome.on("error", fail);
    fromChrome.on("error", fail);
    child.once("exit", () => fail(new Error("Chrome exited")));
    const send = (method, params = {}, sessionId = undefined) =>
        new Promise((resolve, reject) => {
            const id = ++next;
            pending.set(id, { resolve, reject });
            toChrome.write(
                `${JSON.stringify({ id, method, params, sessionId })}\0`,
            );
        });

    return {
        async open(url) {
            const { targetId } = await send("Target.createTarget", { url });
            const { sessionId } = await send("Target.attachToTarget", {
                targetId,
                flatten: true,
            });
            const call = (method, params) => send(method, params, sessionId);
            const evaluate = async (expression) => {
                const { result, exceptionDetails } = await call(
                    "Runtime.evaluate",
                    { expression, awaitPromise: true, returnByValue: true },
                );
                if (exceptionDetails)
                    throw new Error(
                        exceptionDetails.exception?.description ??
                            exceptionDetails.text,
                    );
                return result.value;
            };
            return {
                evaluate,
                async waitFor(expression, timeout = 30_000) {
                    const until = Date.now() + timeout;
                    while (Date.now() < until) {
                        // A call sent while the tab navigates may never be
                        // answered, so each try gives up after a second.
                        const value = await Promise.race([
                            evaluate(expression).catch(() => null),
                            new Promise((done) =>
                                setTimeout(() => done(null), 1000),
                            ),
                        ]);
                        if (value) return value;
                        await new Promise((done) => setTimeout(done, 100));
                    }
                    throw new Error(`The page never got to ${expression}`);
                },
                /** Wait until the canvas holds still for two frames, so a gesture lands where it was measured. */
                async settle(timeout = 30_000) {
                    await call("Page.bringToFront");
                    return this.waitFor(
                        `new Promise((done) => {
                            const read = () => {
                                const canvas = document.querySelector('[data-ready="true"]');
                                const viewport = canvas?.querySelector(".react-flow__viewport");
                                if (!viewport) return null;
                                const r = canvas.getBoundingClientRect();
                                return [r.left, r.top, r.width, r.height, viewport.style.transform].join();
                            };
                            // A tab in the background may get no frames; a
                            // timer stands in for them there.
                            const nextFrame = (then) => {
                                let ran = false;
                                const once = () => {
                                    if (!ran) then((ran = true));
                                };
                                requestAnimationFrame(once);
                                setTimeout(once, 100);
                            };
                            const first = read();
                            nextFrame(() =>
                                nextFrame(() => done(first !== null && first === read())),
                            );
                        })`,
                        timeout,
                    );
                },
                async click(at, modifiers = 0) {
                    for (const [type, buttons] of [
                        ["mouseMoved", 0],
                        ["mousePressed", 1],
                        ["mouseReleased", 0],
                    ])
                        await call("Input.dispatchMouseEvent", {
                            type,
                            ...at,
                            button: "left",
                            buttons,
                            clickCount: 1,
                            modifiers,
                        });
                },
                /** `modifiers` are DevTools bits, as for `click` and `press`. */
                async drag(from, to, steps = 10, modifiers = 0) {
                    const mouse = (type, { x, y }, buttons) =>
                        call("Input.dispatchMouseEvent", {
                            type,
                            x,
                            y,
                            button: "left",
                            buttons,
                            clickCount: 1,
                            modifiers,
                        });
                    await mouse("mouseMoved", from, 0);
                    await mouse("mousePressed", from, 1);
                    for (let step = 1; step <= steps; step++) {
                        await mouse(
                            "mouseMoved",
                            {
                                x: from.x + ((to.x - from.x) * step) / steps,
                                y: from.y + ((to.y - from.y) * step) / steps,
                            },
                            1,
                        );
                    }
                    await mouse("mouseReleased", to, 0);
                },
                async doubleClick(at) {
                    const mouse = (type, clickCount, buttons) =>
                        call("Input.dispatchMouseEvent", {
                            type,
                            ...at,
                            button: "left",
                            buttons,
                            clickCount,
                        });
                    await mouse("mouseMoved", 0, 0);
                    for (const clickCount of [1, 2]) {
                        await mouse("mousePressed", clickCount, 1);
                        await mouse("mouseReleased", clickCount, 0);
                    }
                },
                async press(key, code, modifiers = 0) {
                    for (const type of ["rawKeyDown", "keyUp"])
                        await call("Input.dispatchKeyEvent", {
                            type,
                            key,
                            code,
                            modifiers,
                        });
                },
            };
        },
        async close() {
            const exited = new Promise((done) => child.once("exit", done));
            child.kill();
            await exited;
            removeProfile(profile);
        },
    };
}

const CONTENT_TYPES = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".json": "application/json",
    ".woff2": "font/woff2",
};

/** A browser refuses `<script type="module">` over `file:`, so the multi-file build needs a server. */
export async function serveDirectory(root) {
    const server = createServer((request, response) => {
        const path = decodeURIComponent(request.url.split("?")[0]);
        const file = join(root, normalize(path === "/" ? "/index.html" : path));

        if (!file.startsWith(root)) {
            response.writeHead(403).end();
            return;
        }

        readFile(file).then(
            (body) => {
                response.writeHead(200, {
                    "content-type":
                        CONTENT_TYPES[extname(file)] ??
                        "application/octet-stream",
                });
                response.end(body);
            },
            () => response.writeHead(404).end(),
        );
    });

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

    return {
        origin: `http://127.0.0.1:${server.address().port}`,
        close: () => new Promise((resolve) => server.close(resolve)),
    };
}
