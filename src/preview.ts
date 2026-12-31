// Paints a look onto a small copy of the photo, without its grain or glow, for the thumbnails and the tone chart.
// The colours match develop.glsl, which paints the photo itself

import { depthOf, shapesOf } from './clarity.ts';
import { expose, tableOf } from './films.ts';
import { grading } from './grade.ts';
import { clearing } from './haze.ts';
import { lighting } from './light.ts';
import type { Look } from './look.ts';
import { layering } from './masks.ts';
import { recolouring } from './recolour.ts';
import {
    hushed,
    leavesOf,
    rimOf,
    rimsOf,
    solarised,
    turnOf,
} from './solarise.ts';
import { ownLight, styleOf, type Style } from './styles.ts';

export const TONES = 64;

/** where a photo's real black and white sit, 0-1 */
export interface Levels {
    low: number;
    high: number;
    /** the middle tone once those are black and white, 0-1 */
    middle: number;
    /** how bright a full 1 in the photo is: past 1, which is white, for a RAW */
    range: number;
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
/** by the cube they came from */
const filmRamps = new WeakMap<Uint8Array, Float32Array>();

/** a style's colours as 256 rgb triples, 0-1; for a film, what it makes of plain greys */
export function rampOf(style: Style, look: Look, middle = 0.5): Float32Array {
    if (style.solar) return solarised(look, middle);
    const table = style.film ? tableOf(style.film, look) : null;
    const known = table ? filmRamps.get(table) : ramps.get(style.id);
    if (known) return known;
    const ramp = new Float32Array(256 * 3);
    if (table) {
        const rgb = [0, 0, 0];
        for (let i = 0; i < 256; i++) {
            expose(table, i / 255, i / 255, i / 255, rgb);
            ramp.set(rgb, i * 3);
        }
        filmRamps.set(table, ramp);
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

/** the lightest of a style's colours */
export function lightestOf(style: Style, look: Look): Float32Array {
    const ramp = rampOf(style, look);
    let best = 0;
    let most = -1;
    for (let i = 0; i < ramp.length; i += 3) {
        const tone = luma(ramp[i]!, ramp[i + 1]!, ramp[i + 2]!);
        if (tone >= most) [best, most] = [i, tone];
    }
    return ramp.slice(best, best + 3);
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
    let half = 0;
    for (let sum = counts[0]!; sum < px.length / 8;) sum += counts[++half]!;
    return {
        low: low / 255,
        high: high / 255,
        middle: clamp((half - low) / (high - low)),
        range: 1,
    };
}

/** the colour a tone ends up as, for the histogram */
export function toneColour(look: Look, tone: number, middle?: number): string {
    const style = styleOf(look.style);
    const ramp = rampOf(style, look, middle);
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
    const ramp = rampOf(style, look, levels.middle);
    const table = style.film ? tableOf(style.film, look) : null;
    const shift = look.shift / 200;
    const strength = look.strength / 100;
    const gain = 2 ** (look.exposure / 50 / 2.2);
    const depth = depthOf(look.clarity) * gain * levels.range;
    const relief = look.clarity ? shapesOf(photo, source) : null;
    const clear = look.dehaze ? clearing(photo, look.dehaze, source) : null;
    const light = lighting(look, levels.range);
    const span = levels.high - levels.low;
    const own = ownLight(style);
    const recolour = recolouring(look.swatches);
    const grade = grading(look);
    const layers = layering(look, source, { stage: photo, levels });

    const rgb = [0, 0, 0];
    /** puts a place's light in `rgb` */
    const lightUp = (p: number): void => {
        for (let c = 0; c < 3; c++) rgb[c] = from[p * 4 + c]! / 255;
        clear?.(rgb, p % width, Math.floor(p / width));
        light(rgb, relief ? relief[p]! * depth : 0);
    };

    const turn = turnOf(look, levels.middle);
    let rims: Float32Array | null = null;
    if (style.solar && look.rim) {
        const all = new Float32Array(width * height).map((_, p) => {
            lightUp(p);
            const tone = luma(rgb[0]!, rgb[1]!, rgb[2]!);
            return clamp(clamp((tone - levels.low) / span) + shift);
        });
        rims = rimsOf(all, width, height, turn, rimOf(look));
    }
    const glowing = Math.round(turn * 255) * 3;
    const leaves = style.solar ? leavesOf(source) : null;

    for (let p = 0, i = 0; i < from.length; p++, i += 4) {
        lightUp(p);
        const [r, g, b] = rgb as [number, number, number];

        const tone = clamp((luma(r, g, b) - levels.low) / span);
        const seen = own ? luma(r, g, b) : tone;
        tones[Math.min(TONES - 1, Math.floor(seen * TONES))]!++;

        const filter = strength * (layers.filter?.[p] ?? 1);
        if (table) {
            const placed = (v: number): number =>
                clamp((own ? v : (v - levels.low) / span) + shift);
            expose(table, placed(r), placed(g), placed(b), rgb);
            rgb[0] = r + (rgb[0]! - r) * filter;
            rgb[1] = g + (rgb[1]! - g) * filter;
            rgb[2] = b + (rgb[2]! - b) * filter;
            recolour?.(rgb);
            grade?.(rgb);
            layers.light?.(rgb, p);
            to[i] = rgb[0]! * 255;
            to[i + 1] = rgb[1]! * 255;
            to[i + 2] = rgb[2]! * 255;
            to[i + 3] = 255;
            continue;
        }

        const at = Math.round(clamp(tone + shift) * 255) * 3;
        const red = clamp((r - Math.max(g, b)) * 3) * style.keepReds;
        const paintUp = (1 - Math.max(style.keep, red)) * filter;
        const leaf = leaves ? leaves[p]! : 0;
        const rim = rims ? rims[p]! * (1 - leaf) : 0;
        const quiet = leaf
            ? Math.round(hushed(clamp(tone + shift), turn) * 255) * 3
            : at;
        const inked = (own: number, c: number): number => {
            const ink =
                ramp[at + c]! + (ramp[quiet + c]! - ramp[at + c]!) * leaf;
            const lit = ink + (1 - ink) * rim * ramp[glowing + c]!;
            return own + (lit - own) * paintUp;
        };
        rgb[0] = inked(r, 0);
        rgb[1] = inked(g, 1);
        rgb[2] = inked(b, 2);
        recolour?.(rgb);
        grade?.(rgb);
        layers.light?.(rgb, p);

        to[i] = rgb[0]! * 255;
        to[i + 1] = rgb[1]! * 255;
        to[i + 2] = rgb[2]! * 255;
        to[i + 3] = 255;
    }
    return { image, tones };
}
