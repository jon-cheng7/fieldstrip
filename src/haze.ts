// Finds the haze in a photo, for Dehaze. Clear air almost always has some colour that's nearly black in it,
// so where even the darkest colour is pale, that's haze

import { blur, smaller } from './clarity.ts';

export interface Haze {
    width: number;
    height: number;
    /** pairs: how thick the haze is, 0-1, is a pixel's brightness times the first, plus the second */
    veil: Float32Array<ArrayBuffer>;
    /** the haze's own colour, 0-1 */
    air: [number, number, number];
}

/** the long side it is worked out at; haze has no fine detail */
const LONG = 512;
/** how far to look for something dark, as a share of the long side */
const NEAR = 0.012;
/** how far the thickness is evened out, between edges */
const AROUND = 0.05;
const EDGE = 0.03;

/** each place's darkest neighbour, out to `reach` */
function darkest(
    from: Float32Array,
    width: number,
    height: number,
    reach: number,
): Float32Array {
    const pass = (source: Float32Array, dx: number, dy: number): Float32Array =>
        source.map((_, i) => {
            const x = i % width;
            const y = Math.floor(i / width);
            let least = Infinity;
            for (let k = -reach; k <= reach; k++) {
                const [a, b] = [x + k * dx, y + k * dy];
                if (a < 0 || b < 0 || a >= width || b >= height) continue;
                least = Math.min(least, source[b * width + a]!);
            }
            return least;
        });
    return pass(pass(from, 1, 0), 0, 1);
}

export function findHaze({ width, height, data }: ImageData): Haze {
    const size = Math.max(width, height);
    const near = Math.max(1, Math.round(size * NEAR));
    const reach = Math.max(1, Math.round(size * AROUND));
    const soft = (from: Float32Array): Float32Array =>
        blur(from, width, height, reach);
    const each = (value: (r: number, g: number, b: number) => number) =>
        Float32Array.from({ length: width * height }, (_, i) =>
            value(
                data[i * 4]! / 255,
                data[i * 4 + 1]! / 255,
                data[i * 4 + 2]! / 255,
            ),
        );

    // the haze's colour is wherever it looks thickest
    const pale = darkest(each(Math.min), width, height, near);
    const most = pale.slice().sort()[Math.floor(pale.length * 0.995)]!;
    const sum = [0, 0, 0];
    let count = 0;
    pale.forEach((v, i) => {
        if (v < most) return;
        for (let c = 0; c < 3; c++) sum[c]! += data[i * 4 + c]! / 255;
        count++;
    });
    const [r = 1, g = 1, b = 1] = sum.map((v) => v / count);
    // half its tint, or a sunset would lose its colour
    const grey = r * 0.299 + g * 0.587 + b * 0.114;
    const air = [r, g, b].map((v) =>
        Math.max(0.3, (v + grey) / 2),
    ) as Haze['air'];

    const thick = darkest(
        each((r, g, b) => Math.min(1, r / air[0], g / air[1], b / air[2])),
        width,
        height,
        near,
    );
    // a guided filter, so the haze stops where things do
    const light = each((r, g, b) => r * 0.299 + g * 0.587 + b * 0.114);
    const mean = soft(light);
    const typical = soft(thick);
    const squares = soft(light.map((v) => v * v));
    const both = soft(light.map((v, i) => v * thick[i]!));
    const slope = mean.map(
        (m, i) =>
            (both[i]! - m * typical[i]!) /
            (Math.max(0, squares[i]! - m * m) + EDGE * EDGE),
    );
    const slopes = soft(slope);
    const rests = soft(typical.map((v, i) => v - slope[i]! * mean[i]!));
    const veil = new Float32Array(width * height * 2);
    slopes.forEach((v, i) => veil.set([v, rests[i]!], i * 2));
    return { width, height, veil, air };
}

const known = new WeakMap<HTMLCanvasElement, Haze>();

/** worked out once for each photo, the first time it's asked for */
export function hazeOf(photo: HTMLCanvasElement): Haze {
    const haze = known.get(photo) ?? findHaze(smaller(photo, LONG));
    known.set(photo, haze);
    return haze;
}

/** the most of the haze it takes away; all of it looks harsh */
const MOST = 0.85;

/** clears a colour, or hazes it; matches develop.glsl */
export type Clear = (rgb: number[], x: number, y: number) => void;

/** clears a small copy of the photo, `width` by `height`, one pixel at a time */
export function clearing(
    photo: HTMLCanvasElement,
    dehaze: number,
    size: { width: number; height: number },
): Clear {
    const { width, height, veil, air } = hazeOf(photo);
    const amount = dehaze / 100;
    return (rgb, x, y) => {
        const i =
            (Math.floor(((y + 0.5) / size.height) * height) * width +
                Math.floor(((x + 0.5) / size.width) * width)) *
            2;
        const light = rgb[0]! * 0.299 + rgb[1]! * 0.587 + rgb[2]! * 0.114;
        const thick = Math.min(1, Math.max(0, light * veil[i]! + veil[i + 1]!));
        const times =
            amount > 0
                ? 1 / (1 - amount * MOST * thick)
                : 1 + amount * (0.25 + 0.5 * thick);
        for (let c = 0; c < 3; c++)
            rgb[c] = Math.min(
                1,
                Math.max(0, air[c]! + (rgb[c]! - air[c]!) * times),
            );
    };
}
