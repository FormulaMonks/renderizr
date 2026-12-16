/*
 * Portions derived from Structurizr
 * (https://github.com/structurizr/structurizr), file
 * structurizr-application/src/main/resources/static/static/js/structurizr-diagram.js
 * (createWebBrowser, createWindow, createTerminal, createShell and the
 * structurizr.shapes.WebBrowser, structurizr.shapes.Window,
 * structurizr.shapes.Terminal and structurizr.shapes.Shell markup defaults).
 *
 * Copyright Structurizr. Licensed under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 *
 * Modified by Renderizr: the proportions ported to pure functions returning
 * path data, a content area and side spans instead of JointJS cells; the
 * frame is the element's height rather than overhanging it by the stroke
 * width, with the panel ending a stroke width above its bottom; the `>_`
 * prompt is a path rather than Courier New text.
 */

/**
 * WebBrowser, Window, Terminal and Shell. Unlike upstream, the frame never
 * overhangs the element by the stroke width.
 */

import {
    ellipse,
    insetSpans,
    pathOf,
    point,
    polygon,
    rect,
    roundedRect,
    type ShapeBuilder,
    type ShapeDrawing,
} from "./outline";
import type { ShapePart } from "./types";

const BAR = 40;

const RADIUS = 10;

const BUTTONS = [20, 50, 80]
    .map((x) => pathOf(ellipse(point(x, 20), 10, 10)))
    .join(" ");

/** Upstream writes `>_` in Courier New; a path stays put without the font. */
const prompt = (x: number, baseline: number): ShapePart => ({
    d: [
        pathOf(
            polygon(
                [
                    [-27, -33],
                    [-3, -21.5],
                    [-3, -16.5],
                    [-27, -5],
                    [-27, -10.5],
                    [-10, -19],
                    [-27, -27.5],
                ].map(([dx, dy]) => point(x + dx, baseline + dy)),
            ),
        ),
        pathOf(roundedRect(x + 1, baseline + 6, 28, 5, 0)),
    ].join(" "),
    paint: "ink",
});

function windowed(
    width: number,
    height: number,
    strokeWidth: number,
    extras: ShapePart[],
): ShapeDrawing {
    const bar = Math.min(BAR, height);
    const segments = roundedRect(0, 0, width, height, RADIUS);
    const panel = rect(
        strokeWidth,
        bar,
        width - 2 * strokeWidth,
        height - bar - strokeWidth,
    );
    return {
        parts: [
            { d: pathOf(segments), paint: "frame" },
            {
                d: pathOf(
                    roundedRect(
                        panel.x,
                        panel.y,
                        panel.width,
                        panel.height,
                        RADIUS,
                    ),
                ),
                paint: "screen",
            },
            ...extras,
        ],
        segments,
        content: panel,
        spans: insetSpans(
            width,
            height,
            Math.min(RADIUS, width / 2, height / 2),
        ),
    };
}

const buttons: ShapePart = { d: BUTTONS, paint: "screen" };

export const webBrowser: ShapeBuilder = (width, height, strokeWidth) =>
    windowed(width, height, strokeWidth, [
        buttons,
        {
            d: pathOf(roundedRect(100, 10, width - 110, 20, RADIUS)),
            paint: "screen",
        },
    ]);

export const window: ShapeBuilder = (width, height, strokeWidth) =>
    windowed(width, height, strokeWidth, [buttons]);

export const terminal: ShapeBuilder = (width, height, strokeWidth) =>
    windowed(width, height, strokeWidth, [prompt(50, 90), buttons]);

/** The label can overlap the prompt. */
export const shell: ShapeBuilder = (width, height) => {
    const segments = roundedRect(0, 0, width, height, RADIUS);
    return {
        parts: [{ d: pathOf(segments), paint: "body" }, prompt(50, 50)],
        segments,
        content: rect(0, 0, width, height),
        spans: insetSpans(
            width,
            height,
            Math.min(RADIUS, width / 2, height / 2),
        ),
    };
};
