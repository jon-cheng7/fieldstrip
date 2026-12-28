// Paints a look onto a screen-sized photo. A stand-in until the real engine

import type { Format, Look } from './look.ts';
import { styleOf, type Style } from './styles.ts';

export const TONES = 64;

/** where a photo's real black and white sit, 0-1 */
export interface Levels {
    low: number;
    high: number;
}

export interface Painted {
    image: ImageData;
    /** how many pixels fall in each tone, darkest first */
    tones: Uint32Array;
}

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const luma = (r: number, g: number, b: number): number =>
    r * 0.299 + g * 0.587 + b * 0.114;

const ramps = new Map<string, Float32Array>();

/** a style's colours as 256 rgb triples, 0-1 */
function rampOf(style: Style): Float32Array {
    const known = ramps.get(style.id);
    if (known) return known;
    const ramp = new Float32Array(256 * 3);
    const stops = style.stops.map(([at, hex]) => ({
        at: at / 100,
        rgb: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    }));
    for (let i = 0; i < 256; i++) {
        const t = i / 255;
        const next = Math.max(
            1,
            stops.findIndex((stop) => stop.at >= t),
        );
        const a = stops[next - 1]!;
        const b = stops[next]!;
        const mix = clamp((t - a.at) / (b.at - a.at));
        for (let c = 0; c < 3; c++)
            ramp[i * 3 + c] = a.rgb[c]! + (b.rgb[c]! - a.rgb[c]!) * mix;
    }
    ramps.set(style.id, ramp);
    return ramp;
}

/** ignores the darkest and lightest half per cent, which are usually specks */
export function levelsOf(image: ImageData): Levels {
    const counts = new Uint32Array(256);
    const px = image.data;
    for (let i = 0; i < px.length; i += 4)
        counts[Math.round(luma(px[i]!, px[i + 1]!, px[i + 2]!))]!++;
    const spare = (px.length / 4) * 0.005;
    let low = 0;
    let high = 255;
    for (let sum = counts[0]!; sum < spare && low < 254;) sum += counts[++low]!;
    for (let sum = counts[255]!; sum < spare && high > low + 1;)
        sum += counts[--high]!;
    return { low: low / 255, high: high / 255 };
}

/** the colour a tone ends up as, for the histogram */
export function toneColour(look: Look, tone: number): string {
    const style = styleOf(look.style);
    const ramp = rampOf(style);
    const at = Math.round(clamp(tone + look.shift / 200) * 255) * 3;
    const own = Math.max(style.keep, 1 - look.strength / 100);
    const rgb = [0, 1, 2].map((c) =>
        Math.round((ramp[at + c]! * (1 - own) + tone * own) * 255),
    );
    return `rgb(${rgb.join(' ')})`;
}

const TILE = 256;
const noise = Float32Array.from(
    { length: TILE * TILE },
    () => Math.random() * 2 - 1,
);

/** smooth noise with blobs about `size` pixels across, -1 to 1 */
function blobs(x: number, y: number, size: number, seed: number): number {
    const u = x / size + seed * 37.3;
    const v = y / size + seed * 71.9;
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const fx = u - x0;
    const fy = v - y0;
    const at = (i: number, j: number): number =>
        noise[(j & (TILE - 1)) * TILE + (i & (TILE - 1))]!;
    const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
    const low = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
    return top * (1 - fy) + low * fy;
}

const fields = new Map<string, Float32Array>();

/** one layer of grain for the whole picture; rougher grain clumps */
function field(
    wide: number,
    high: number,
    size: number,
    rough: number,
    seed: number,
): Float32Array {
    const key = [wide, high, size, rough, seed].join();
    const known = fields.get(key);
    if (known) return known;
    if (fields.size > 8) fields.clear();
    const grain = new Float32Array(wide * high);
    for (let y = 0, i = 0; y < high; y++)
        for (let x = 0; x < wide; x++, i++) {
            const fine = blobs(x, y, size, seed);
            const clump = rough ? blobs(x, y, size * 3.1, seed + 9) : 0;
            grain[i] = fine * (1 + clump * rough * 1.5) + clump * rough * 0.35;
        }
    fields.set(key, grain);
    return grain;
}

const ENLARGED: Record<Format, number> = {
    '16mm': 1.9,
    '35mm': 1,
    '120': 0.55,
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function paint(
    source: ImageData,
    levels: Levels,
    look: Look,
    grainy: boolean,
): Painted {
    const { width, height, data: from } = source;
    const image = new ImageData(width, height);
    const to = image.data;
    const tones = new Uint32Array(TONES);

    const style = styleOf(look.style);
    const ramp = rampOf(style);
    const shift = look.shift / 200;
    const strength = look.strength / 100;
    const gain = 2 ** (look.exposure / 50 / 2.2);
    const contrast = 1 + look.contrast / 100;
    const lift = look.shadows / 200;
    const pull = look.highlights / 200;
    const warm = look.warmth / 500;
    const saturation = 1 + look.saturation / 100;
    const span = levels.high - levels.low;

    // sized to the photo, so every copy of it gets the same grain
    const unit = Math.max(width, height) / 1000;
    const amount = grainy ? look.amount / 100 : 0;
    const film = amount > 0 && look.grain === 'film';
    const speckle = amount > 0 && look.grain === 'speckle';
    const dither = amount > 0 && look.grain === 'dither';
    const blob = Math.max(
        1,
        (0.7 + look.size / 30) * unit * (film ? ENLARGED[look.format] : 1),
    );
    const cell = Math.max(1, Math.round((1 + look.size / 20) * unit));
    const rough = film ? look.roughness / 100 : 0;
    const stray = film ? look.colour / 100 : 0;
    const layer = (seed: number): Float32Array =>
        field(width, height, blob, rough, seed);
    const shared = film || speckle ? layer(0) : null;
    const own = stray > 0 ? [layer(1), layer(2), layer(3)] : null;

    const rgb = [0, 0, 0];
    for (let p = 0, i = 0; i < from.length; p++, i += 4) {
        let r = (from[i]! / 255) * gain * (1 + warm);
        let g = (from[i + 1]! / 255) * gain;
        let b = (from[i + 2]! / 255) * gain * (1 - warm);

        const was = clamp(luma(r, g, b));
        const nudge = lift * (1 - was) * (1 - was) * was * 4 + pull * was * was;
        r = (r + nudge - 0.5) * contrast + 0.5;
        g = (g + nudge - 0.5) * contrast + 0.5;
        b = (b + nudge - 0.5) * contrast + 0.5;
        const grey = luma(r, g, b);
        r = clamp(grey + (r - grey) * saturation);
        g = clamp(grey + (g - grey) * saturation);
        b = clamp(grey + (b - grey) * saturation);

        const tone = clamp((luma(r, g, b) - levels.low) / span);
        tones[Math.min(TONES - 1, Math.floor(tone * TONES))]!++;

        const fleck = speckle ? shared![p]! * amount * 0.5 : 0;
        const at = Math.round(clamp(tone + shift + fleck) * 255) * 3;
        const red = clamp((r - Math.max(g, b)) * 3) * style.keepReds;
        const paintUp = (1 - Math.max(style.keep, red)) * strength;
        rgb[0] = r + (ramp[at]! - r) * paintUp;
        rgb[1] = g + (ramp[at + 1]! - g) * paintUp;
        rgb[2] = b + (ramp[at + 2]! - b) * paintUp;

        if (film) {
            const l = luma(rgb[0], rgb[1], rgb[2]);
            // strongest in the mids, nearly gone in clean blacks and whites
            const force = amount * 0.5 * (0.15 + 3.4 * l * (1 - l));
            for (let c = 0; c < 3; c++) {
                const mine = own
                    ? shared![p]! * (1 - stray) + own[c]![p]! * stray
                    : shared![p]!;
                rgb[c] = rgb[c]! + mine * force;
            }
        } else if (dither) {
            const x = Math.floor((p % width) / cell) & 3;
            const y = Math.floor(Math.floor(p / width) / cell) & 3;
            const edge = (BAYER[y * 4 + x]! + 0.5) / 16;
            for (let c = 0; c < 3; c++) {
                const flat = Math.min(3, Math.floor(rgb[c]! * 3 + edge)) / 3;
                rgb[c] = rgb[c]! + (flat - rgb[c]!) * amount;
            }
        }

        to[i] = rgb[0]! * 255;
        to[i + 1] = rgb[1]! * 255;
        to[i + 2] = rgb[2]! * 255;
        to[i + 3] = 255;
    }
    return { image, tones };
}
