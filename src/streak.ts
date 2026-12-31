// The long exposure: the photo streaked as if the camera moved while the shutter was open

import type { Look } from './look.ts';
import { stirred, type Ground } from './masks.ts';
import { smooth } from './recolour.ts';

/** the longest streak, as a share of the picture's long side */
const LONGEST = 0.3;

/** a streak from its middle to its end, for a picture this long; y runs down */
export function streakOf(look: Look, long: number): [number, number] {
    const half = ((look.streak / 100) ** 1.5 * LONGEST * long) / 2;
    const turn = (look.way * Math.PI) / 180;
    return [Math.cos(turn) * half, -Math.sin(turn) * half];
}

/** how much brighter than it looks a light really was, so it leaves a trail */
const HIDDEN = 0.8;
/** light as it adds up on film, by its 0-255 value */
const REAL = Float32Array.from({ length: 256 }, (_, i) => {
    const v = (i / 255) ** 2.2;
    return v / (1 - HIDDEN * v);
});

/** streaks a small copy of the photo, whose masks go by `ground`; `turn` goes from the picture to the photo, and `long` is the picture's long side in the copy's pixels. Matches expose() in develop.glsl */
export function streaked(
    image: ImageData,
    look: Look,
    ground: Ground,
    turn: ArrayLike<number>,
    long: number,
    most = Infinity,
): ImageData {
    if (!look.streak) return image;
    const { width, height, data } = image;
    const [across, down] = streakOf(look, long);
    const dx = turn[0]! * across + turn[2]! * down;
    const dy = turn[1]! * across + turn[3]! * down;
    const moves = stirred(look, image, ground);
    const made = new ImageData(width, height);
    for (let y = 0, i = 0; y < height; y++)
        for (let x = 0; x < width; x++, i += 4) {
            const much = moves(x + 0.5, y + 0.5);
            const steps = Math.min(
                most,
                Math.ceil(Math.hypot(dx, dy) * 2 * much),
            );
            const sum = [0, 0, 0];
            let all = 0;
            for (let k = 0; k < steps && steps > 1; k++) {
                const t = ((k + 0.5) / steps) * 2 - 1;
                const px = x + 0.5 + dx * much * t;
                const py = y + 0.5 + dy * much * t;
                if (px < 0 || py < 0 || px >= width || py >= height) continue;
                const w =
                    (1 - smooth(0.6, 1.1, Math.abs(t))) *
                    Math.max(0.001, moves(px, py));
                const at = (Math.floor(py) * width + Math.floor(px)) * 4;
                for (let c = 0; c < 3; c++) sum[c]! += REAL[data[at + c]!]! * w;
                all += w;
            }
            for (let c = 0; c < 3; c++) {
                const v = all ? sum[c]! / all : 0;
                made.data[i + c] = all
                    ? (v / (1 + HIDDEN * v)) ** (1 / 2.2) * 255
                    : data[i + c]!;
            }
            made.data[i + 3] = 255;
        }
    return made;
}
