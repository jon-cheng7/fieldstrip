// The subject: an ellipse drawn on the photo, kept out of the long exposure and the colour split, or the only part in them

import { framed, type Frame, type Size } from './frame.ts';
import type { Look, Oval } from './look.ts';
import { smooth } from './recolour.ts';

/** how far the widest feather reaches past the ellipse, by its own size */
const WIDEST = 1.5;
/** the smallest ellipse, as a share of the photo's long side */
const LEAST = 0.01;

const long = ({ width, height }: Size): number => Math.max(width, height);

/** how far past the ellipse its feather ends, by its own size */
export const fadeOf = (feather: number): number =>
    Math.max(0.02, (feather / 100) * WIDEST);

const featherOf = (fade: number): number =>
    Math.round(Math.min(1, Math.max(0, fade / WIDEST)) * 100);

/** the subject in a copy of the photo this size. `into` goes from pixels off its middle to a circle of 1, by column */
export interface Kept {
    x: number;
    y: number;
    into: [number, number, number, number];
    fade: number;
    /** it's all that moves, instead */
    invert: boolean;
}

export function keptOf(look: Look, size: Size): Kept | null {
    if (!look.still) return null;
    const { x, y, w, h, turn } = look.still;
    const c = Math.cos((turn * Math.PI) / 180);
    const s = Math.sin((turn * Math.PI) / 180);
    const [a, b] = [w * long(size), h * long(size)];
    return {
        x: x * size.width,
        y: y * size.height,
        into: [c / a, -s / b, s / a, c / b],
        fade: fadeOf(look.feather),
        invert: look.invert,
    };
}

/** how much each place moves, 0-1: none of the subject, or only it. Matches moves() in develop.glsl */
export function stirred(
    look: Look,
    size: Size,
): (x: number, y: number) => number {
    const kept = keptOf(look, size);
    if (!kept) return () => 1;
    const [a, b, c, d] = kept.into;
    return (x, y) => {
        const [dx, dy] = [x - kept.x, y - kept.y];
        const away = Math.hypot(a * dx + c * dy, b * dx + d * dy);
        const out = smooth(1, 1 + kept.fade, away);
        return kept.invert ? 1 - out : out;
    };
}

interface Point {
    x: number;
    y: number;
}

/** the ellipse as it lies on the framed picture, in its pixels; the angle is in degrees */
export interface Lying extends Point {
    across: number;
    down: number;
    angle: number;
}

export function lying(size: Size, frame: Frame, oval: Oval): Lying {
    const { from, turn } = framed(size, frame);
    const back = (x: number, y: number): Point => ({
        x: turn[0] * x + turn[1] * y,
        y: turn[2] * x + turn[3] * y,
    });
    const way = (oval.turn * Math.PI) / 180;
    const axis = back(Math.cos(way), Math.sin(way));
    return {
        ...back(oval.x * size.width - from[0], oval.y * size.height - from[1]),
        across: oval.w * long(size),
        down: oval.h * long(size),
        angle: (Math.atan2(axis.y, axis.x) * 180) / Math.PI,
    };
}

/** the ellipse that fills a box, given by two of its corners in picture pixels */
export function ovalIn(size: Size, frame: Frame, a: Point, b: Point): Oval {
    const { from, turn } = framed(size, frame);
    const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    const half = (v: number): number =>
        Math.max(LEAST, Math.abs(v) / 2 / long(size));
    return {
        x: (from[0] + turn[0] * x + turn[2] * y) / size.width,
        y: (from[1] + turn[1] * x + turn[3] * y) / size.height,
        w: half(b.x - a.x),
        h: half(b.y - a.y),
        turn: (Math.atan2(turn[1], turn[0]) * 180) / Math.PI,
    };
}

/** what is held of it: its middle, its line by a side or all round, or the end of its feather */
export type Grip = 'middle' | 'across' | 'down' | 'all' | 'feather';

/** a point by the ellipse's own axes, where its line is 1 from the middle */
function within(on: Lying, { x, y }: Point): Point {
    const way = (on.angle * Math.PI) / 180;
    const [dx, dy] = [x - on.x, y - on.y];
    return {
        x: (dx * Math.cos(way) + dy * Math.sin(way)) / on.across,
        y: (dy * Math.cos(way) - dx * Math.sin(way)) / on.down,
    };
}

/** what a point on the picture is near enough to hold, if anything; `near` is in picture pixels */
export function gripAt(
    on: Lying,
    feather: number,
    at: Point,
    near: number,
): Grip | null {
    const far = Math.hypot(at.x - on.x, at.y - on.y);
    if (far < Math.min(near * 1.4, Math.min(on.across, on.down) / 2))
        return 'middle';
    const { x, y } = within(on, at);
    const away = Math.hypot(x, y);
    // how far off each line is, straight out from the middle
    const line = Math.abs(1 - 1 / away) * far;
    const end = Math.abs(1 - (1 + fadeOf(feather)) / away) * far;
    if (Math.min(line, end) > near) return null;
    if (end < line) return 'feather';
    const side = 0.38 * away;
    return Math.abs(y) < side ? 'across' : Math.abs(x) < side ? 'down' : 'all';
}

/** the ellipse once a grip has been dragged from one point of the picture to another */
export function dragged(
    size: Size,
    frame: Frame,
    oval: Oval,
    feather: number,
    grip: Grip,
    from: Point,
    to: Point,
): Partial<Pick<Look, 'still' | 'feather'>> {
    const on = lying(size, frame, oval);
    if (grip === 'middle') {
        const { turn } = framed(size, frame);
        const [dx, dy] = [to.x - from.x, to.y - from.y];
        const share = (v: number): number => Math.min(1, Math.max(0, v));
        return {
            still: {
                ...oval,
                x: share(oval.x + (turn[0] * dx + turn[2] * dy) / size.width),
                y: share(oval.y + (turn[1] * dx + turn[3] * dy) / size.height),
            },
        };
    }
    const [a, b] = [within(on, from), within(on, to)];
    const [was, now] = [Math.hypot(a.x, a.y), Math.hypot(b.x, b.y)];
    if (grip === 'feather')
        return { feather: featherOf(fadeOf(feather) + now - was) };
    const grown = (v: number, times: number): number =>
        Math.max(LEAST, v * Math.abs(times));
    return {
        still: {
            ...oval,
            w:
                grip === 'down'
                    ? oval.w
                    : grown(oval.w, grip === 'all' ? now / was : b.x / a.x),
            h:
                grip === 'across'
                    ? oval.h
                    : grown(oval.h, grip === 'all' ? now / was : b.y / a.y),
        },
    };
}
