// Halation: bright light goes through the film, bounces off the back and glows round where it came in.
// This gathers a photo's bright light, at sizes from sharp to very soft, for develop.glsl to glow with

import type { Size } from './frame.ts';
import { START, type Look } from './look.ts';
import { lightestOf } from './preview.ts';
import { styleOf } from './styles.ts';

/** how long the sharpest size is, and how many times it halves */
export const LIGHT = 1024;
export const HALVES = 7;

/** red, green and blue, in real amounts of light rather than screen values */
export type Ink = [number, number, number];

export interface Light extends Size {
    /** sharpest first, each half the size of the last */
    sizes: Float32Array[];
}

/** a colour from round the wheel, never quite pure, 0-1 as the screen has it */
export function wheel(hue: number): Ink {
    const part = (at: number): number => {
        const k = (at + hue / 60) % 6;
        return 1 - 0.8 * Math.max(0, Math.min(k, 4 - k, 1));
    };
    return [part(5), part(3), part(1)];
}

/** what the glow is made of; white when it takes each light's own colour */
export function glowInk(look: Look): Ink {
    if (look.own) return [1, 1, 1];
    const style = styleOf(look.style);
    const real = (v: number): number => v ** 2.2;
    // black and white film glows in its own lightest ink, until you choose a colour
    if (look.hue === START.hue && style.oneLayer) {
        const [r = 1, g = 1, b = 1] = lightestOf(style, look);
        return [real(r) * 0.5, real(g) * 0.5, real(b) * 0.5];
    }
    const [r, g, b] = wheel(look.hue);
    return [real(r), real(g), real(b)];
}

/** how many times its usual size the glow is, from a quarter to four */
export const spreadOf = (look: Look): number => 4 ** (look.spread / 50 - 1);

/** how bright something must be to glow, 0-1 */
export const floorOf = (look: Look): number =>
    0.1 + (look.threshold / 100) * 0.8;

/** the nearest size that halves evenly all the way down */
export function lightSize({ width, height }: Size): Size {
    const least = 2 ** HALVES;
    const fit = (side: number): number =>
        Math.max(
            1,
            Math.round((side * LIGHT) / Math.max(width, height) / least),
        ) * least;
    return { width: fit(width), height: fit(height) };
}

/** each new pixel takes 1, 3, 3 and 1 parts of four, so a light stays centred however soft it gets */
function halve(
    from: Float32Array,
    wide: number,
    high: number,
    layers: number,
): Float32Array<ArrayBuffer> {
    const across = wide / 2;
    const line = across * layers;
    const half = new Float32Array(line * high);
    for (let y = 0; y < high; y++)
        for (let x = 0; x < across; x++) {
            const row = y * wide;
            const at = (row + x * 2) * layers;
            const before = (row + Math.max(0, x * 2 - 1)) * layers;
            const after = (row + Math.min(wide - 1, x * 2 + 2)) * layers;
            for (let c = 0; c < layers; c++)
                half[y * line + x * layers + c] =
                    (from[before + c]! +
                        3 * (from[at + c]! + from[at + layers + c]!) +
                        from[after + c]!) /
                    8;
        }
    const to = new Float32Array((line * high) / 2);
    for (let y = 0; y < high / 2; y++) {
        const above = Math.max(0, y * 2 - 1) * line;
        const at = y * 2 * line;
        const below = Math.min(high - 1, y * 2 + 2) * line;
        for (let x = 0; x < line; x++)
            to[y * line + x] =
                (half[above + x]! +
                    3 * (half[at + x]! + half[at + line + x]!) +
                    half[below + x]!) /
                8;
    }
    return to;
}

/**
 * the light that gets through to the back, as bright() in develop.glsl has it.
 * One number a pixel, or three when `own` keeps each light's colour
 */
export function gather(
    { width, height, data }: ImageData,
    floor: number,
    own: boolean,
): Light {
    const real = Float32Array.from({ length: 256 }, (_, v) => (v / 255) ** 2.2);
    const layers = own ? 3 : 1;
    let last = new Float32Array(width * height * layers);
    for (let i = 0; i < width * height; i++) {
        const r = real[data[i * 4]!]!;
        const g = real[data[i * 4 + 1]!]!;
        const b = real[data[i * 4 + 2]!]!;
        const all = Math.max(r * 0.6 + g * 0.35 + b * 0.05, r * 0.9);
        const over = own ? Math.max(all, g * 0.9, b * 0.9) : all;
        if (over <= floor) continue;
        const light = ((over - floor) / (1 - floor)) ** 3;
        if (!own) {
            last[i] = light;
            continue;
        }
        const most = Math.max(r, g, b);
        last[i * 3] = (light * r) / most;
        last[i * 3 + 1] = (light * g) / most;
        last[i * 3 + 2] = (light * b) / most;
    }
    const sizes = [last];
    for (let n = 1; n <= HALVES; n++) {
        last = halve(last, width >> (n - 1), height >> (n - 1), layers);
        sizes.push(last);
    }
    return { width, height, sizes };
}
