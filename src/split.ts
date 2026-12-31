// The colour split: red, green and blue shot one after another, with the camera moved in between.
// It's what a Harris shutter does; here green stays put, and red and blue go opposite ways.
// Twist turns them round the middle instead, and Warp lets each drift by itself

import type { Look, SplitKind } from './look.ts';
import { stirred, type Ground } from './masks.ts';

/** how far red goes at most, as a share of the picture's long side */
const FURTHEST = 0.06;

/** the same for Twist, at a long side from the middle, and for Warp */
const MOST_TWIST = 0.2;
const MOST_WARP = 0.09;

/** as develop.glsl numbers them */
export const SPLITS: Record<SplitKind, number> = {
    shift: 0,
    twist: 1,
    warp: 2,
};

/** for a picture this long, y down. Shift: how far red goes, and blue goes as far the other way.
 *  Twist: how much red turns, and how much it grows. Warp: how far colours drift, and which pattern */
export function splitOf(look: Look, long: number): [number, number] {
    const much = (look.split / 100) ** 1.5;
    const turn = (look.splitWay * Math.PI) / 180;
    if (look.splitKind === 'twist')
        return [
            Math.cos(turn) * much * MOST_TWIST,
            Math.sin(turn) * much * MOST_TWIST,
        ];
    if (look.splitKind === 'warp') return [much * MOST_WARP * long, turn];
    const far = much * FURTHEST * long;
    return [Math.cos(turn) * far, -Math.sin(turn) * far];
}

/** the furthest a colour goes, across and down */
export function splitReach(look: Look, long: number): [number, number] {
    const [x, y] = splitOf(look, long);
    if (look.splitKind === 'warp') return [x, x];
    if (look.splitKind === 'shift') return [Math.abs(x), Math.abs(y)];
    const most = Math.hypot(x, y) * long * 0.75;
    return [most, most];
}

/** how far a colour goes from a place, measured from the picture's middle; `way` is 1 for red and -1 for blue. Matches drift() in develop.glsl */
export function drift(
    kind: SplitKind,
    [a, b]: [number, number],
    long: number,
    x: number,
    y: number,
    way: number,
): [number, number] {
    if (kind === 'shift') return [a * way, b * way];
    if (kind === 'twist') return [(b * x - a * y) * way, (a * x + b * y) * way];
    const u = (x / long) * 7 + way * 1.3;
    const v = (y / long) * 7 - way * 2.1;
    const p = u + 0.8 * Math.sin(v * 0.9 + b + way);
    const q = v + 0.8 * Math.sin(u * 1.1 - b + 2);
    return [
        a * (0.65 * Math.sin(q + b) + 0.35 * Math.sin(p * 1.9 - b + 4 * way)),
        a * (0.65 * Math.sin(p - b + 1) + 0.35 * Math.sin(q * 2.1 + b - way)),
    ];
}

/** past an edge the photo is mirrored, so no colour runs out */
const mirrored = (v: number, size: number): number =>
    size - Math.abs(size - Math.abs(v));

/** splits a small copy of the photo, whose masks go by `ground`; `turn` goes from the picture to the photo, and `long` is the picture's long side and `middle` its middle, in the copy's pixels. Matches apart() in develop.glsl */
export function splitUp(
    image: ImageData,
    look: Look,
    ground: Ground,
    turn: ArrayLike<number>,
    long: number,
    middle: [number, number] = [image.width / 2, image.height / 2],
): ImageData {
    if (!look.split) return image;
    const { width, height, data } = image;
    const split = splitOf(look, long);
    const [ta, tb, tc, td] = [turn[0]!, turn[1]!, turn[2]!, turn[3]!];
    const moves = stirred(look, image, ground);
    const made = new ImageData(new Uint8ClampedArray(data), width, height);
    const place = (v: number, size: number): number =>
        Math.min(size - 1, Math.max(0, Math.floor(mirrored(v, size))));
    for (let y = 0, i = 0; y < height; y++)
        for (let x = 0; x < width; x++, i += 4) {
            const much = moves(x + 0.5, y + 0.5);
            const [mx, my] = [x + 0.5 - middle[0], y + 0.5 - middle[1]];
            const [px, py] = [ta * mx + tb * my, tc * mx + td * my];
            for (const [c, way] of [
                [0, 1],
                [2, -1],
            ] as const) {
                const [across, down] = drift(
                    look.splitKind,
                    split,
                    long,
                    px,
                    py,
                    way,
                );
                const ox = -(ta * across + tc * down) * much;
                const oy = -(tb * across + td * down) * much;
                // nor does it take any of the sharp subject's colour
                const more = moves(x + 0.5 + ox, y + 0.5 + oy);
                const at =
                    place(y + 0.5 + oy * more, height) * width +
                    place(x + 0.5 + ox * more, width);
                made.data[i + c] = data[at * 4 + c]!;
            }
        }
    return made;
}
