// Solarise's tones, after prints flashed with light while they developed:
// darks stay dark, one middle tone glows, and whatever is lighter falls to black.
// Outlines glow where an edge passes through that tone, and leaves are kept quiet, or they'd be all outlines.
// rimAt() and leafAt() in develop.glsl match rimsOf() and leavesOf() here

import { blur } from './clarity.ts';
import type { Look } from './look.ts';
import { labOf, smooth, unlab } from './recolour.ts';

/** the tint it starts from, once it has one */
export const COPPER = '#d0804a';

export type Solar = Pick<Look, 'turn' | 'toned'>;

/** how far apart the tones either side of an outline are read, as a share of the long side */
export const APART = 1 / 520;
/** how strongly the Glow slider lights the outlines at its most */
const BRIGHTEST = 1.2;
/** how far round a place counts towards it being among leaves, as a share of the long side */
export const AMONG = 0.035;
/** how light a leaf can get, next to the tone that glows */
const HUSH = 0.5;
/** ramps kept, for dragging back and forth */
const KEPT = 12;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** the tone that glows: the photo's own middle one, until Turn moves it */
export function turnOf({ turn }: Solar, middle: number): number {
    const start = Math.min(0.68, Math.max(0.3, middle));
    return turn < 0
        ? mix(start, 0.08, -turn / 100)
        : mix(start, 0.95, turn / 100);
}

export const rimOf = ({ rim }: Look): number => (rim / 100) * BRIGHTEST;

function made(look: Solar, middle: number): Float32Array {
    const at = turnOf(look, middle);
    const fall = Math.max(0.12, (1 - at) * 0.8);
    const [, a, b] = look.toned ? tintOf(look.toned) : ([0, 0, 0] as const);
    const ramp = new Float32Array(256 * 3);
    const rgb = [0, 0, 0];
    for (let i = 0; i < 256; i++) {
        const tone = i / 255;
        const grey =
            tone < at
                ? mix(0.06, 0.9, (tone / at) ** 1.5)
                : mix(0.9, 0.03, smooth(0, fall, tone - at));
        if (look.toned) {
            const [L] = labOf(grey, grey, grey);
            unlab(L, a * L, b * L, rgb);
        } else rgb.fill(grey);
        ramp.set(rgb, i * 3);
    }
    return ramp;
}

/** a tint's lightness, and its colour for how light it is */
function tintOf(hex: string): readonly [number, number, number] {
    const [r, g, b] = [1, 3, 5].map(
        (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
    ) as [number, number, number];
    const [L, A, B] = labOf(r, g, b);
    const by = Math.max(L, 0.25);
    return [L, A / by, B / by];
}

const known = new Map<string, Float32Array>();

/** what Solarise turns each tone into, as 256 rgb triples */
export function solarised(look: Solar, middle: number): Float32Array {
    const key = JSON.stringify([look.turn, look.toned, middle]);
    const ramp = known.get(key) ?? made(look, middle);
    // the ones used last stay longest
    known.delete(key);
    known.set(key, ramp);
    if (known.size > KEPT) known.delete(known.keys().next().value!);
    return ramp;
}

/** where on the ramp a tone goes when it's a leaf: the dark side only */
export const hushed = (tone: number, at: number): number =>
    at * (tone * HUSH) ** (1 / 1.5);

/** how much each place is among leaves, 0-1; goes by the photo as it was taken */
export function leavesOf({ data, width, height }: ImageData): Float32Array {
    const softened = (share: number): Float32Array[] => {
        const far = Math.max(1, Math.round(Math.max(width, height) * share));
        return [0, 1, 2].map((c) => {
            const plain = new Float32Array(width * height).map(
                (_, p) => data[p * 4 + c]! / 255,
            );
            return blur(blur(plain, width, height, far), width, height, far);
        });
    };
    const near = softened(APART);
    const wide = softened(AMONG);
    return new Float32Array(width * height).map((_, p) => {
        const [r, g, b] = [wide[0]![p]!, wide[1]![p]!, wide[2]![p]!];
        const most = Math.max(r, g, b) + 0.02;
        const [red, green] = [near[0]![p]!, near[1]![p]!];
        return (
            smooth(0, 0.12, (g - b) / most) *
            smooth(-0.02, 0.06, (g - r) / most) *
            // skin in front of leaves isn't one
            smooth(-0.14, -0.04, (green - red) / (Math.max(red, green) + 0.02))
        );
    });
}

/** how brightly each place's outline glows, 0-1; `at` is the tone that glows */
export function rimsOf(
    tones: Float32Array,
    width: number,
    height: number,
    at: number,
    rim: number,
): Float32Array {
    const far = Math.max(1, Math.round(Math.max(width, height) * APART));
    const soft = blur(blur(tones, width, height, far), width, height, far);
    return Float32Array.from(soft, (tone, i) => {
        const x = i % width;
        const y = Math.floor(i / width);
        const near = (dx: number, dy: number): number =>
            soft[
                Math.min(height - 1, Math.max(0, y + dy)) * width +
                    Math.min(width - 1, Math.max(0, x + dx))
            ]!;
        const steep = Math.hypot(
            near(far, 0) - near(-far, 0),
            near(0, far) - near(0, -far),
        );
        const off = (tone - at) / Math.max(0.05, steep * 0.7);
        return Math.min(
            1,
            Math.exp(-off * off) * smooth(0.05, 0.2, steep) * rim,
        );
    });
}
