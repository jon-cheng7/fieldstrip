// Tidies the outline of a found subject, so it follows the edges in the photo

import type { Size } from './frame.ts';
import { smooth } from './recolour.ts';

/** how sure the finder has to be before a place counts, and before it counts in full */
const DOUBT = 0.35;
const SURE = 0.75;
/** how far it looks for an edge, as a share of the long side */
const REACH = 1 / 128;
/** steps in the light smaller than this, squared, aren't edges */
const FAINT = 0.0004;

/** the average of the square round each pixel */
export function blurred(
    from: Float32Array,
    { width, height }: Size,
    reach: number,
): Float32Array {
    const across = new Float32Array(from.length);
    const out = new Float32Array(from.length);
    const run = (
        source: Float32Array,
        to: Float32Array,
        start: number,
        step: number,
        count: number,
    ): void => {
        let sum = 0;
        for (let i = 0; i < Math.min(reach, count); i++)
            sum += source[start + i * step]!;
        for (let i = 0; i < count; i++) {
            if (i + reach < count) sum += source[start + (i + reach) * step]!;
            if (i > reach) sum -= source[start + (i - reach - 1) * step]!;
            const wide =
                Math.min(count - 1, i + reach) - Math.max(0, i - reach) + 1;
            to[start + i * step] = sum / wide;
        }
    };
    for (let y = 0; y < height; y++) run(from, across, y * width, 1, width);
    for (let x = 0; x < width; x++) run(across, out, x, width, height);
    return out;
}

/** `found` is how sure the finder is of each pixel, 0-1; `pixels` are the photo's, red, green, blue and clear */
export function trimmed(
    found: Float32Array,
    pixels: Uint8ClampedArray,
    size: Size,
): Uint8Array<ArrayBuffer> {
    const count = size.width * size.height;
    const reach = Math.max(
        1,
        Math.round(Math.max(size.width, size.height) * REACH),
    );
    const light = new Float32Array(count);
    const on = new Float32Array(count);
    const both = new Float32Array(count);
    const square = new Float32Array(count);
    for (let p = 0, i = 0; p < count; p++, i += 4) {
        const v =
            (pixels[i]! * 0.299 +
                pixels[i + 1]! * 0.587 +
                pixels[i + 2]! * 0.114) /
            255;
        light[p] = v;
        on[p] = smooth(DOUBT, SURE, found[p]!);
        both[p] = v * on[p]!;
        square[p] = v * v;
    }
    // a guided filter: round each place, the mask is a straight line from the light
    const lights = blurred(light, size, reach);
    const ons = blurred(on, size, reach);
    const boths = blurred(both, size, reach);
    const squares = blurred(square, size, reach);
    for (let p = 0; p < count; p++) {
        const spread = squares[p]! - lights[p]! ** 2;
        const lean = (boths[p]! - lights[p]! * ons[p]!) / (spread + FAINT);
        both[p] = lean;
        square[p] = ons[p]! - lean * lights[p]!;
    }
    const leans = blurred(both, size, reach);
    const bases = blurred(square, size, reach);
    const out = new Uint8Array(count);
    for (let p = 0; p < count; p++)
        out[p] = 255 * smooth(0.1, 0.9, leans[p]! * light[p]! + bases[p]!);
    return out;
}
