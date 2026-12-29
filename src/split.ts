// The colour split: red, green and blue shot one after another, with the camera moved in between.
// It's what a Harris shutter does; here green stays put, and red and blue go opposite ways

import type { Look } from './look.ts';
import { stirred } from './subject.ts';

/** how far red goes at most, as a share of the picture's long side */
const FURTHEST = 0.06;

/** how far red goes, for a picture this long; blue goes as far the other way, and y runs down */
export function splitOf(look: Look, long: number): [number, number] {
    const far = (look.split / 100) ** 1.5 * FURTHEST * long;
    const turn = (look.splitWay * Math.PI) / 180;
    return [Math.cos(turn) * far, -Math.sin(turn) * far];
}

/** past an edge the photo is mirrored, so no colour runs out */
const mirrored = (v: number, size: number): number =>
    size - Math.abs(size - Math.abs(v));

/** splits a small copy of the photo; `turn` goes from the picture to the photo, and `long` is the picture's long side in the copy's pixels. Matches apart() in develop.glsl */
export function splitUp(
    image: ImageData,
    look: Look,
    turn: ArrayLike<number>,
    long: number,
): ImageData {
    if (!look.split) return image;
    const { width, height, data } = image;
    const [across, down] = splitOf(look, long);
    const dx = turn[0]! * across + turn[2]! * down;
    const dy = turn[1]! * across + turn[3]! * down;
    const moves = stirred(look, image);
    const made = new ImageData(new Uint8ClampedArray(data), width, height);
    const place = (v: number, size: number): number =>
        Math.min(size - 1, Math.max(0, Math.floor(mirrored(v, size))));
    for (let y = 0, i = 0; y < height; y++)
        for (let x = 0; x < width; x++, i += 4) {
            const much = moves(x + 0.5, y + 0.5);
            for (const [c, way] of [
                [0, -1],
                [2, 1],
            ] as const) {
                const [ox, oy] = [dx * much * way, dy * much * way];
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
