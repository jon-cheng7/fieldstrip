// Paints a look onto a small copy of the photo, without its grain or glow, for the thumbnails and the tone chart.
// The colours match develop.glsl, which paints the photo itself

import { depthOf, shapesOf } from './clarity.ts';
import { expose, tableOf } from './films.ts';
import { grading } from './grade.ts';
import { clearing } from './haze.ts';
import { type Look, balanceOf } from './look.ts';
import { recolouring } from './recolour.ts';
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

/** a style's colours as 256 rgb triples, 0-1; for a film, what it makes of plain greys */
export function rampOf(style: Style): Float32Array {
    const known = ramps.get(style.id);
    if (known) return known;
    const ramp = new Float32Array(256 * 3);
    if (style.film) {
        const table = tableOf(style.film);
        const rgb = [0, 0, 0];
        for (let i = 0; i < 256; i++) {
            expose(table, i / 255, i / 255, i / 255, rgb);
            ramp.set(rgb, i * 3);
        }
        ramps.set(style.id, ramp);
        return ramp;
    }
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
    const rgb = [0, 1, 2].map((c) => ramp[at + c]! * (1 - own) + tone * own);
    recolouring(look.swatches)?.(rgb);
    grading(look)?.(rgb);
    return `rgb(${rgb.map((v) => Math.round(v * 255)).join(' ')})`;
}

/** `source` is a small copy of `photo` */
export function paint(
    source: ImageData,
    levels: Levels,
    look: Look,
    photo: HTMLCanvasElement,
): Painted {
    const { width, height, data: from } = source;
    const image = new ImageData(width, height);
    const to = image.data;
    const tones = new Uint32Array(TONES);

    const style = styleOf(look.style);
    const ramp = rampOf(style);
    const table = style.film ? tableOf(style.film) : null;
    const shift = look.shift / 200;
    const strength = look.strength / 100;
    const gain = 2 ** (look.exposure / 50 / 2.2);
    const contrast = 1 + look.contrast / 100;
    const depth = depthOf(look.clarity) * gain;
    const relief = look.clarity ? shapesOf(photo, source) : null;
    const clear = look.dehaze ? clearing(photo, look.dehaze, source) : null;
    const lift = look.shadows / 200;
    const pull = look.highlights / 200;
    const bend = 2 ** (-look.midtones / 50) - 1;
    const white = balanceOf(look);
    const saturation = 1 + look.saturation / 100;
    const span = levels.high - levels.low;
    const recolour = recolouring(look.swatches);
    const grade = grading(look);

    const rgb = [0, 0, 0];
    for (let p = 0, i = 0; i < from.length; p++, i += 4) {
        for (let c = 0; c < 3; c++) rgb[c] = from[i + c]! / 255;
        clear?.(rgb, p % width, Math.floor(p / width));
        let r = rgb[0]! * gain * white[0];
        let g = rgb[1]! * gain * white[1];
        let b = rgb[2]! * gain * white[2];

        const was = clamp(luma(r, g, b));
        const nudge =
            lift * (1 - was) * (1 - was) * was * 4 +
            pull * was * was +
            (relief
                ? relief[p]! * depth * Math.min(1, 6 * was * (1 - was))
                : 0);
        r = (r + nudge - 0.5) * contrast + 0.5;
        g = (g + nudge - 0.5) * contrast + 0.5;
        b = (b + nudge - 0.5) * contrast + 0.5;
        const grey = luma(r, g, b);
        r = clamp(grey + (r - grey) * saturation);
        g = clamp(grey + (g - grey) * saturation);
        b = clamp(grey + (b - grey) * saturation);

        const all = luma(r, g, b);
        const times = Math.max(0.001, all) ** bend;
        const tint = Math.min(times, times ** 0.25);
        r = clamp(all * times + (r - all) * tint);
        g = clamp(all * times + (g - all) * tint);
        b = clamp(all * times + (b - all) * tint);

        const tone = clamp((luma(r, g, b) - levels.low) / span);
        tones[Math.min(TONES - 1, Math.floor(tone * TONES))]!++;

        if (table) {
            expose(
                table,
                clamp(r + shift),
                clamp(g + shift),
                clamp(b + shift),
                rgb,
            );
            rgb[0] = r + (rgb[0]! - r) * strength;
            rgb[1] = g + (rgb[1]! - g) * strength;
            rgb[2] = b + (rgb[2]! - b) * strength;
            recolour?.(rgb);
            grade?.(rgb);
            to[i] = rgb[0]! * 255;
            to[i + 1] = rgb[1]! * 255;
            to[i + 2] = rgb[2]! * 255;
            to[i + 3] = 255;
            continue;
        }

        const at = Math.round(clamp(tone + shift) * 255) * 3;
        const red = clamp((r - Math.max(g, b)) * 3) * style.keepReds;
        const paintUp = (1 - Math.max(style.keep, red)) * strength;
        rgb[0] = r + (ramp[at]! - r) * paintUp;
        rgb[1] = g + (ramp[at + 1]! - g) * paintUp;
        rgb[2] = b + (ramp[at + 2]! - b) * paintUp;
        recolour?.(rgb);
        grade?.(rgb);

        to[i] = rgb[0]! * 255;
        to[i + 1] = rgb[1]! * 255;
        to[i + 2] = rgb[2]! * 255;
        to[i + 3] = 255;
    }
    return { image, tones };
}
