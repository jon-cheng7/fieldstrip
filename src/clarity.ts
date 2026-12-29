// Finds the shapes in a photo, for Clarity: how much lighter or darker each place is than what's round it.
// Strong edges are left out, or they'd glow. Its broad light and dark is kept too, for the oil film

import { pen } from './dom.ts';

export interface Relief {
    width: number;
    height: number;
    /** above 0 where it's lighter than its surroundings */
    data: Float32Array<ArrayBuffer>;
    /** the photo's light with everything small smoothed away, 0 at its darkest and 1 at its lightest */
    broad: Float32Array<ArrayBuffer>;
}

/** the long side it is worked out at; what's finer than this is left to the photo */
const LONG = 1024;
/** how far round a place counts as its surroundings, as a share of the long side */
const AROUND = 0.02;
/** steps in brightness well above this are edges, not texture */
const EDGE = 0.12;

/** each place's average with its neighbours, out to `reach` */
export function blur(
    from: Float32Array,
    width: number,
    height: number,
    reach: number,
): Float32Array {
    const pass = (
        source: Float32Array,
        length: number,
        step: number,
        lines: number,
        apart: number,
    ): Float32Array => {
        const to = new Float32Array(source.length);
        for (let line = 0; line < lines; line++) {
            const start = line * apart;
            let sum = 0;
            let count = 0;
            for (let i = 0; i < Math.min(reach, length); i++, count++)
                sum += source[start + i * step]!;
            for (let i = 0; i < length; i++) {
                if (i + reach < length) {
                    sum += source[start + (i + reach) * step]!;
                    count++;
                }
                if (i > reach) {
                    sum -= source[start + (i - reach - 1) * step]!;
                    count--;
                }
                to[start + i * step] = sum / count;
            }
        }
        return to;
    };
    return pass(pass(from, width, 1, height, width), height, width, width, 1);
}

function stretched(from: Float32Array): Float32Array<ArrayBuffer> {
    let low = Infinity;
    let high = -Infinity;
    for (const v of from) {
        low = Math.min(low, v);
        high = Math.max(high, v);
    }
    // a photo of one flat tone stays nearly flat
    const range = Math.max(0.1, high - low);
    return Float32Array.from(from, (v) => (v - low) / range);
}

/** a guided filter: it smooths texture away but follows edges, and what it took away is the relief */
export function carve({ width, height, data }: ImageData): Relief {
    const reach = Math.max(1, Math.round(Math.max(width, height) * AROUND));
    const soft = (from: Float32Array): Float32Array =>
        blur(from, width, height, reach);
    const light = Float32Array.from(
        { length: width * height },
        (_, i) =>
            (data[i * 4]! * 0.299 +
                data[i * 4 + 1]! * 0.587 +
                data[i * 4 + 2]! * 0.114) /
            255,
    );
    const mean = soft(light);
    const squares = soft(light.map((v) => v * v));
    const follow = mean.map((m, i) => {
        const varies = Math.max(0, squares[i]! - m * m);
        return varies / (varies + EDGE * EDGE);
    });
    const rest = soft(mean.map((m, i) => m * (1 - follow[i]!)));
    const slope = soft(follow);
    return {
        width,
        height,
        data: light.map((v, i) => v - slope[i]! * v - rest[i]!),
        broad: stretched(soft(soft(mean))),
    };
}

/** the photo's pixels, shrunk to fit a long side */
export function smaller(
    photo: HTMLCanvasElement | ImageBitmap,
    long: number,
): ImageData {
    const scale = Math.min(1, long / Math.max(photo.width, photo.height));
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(photo.width * scale));
    small.height = Math.max(1, Math.round(photo.height * scale));
    const ctx = pen(small);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, 0, 0, small.width, small.height);
    return ctx.getImageData(0, 0, small.width, small.height);
}

const known = new WeakMap<HTMLCanvasElement, Relief>();

/** worked out once for each photo, the first time it's asked for */
export function reliefOf(photo: HTMLCanvasElement): Relief {
    const relief = known.get(photo) ?? carve(smaller(photo, LONG));
    known.set(photo, relief);
    return relief;
}

/** by how wide the copy is */
const copies = new WeakMap<HTMLCanvasElement, Map<number, Float32Array>>();

/** the same, averaged down to a smaller copy's size */
export function shapesOf(
    photo: HTMLCanvasElement,
    to: { width: number; height: number },
): Float32Array {
    const mine = copies.get(photo) ?? new Map<number, Float32Array>();
    copies.set(photo, mine);
    const had = mine.get(to.width);
    if (had) return had;
    const { width, height, data } = reliefOf(photo);
    const small = new Float32Array(to.width * to.height);
    for (let y = 0; y < to.height; y++) {
        const top = Math.floor((y * height) / to.height);
        const end = Math.max(
            top + 1,
            Math.floor(((y + 1) * height) / to.height),
        );
        for (let x = 0; x < to.width; x++) {
            const left = Math.floor((x * width) / to.width);
            const right = Math.max(
                left + 1,
                Math.floor(((x + 1) * width) / to.width),
            );
            let sum = 0;
            for (let j = top; j < end; j++)
                for (let i = left; i < right; i++) sum += data[j * width + i]!;
            small[y * to.width + x] = sum / ((end - top) * (right - left));
        }
    }
    mine.set(to.width, small);
    return small;
}

/** how much the slider multiplies the relief by; all the way down flattens it */
export const depthOf = (clarity: number): number =>
    clarity > 0 ? clarity / 50 : clarity / 100;
