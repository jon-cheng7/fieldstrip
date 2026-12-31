// What each layer's mask covers, and what its edits do there, for the thumbnails.
// The masks match mask.glsl, and the edits layered() in develop.glsl

import { bendBy, through } from './bend.ts';
import { depthOf, shapesOf, smaller } from './clarity.ts';
import type { Size } from './frame.ts';
import {
    isLit,
    isPicture,
    LIGHT,
    type Layer,
    type Place,
    type Shape,
} from './layers.ts';
import { lighting, shown } from './light.ts';
import type { Look } from './look.ts';
import { smooth } from './recolour.ts';
import { blurred } from './trim.ts';

/** a grey picture to mask with, laid over the whole photo */
export interface Grey extends Size {
    data: Uint8Array<ArrayBuffer>;
}

/** what a mask lies on; a Photo is one */
export interface Ground {
    stage: HTMLCanvasElement;
    levels: { range: number };
}

/** the long side a picture is kept at */
export const LONG = 1024;
/** how far the most feather reaches, as a share of the long side */
const SOFTENS = 0.05;

/** the pictures alphas use, by name; the works that need one keep it too */
export const pictures = new Map<string, Grey>();

/** a picture as a mask: by its transparency if it has any, and its light if not */
export function greyOf({ width, height, data }: ImageData): Grey {
    let clear = false;
    for (let i = 3; i < data.length && !clear; i += 4) clear = data[i]! < 250;
    const grey = new Uint8Array(width * height);
    for (let p = 0, i = 0; p < grey.length; p++, i += 4)
        grey[p] = clear
            ? data[i + 3]!
            : data[i]! * 0.299 + data[i + 1]! * 0.587 + data[i + 2]! * 0.114;
    return { width, height, data: grey };
}

/** keeps a picture to mask with, and names it */
export function keepPicture(picture: Grey): string {
    const name = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    pictures.set(name, picture);
    return name;
}

/** a picture that was opened, as a mask */
export const greyFrom = (image: ImageBitmap): Grey =>
    greyOf(smaller(image, LONG));

/** the pictures a few looks need */
export function picturesIn(looks: readonly Look[]): Map<string, Grey> {
    const used = new Map<string, Grey>();
    for (const { layers } of looks)
        for (const { map } of layers.flatMap((layer) => layer.shapes)) {
            const picture = pictures.get(map);
            if (picture) used.set(map, picture);
        }
    return used;
}

const lights = new WeakMap<HTMLCanvasElement, Grey>();

/** the last softened copy of each picture, and how soft */
const softened = new WeakMap<Grey, { feather: number; picture: Grey }>();

function soften(picture: Grey, feather: number): Grey {
    const had = softened.get(picture);
    if (had?.feather === feather) return had.picture;
    const long = Math.max(picture.width, picture.height);
    const reach = Math.max(1, Math.round((feather / 100) * SOFTENS * long));
    let on: Float32Array = Float32Array.from(picture.data);
    // twice over leaves no corners in it
    for (let i = 0; i < 2; i++) on = blurred(on, picture, reach);
    const soft = { ...picture, data: Uint8Array.from(on) };
    softened.set(picture, { feather, picture: soft });
    return soft;
}

/** the photo's own light, a subject, or a picture that was opened; null when that's gone */
export function pictureOf(
    { kind, map, feather }: Shape,
    { stage, levels }: Ground,
): Grey | null {
    if (map !== LIGHT) {
        const picture = pictures.get(map) ?? null;
        const soft = kind === 'subject' && feather > 0;
        return picture && soft ? soften(picture, feather) : picture;
    }
    const known = lights.get(stage);
    if (known) return known;
    const small = smaller(stage, LONG);
    const light = greyOf(levels.range > 1 ? shown(small, levels.range) : small);
    lights.set(stage, light);
    return light;
}

/** how much of a radial is spent fading, 0-1 */
export const fadeOf = ({ feather }: Shape): number =>
    Math.max(0.02, feather / 100);

/** how much of a shape falls on a place, 0-1 */
function falling(
    shape: Shape,
    { width, height }: Size,
    ground: Ground,
): (at: Place) => number {
    const long = Math.max(width, height);
    const [wide, high] = [width / long, height / long];
    if (isPicture(shape.kind)) {
        const picture = pictureOf(shape, ground);
        if (!picture) return () => 0;
        // the light was taken after the photo was straightened, and a picture lies on it as it was
        const bend = shape.map === LIGHT ? null : bendBy(ground.stage);
        const { data } = picture;
        const within = (v: number, size: number): number =>
            Math.min(size - 1, Math.max(0, Math.floor(v * size)));
        return ({ x, y }) => {
            const [u, v] = bend ? through(bend.to, [x, y]) : [x, y];
            const row = within(v, picture.height);
            return data[row * picture.width + within(u, picture.width)]! / 255;
        };
    }
    if (shape.kind === 'linear') {
        const across = (shape.bx - shape.x) * wide;
        const down = (shape.by - shape.y) * high;
        const far = across ** 2 + down ** 2 || 1e-9;
        return ({ x, y }) => {
            const [dx, dy] = [(x - shape.x) * wide, (y - shape.y) * high];
            return 1 - smooth(0, 1, (dx * across + dy * down) / far);
        };
    }
    const turn = (shape.turn * Math.PI) / 180;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const fade = fadeOf(shape);
    return ({ x, y }) => {
        const [dx, dy] = [(x - shape.x) * wide, (y - shape.y) * high];
        const away = Math.hypot(
            (dx * c + dy * s) / shape.rx,
            (dy * c - dx * s) / shape.ry,
        );
        return 1 - smooth(1 - fade, 1, away);
    };
}

/** how much of a layer falls on each pixel of a copy this size; one that starts by subtracting starts from all of it */
export function weigh(
    { shapes, invert }: Pick<Layer, 'shapes' | 'invert'>,
    { width, height }: Size,
    size: Size,
    ground: Ground,
): Float32Array {
    const on = new Float32Array(width * height).fill(shapes[0]?.cut ? 1 : 0);
    for (const shape of shapes) {
        const falls = falling(shape, size, ground);
        for (let y = 0, p = 0; y < height; y++)
            for (let x = 0; x < width; x++, p++) {
                const v = falls({
                    x: (x + 0.5) / width,
                    y: (y + 0.5) / height,
                });
                on[p] = shape.cut ? on[p]! * (1 - v) : Math.max(on[p]!, v);
            }
    }
    return invert ? on.map((v) => 1 - v) : on;
}

const weighed = new WeakMap<HTMLCanvasElement, Map<string, Float32Array>>();
/** how many masks are remembered for a photo */
const KEPT = 24;

/** the same, remembered, as every thumbnail asks */
function weightsOf(layer: Layer, size: Size, ground: Ground): Float32Array {
    const mine = weighed.get(ground.stage) ?? new Map<string, Float32Array>();
    weighed.set(ground.stage, mine);
    const { shapes, invert } = layer;
    const as = JSON.stringify([shapes, invert, size.width, size.height]);
    const had = mine.get(as);
    if (had) return had;
    const on = weigh(layer, size, size, ground);
    if (mine.size >= KEPT) mine.clear();
    mine.set(as, on);
    return on;
}

export interface Layering {
    /** how much of the filter shows at each pixel, 0-1; null for all of it. The highest layer that changes it decides */
    filter: Float32Array | null;
    /** does the layers' light and colour to a pixel's rgb, 0-1, from the lowest up */
    light: ((rgb: number[], p: number) => void) | null;
}

export function layering(look: Look, size: Size, ground: Ground): Layering {
    const shows = look.layers.filter((layer) => !layer.hidden);
    const filters = shows.filter((layer) => layer.edits.filter !== 100);
    const filter = filters.length
        ? new Float32Array(size.width * size.height).fill(1)
        : null;
    for (const layer of filters) {
        const on = weightsOf(layer, size, ground);
        const much = layer.edits.filter / 100;
        on.forEach((v, p) => (filter![p]! += (much - filter![p]!) * v));
    }
    const lit = shows.filter(isLit).map((layer) => {
        const { clarity, exposure } = layer.edits;
        return {
            on: weightsOf(layer, size, ground),
            light: lighting(layer.edits, 1),
            relief: clarity ? shapesOf(ground.stage, size) : null,
            depth: depthOf(clarity) * 2 ** (exposure / 50 / 2.2),
        };
    });
    const now = [0, 0, 0];
    return {
        filter,
        light: lit.length
            ? (rgb, p) => {
                  for (const { on, light, relief, depth } of lit) {
                      const much = on[p]!;
                      if (!much) continue;
                      for (let c = 0; c < 3; c++)
                          now[c] = Math.min(1, Math.max(0, rgb[c]!));
                      light(now, relief ? relief[p]! * depth : 0);
                      for (let c = 0; c < 3; c++)
                          rgb[c]! += (now[c]! - rgb[c]!) * much;
                  }
              }
            : null,
    };
}

/** how much each place moves in a long exposure or a split, 0-1: none of the subject, or only it. Matches moves() in develop.glsl */
export function stirred(
    { layers, subject, subjectOnly }: Look,
    size: Size,
    ground: Ground,
): (x: number, y: number) => number {
    const layer = layers.find(({ id }) => id === subject);
    if (!layer) return () => 1;
    const on = weightsOf(layer, size, ground);
    const { width, height } = size;
    const within = (v: number, most: number): number =>
        Math.min(most - 1, Math.max(0, Math.floor(v)));
    return (x, y) => {
        const v = on[within(y, height) * width + within(x, width)]!;
        return subjectOnly ? v : 1 - v;
    };
}
