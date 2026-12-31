// Draws the camera in chunky pixels: flat light, dithered shading, an inked outline

import { rgbOf, type Finish } from './finish.ts';
import {
    BUILDS,
    type Part,
    type PartName,
    type Tint,
    type Vec,
} from './model.ts';

export interface Pose {
    /** how far apart the camera is, 0-1 */
    apart: number;
    yaw: number;
    tilt: number;
    /** the space to fill, in pixels: its middle, then its size */
    x: number;
    y: number;
    wide: number;
    high: number;
}

export interface Drawn {
    image: ImageData;
    /** each part's label point, in pixels */
    pins: Map<PartName, [number, number]>;
    partAt(x: number, y: number): PartName | null;
}

type Tints = Record<Exclude<Tint, number | 'gap'>, Vec>;

function tintsOf(finish: Finish): Tints {
    const leather = rgbOf(finish.leather);
    const ink = rgbOf(finish.ink);
    const plain: Tints = {
        metal: rgbOf(finish.pale),
        trim: rgbOf(finish.mid),
        leather,
        dark: [74, 44, 16],
        lens: [95, 157, 184],
        knob: rgbOf(finish.accent),
        film: rgbOf(finish.accentDark),
        hole: leather.map((v, i) => v * 0.35 + ink[i]! * 0.4) as Vec,
    };
    const own = Object.entries(finish.camera ?? {});
    return {
        ...plain,
        ...Object.fromEntries(own.map(([part, hex]) => [part, rgbOf(hex)])),
    };
}

const SUN: Vec = [-0.38, 0.8, 0.46];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (t: number): number => t * t * (3 - 2 * t);
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** dark, plain and lit versions of a colour */
function shades(colour: Vec, ink: Vec): Vec[] {
    return [
        colour.map((v, i) => v * 0.25 + ink[i]! * 0.6) as Vec,
        colour,
        colour.map((v) => v + (255 - v) * 0.45) as Vec,
    ];
}

/** `lifts` raises parts out of line, in the order of ORDER; `only` draws one part by itself, and `parts` something other than the finish's camera */
export function drawCamera(
    width: number,
    height: number,
    pose: Pose,
    lifts: number[],
    held: PartName | null,
    bands: Vec[],
    finish: Finish,
    only?: PartName,
    parts: readonly Part[] = BUILDS[finish.build],
): Drawn {
    const tints = tintsOf(finish);
    const ink = rgbOf(finish.ink);
    const unwound = tints.trim.map((v, i) => v * 0.35 + ink[i]! * 0.65) as Vec;
    const [cy, sy] = [Math.cos(pose.yaw), Math.sin(pose.yaw)];
    const [ct, st] = [Math.cos(pose.tilt), Math.sin(pose.tilt)];
    const right: Vec = [cy, 0, -sy];
    const up: Vec = [-sy * st, ct, -cy * st];
    const ahead: Vec = [-sy * ct, -st, -cy * ct];

    const along = parts.map((part) => {
        const gone = ease(clamp(pose.apart * 1.28 - part.wait));
        return part.shut + (part.out - part.shut) * gone;
    });

    // measure it first, without the lifts, so picking a part up doesn't resize it
    let [left, base, far, top] = [Infinity, Infinity, -Infinity, -Infinity];
    parts.forEach((part, i) => {
        if (only && part.name !== only) return;
        for (const { points } of part.pieces)
            for (let p = 0; p < points.length; p += 3) {
                const at: Vec = [
                    points[p]!,
                    points[p + 1]!,
                    points[p + 2]! + along[i]!,
                ];
                const x = dot(at, right);
                const y = dot(at, up);
                if (x < left) left = x;
                if (x > far) far = x;
                if (y < base) base = y;
                if (y > top) top = y;
            }
    });
    const scale = Math.min(pose.wide / (far - left), pose.high / (top - base));
    const midX = pose.x - ((left + far) / 2) * scale;
    const midY = pose.y + ((base + top) / 2) * scale;

    const size = width * height;
    const depth = new Float32Array(size).fill(Infinity);
    const face = new Int32Array(size).fill(-1);
    // the same for clicks, which see the gaps too
    const touchDepth = new Float32Array(size).fill(Infinity);
    const touch = new Int32Array(size).fill(-1);
    const normals: Vec[] = [];
    /** which piece and shades each face belongs to */
    const pieceOf: number[] = [];
    const shadesOf: Vec[][] = [];

    const sx = [0, 0, 0];
    const syy = [0, 0, 0];
    const sz = [0, 0, 0];
    let pieces = 0;
    parts.forEach((part, i) => {
        if (only && part.name !== only) return;
        // red film is film in hand
        const own =
            part.name === 'film' && held !== 'film'
                ? { ...tints, knob: tints.leather, film: unwound }
                : tints;
        for (const { tint, points } of part.pieces) {
            const mine =
                held === part.name && (tint === 'metal' || tint === 'trim');
            const colour =
                typeof tint === 'number'
                    ? (bands[tint] ?? ink)
                    : tint === 'gap'
                      ? ink
                      : mine
                        ? tints.knob
                        : own[tint];
            const tones = shades(colour, ink);
            // the filter's bands are one sheet of glass, with no lines between
            if (typeof tint !== 'number' || tint === 0) pieces++;
            for (let p = 0; p < points.length; p += 9) {
                for (let k = 0; k < 3; k++) {
                    const at: Vec = [
                        points[p + k * 3]!,
                        points[p + k * 3 + 1]! + lifts[i]!,
                        points[p + k * 3 + 2]! + along[i]!,
                    ];
                    sx[k] = midX + dot(at, right) * scale;
                    syy[k] = midY - dot(at, up) * scale;
                    sz[k] = dot(at, ahead);
                }
                const [x0, x1, x2] = sx as Vec;
                const [y0, y1, y2] = syy as Vec;
                const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
                if (Math.abs(area) < 1e-6) continue;

                const a: Vec = [
                    points[p + 3]! - points[p]!,
                    points[p + 4]! - points[p + 1]!,
                    points[p + 5]! - points[p + 2]!,
                ];
                const b: Vec = [
                    points[p + 6]! - points[p]!,
                    points[p + 7]! - points[p + 1]!,
                    points[p + 8]! - points[p + 2]!,
                ];
                const n: Vec = [
                    a[1] * b[2] - a[2] * b[1],
                    a[2] * b[0] - a[0] * b[2],
                    a[0] * b[1] - a[1] * b[0],
                ];
                // always the side facing us, so pipes are lit inside too
                const long =
                    Math.hypot(...n) * (dot(n, ahead) > 0 ? -1 : 1) || 1;
                const id = normals.length;
                normals.push([n[0] / long, n[1] / long, n[2] / long]);
                pieceOf.push(pieces);
                shadesOf.push(tones);

                const fromX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
                const toX = Math.min(
                    width - 1,
                    Math.ceil(Math.max(x0, x1, x2)),
                );
                const fromY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
                const toY = Math.min(
                    height - 1,
                    Math.ceil(Math.max(y0, y1, y2)),
                );
                for (let y = fromY; y <= toY; y++)
                    for (let x = fromX; x <= toX; x++) {
                        const px = x + 0.5;
                        const py = y + 0.5;
                        const u =
                            ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) /
                            area;
                        const v =
                            ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) /
                            area;
                        const w = 1 - u - v;
                        if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
                        const z = u * sz[0]! + v * sz[1]! + w * sz[2]!;
                        const at = y * width + x;
                        if (z < touchDepth[at]!) {
                            touchDepth[at] = z;
                            touch[at] = i;
                        }
                        if (tint === 'gap' || z >= depth[at]!) continue;
                        depth[at] = z;
                        face[at] = id;
                    }
            }
        }
    });

    const image = new ImageData(width, height);
    const to = image.data;
    for (let y = 0, at = 0; y < height; y++)
        for (let x = 0; x < width; x++, at++) {
            const id = face[at]!;
            if (id < 0) continue;
            const n = normals[id]!;
            const inked = (beside: number, inside: boolean): boolean => {
                const other = inside ? face[beside]! : -1;
                return (
                    other < 0 ||
                    (other !== id &&
                        (pieceOf[other] !== pieceOf[id] ||
                            Math.abs(depth[beside]! - depth[at]!) > 0.35 ||
                            dot(n, normals[other]!) < 0.55))
                );
            };
            const edge =
                inked(at + 1, x + 1 < width) ||
                inked(at + width, y + 1 < height) ||
                (x > 0 ? face[at - 1]! < 0 : true) ||
                (y > 0 ? face[at - width]! < 0 : true);
            let colour = ink;
            if (!edge) {
                const lit =
                    clamp(0.12 + 0.8 * Math.max(0, dot(n, SUN))) * 1.999;
                const step = Math.floor(lit);
                const more =
                    lit - step > (BAYER[(y & 3) * 4 + (x & 3)]! + 0.9) / 16;
                colour = shadesOf[id]![step + (more ? 1 : 0)]!;
            }
            to[at * 4] = colour[0];
            to[at * 4 + 1] = colour[1];
            to[at * 4 + 2] = colour[2];
            to[at * 4 + 3] = 255;
        }

    const pins = new Map<PartName, [number, number]>();
    parts.forEach((part, i) => {
        if (pins.has(part.name)) return;
        const at: Vec = [
            part.pin[0],
            part.pin[1] + lifts[i]!,
            part.pin[2] + along[i]!,
        ];
        pins.set(part.name, [
            midX + dot(at, right) * scale,
            midY - dot(at, up) * scale,
        ]);
    });
    return {
        image,
        pins,
        partAt: (x, y) => {
            if (x < 0 || y < 0 || x >= width || y >= height) return null;
            const part = touch[Math.floor(y) * width + Math.floor(x)]!;
            return part < 0 ? null : parts[part]!.name;
        },
    };
}
