// The trichrome: three shots of one scene, red from the first, green from the second and blue from the third.
// Whatever stayed still has its own colours, and whatever moved comes apart into bright ones

import type { Deep } from './raw.ts';
import { align, greyOf, STILL, type Grey, type Shift } from './align.ts';
import { smaller } from './clarity.ts';
import { el } from './dom.ts';
import type { Mix, Size } from './frame.ts';
import type { Day } from './taken.ts';

/** the long side they're lined up at */
const LONG = 2048;
/** shots further apart in brightness than this were meant to be */
const APART = 0.6;

/** the three colours, in order */
export const LAYERS = ['#f00', '#0f0', '#00f'];

export class Mismatch extends Error {}

/** one photo as it was opened */
export interface Photograph {
    /** null before any photo is opened */
    file: File | null;
    image: ImageBitmap | HTMLCanvasElement;
    /** when it was taken, if it says */
    day: Day | null;
    /** a RAW's full range, for when it isn't merged with others */
    deep?: Deep | null;
}

/** one that's ready to be merged with others */
export interface Shot extends Photograph {
    /** a smaller copy, for its slot and for moving it about */
    small: HTMLCanvasElement;
    /** its middling brightness, 0-1 */
    light: number;
    /** how it lies over the first in the pool */
    shift: Shift;
}

/** the part of the first shot that the merged photo covers, in its pixels */
export interface Trim extends Size {
    left: number;
    top: number;
}

/** how to draw a shot over the green one, as a canvas transform */
export function placed(
    { a, b, right, down }: Shift,
    shot: Size,
    onto: Size,
): [number, number, number, number, number, number] {
    const long = Math.max(onto.width, onto.height);
    const size = long / Math.max(shot.width, shot.height);
    // the way back from the shot to the green one
    const all = (1 + a) ** 2 + b ** 2;
    const [c, s] = [((1 + a) / all) * size, (-b / all) * size];
    const x = shot.width / 2 + (right * long) / size;
    const y = shot.height / 2 + (down * long) / size;
    return [
        c,
        s,
        -s,
        c,
        onto.width / 2 - c * x + s * y,
        onto.height / 2 - s * x - c * y,
    ];
}

/** the part all of them cover, in whole pixels */
export function shared(
    all: { size: Size; how: ReturnType<typeof placed> }[],
    { width, height }: Size,
): { left: number; top: number; width: number; height: number } {
    let [left, top, right, foot] = [0, 0, width, height];
    for (const { size, how } of all) {
        const [a, b, c, d, e, f] = how;
        const at = (x: number, y: number): [number, number] => [
            a * x + c * y + e,
            b * x + d * y + f,
        ];
        const nw = at(0, 0);
        const ne = at(size.width, 0);
        const sw = at(0, size.height);
        const se = at(size.width, size.height);
        left = Math.max(left, nw[0], sw[0]);
        top = Math.max(top, nw[1], ne[1]);
        right = Math.min(right, ne[0], se[0]);
        foot = Math.min(foot, sw[1], se[1]);
    }
    // a hair over is only rounding
    left = Math.ceil(left - 0.01);
    top = Math.ceil(top - 0.01);
    return {
        left,
        top,
        width: Math.floor(right + 0.01) - left,
        height: Math.floor(foot + 0.01) - top,
    };
}

const middling = ({ data }: Grey): number => {
    const some = data.filter((_, i) => i % 37 === 0).sort();
    return some[some.length >> 1] ?? 0;
};

/** how much to dim each shot so they're as bright as the darkest, or a brighter one would tint the lot */
export function evened(lights: number[]): number[] {
    const least = Math.min(...lights);
    if (least <= APART * Math.max(...lights)) return lights.map(() => 1);
    return lights.map((v) => least / v);
}

/** in the order they were shot, going by their numbers */
export const inOrder = (files: File[]): File[] =>
    [...files].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true }),
    );

/** gets a photo ready to merge, lined up with the first; throws a Mismatch when they aren't the same shape */
export function readied(
    { file, day, image }: Photograph,
    first: Photograph,
): Shot {
    const shape = first.image.width / first.image.height;
    if (Math.abs(image.width / image.height / shape - 1) > 0.005)
        throw new Mismatch();
    const pixels = smaller(image, LONG);
    const grey = greyOf(pixels);
    const small = el('canvas');
    small.width = pixels.width;
    small.height = pixels.height;
    small.getContext('2d')?.putImageData(pixels, 0, 0);
    let shift = STILL;
    if (image !== first.image) {
        const under = greyOf(smaller(first.image, LONG));
        if (under.width === grey.width && under.height === grey.height)
            shift = align(under, grey);
    }
    return { file, day, image, small, light: middling(grey), shift };
}

/** each colour in use, with how its shot is drawn over the first */
function laid(
    pool: readonly Shot[],
    mix: Mix,
): { slot: number; shot: Shot; how: ReturnType<typeof placed> }[] {
    const first = pool[0]!.image;
    const long = Math.max(first.width, first.height);
    return mix.flatMap((layer, slot) => {
        const shot = layer && pool[layer.shot];
        if (!shot) return [];
        const how = placed(shot.shift, shot.image, first);
        how[4] += layer.x * long;
        how[5] += layer.y * long;
        return [{ slot, shot, how }];
    });
}

export const trimOf = (pool: readonly Shot[], mix: Mix): Trim =>
    shared(
        laid(pool, mix).map(({ shot, how }) => ({ size: shot.image, how })),
        pool[0]!.image,
    );

/** merges the shots onto a canvas that covers the trim, whatever its size; `quick` is for while one is being moved */
export function mixOnto(
    canvas: HTMLCanvasElement,
    pool: readonly Shot[],
    mix: Mix,
    trim: Trim,
    quick: boolean,
): void {
    const { width, height } = canvas;
    const layer = el('canvas');
    layer.width = width;
    layer.height = height;
    const ctx = canvas.getContext('2d');
    const under = layer.getContext('2d');
    if (!ctx || !under) throw new Error('no 2d canvas');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    under.imageSmoothingQuality = 'high';
    const layers = laid(pool, mix);
    const light = evened(layers.map(({ shot }) => shot.light));
    const size = width / trim.width;
    layers.forEach(({ slot, shot, how }, i) => {
        // whatever the shot doesn't reach stays black
        under.setTransform(1, 0, 0, 1, 0, 0);
        under.globalCompositeOperation = 'source-over';
        under.fillStyle = '#000';
        under.fillRect(0, 0, width, height);
        const [a, b, c, d, e, f] = how;
        under.setTransform(
            a * size,
            b * size,
            c * size,
            d * size,
            (e - trim.left) * size,
            (f - trim.top) * size,
        );
        const { image, small } = shot;
        under.drawImage(quick ? small : image, 0, 0, image.width, image.height);
        under.setTransform(1, 0, 0, 1, 0, 0);
        under.globalCompositeOperation = 'multiply';
        const tint = [0, 0, 0];
        tint[slot] = Math.round(light[i]! * 255);
        under.fillStyle = `rgb(${tint.join(' ')})`;
        under.fillRect(0, 0, width, height);
        ctx.drawImage(layer, 0, 0);
    });
    // gives its memory back at once
    layer.width = layer.height = 0;
}
