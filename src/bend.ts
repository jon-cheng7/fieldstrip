// Perspective: the photo tipped about its middle, as if the camera had been aimed straighter. Places are shares of its width and height,
// and it's enlarged just enough to leave no blank edges, so everything after this sees a whole photo

import { smaller } from './clarity.ts';
import { el, pen } from './dom.ts';
import type { Size } from './frame.ts';
import type { Photo } from './photo.ts';

/** degrees: x above 0 brings the photo's left side nearer, y its top */
export interface Tip {
    x: number;
    y: number;
}

export const FLAT: Tip = { x: 0, y: 0 };
export const MOST_TIP = 30;
/** how far off the camera was, in the photo's long sides; about a 35mm lens */
const AWAY = 1;
/** degrees for a drag as long as the photo */
const PER_DRAG = 60;
/** how much of a drag has to go sideways before it counts, by how far it goes the other way */
const STRAY = 0.2;
/** degrees from flat that count as flat */
const CATCH = 0.7;

type Point = [number, number];
/** by column, as the graphics card likes it */
type Grid = [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
];

export interface Bend {
    /** from a place in the straightened photo to one in the photo as it was */
    to: Grid;
    back: Grid;
    /** the most the photo is enlarged anywhere */
    most: number;
    /** `to`'s determinant, for working that out place by place */
    area: number;
}

export const isTipped = ({ x, y }: Tip): boolean => x !== 0 || y !== 0;

/** on the photo, or not far off it; further out, a tip can throw a place anywhere */
export const isNear = ({ x, y }: { x: number; y: number }): boolean =>
    Math.abs(x - 0.5) <= 0.75 && Math.abs(y - 0.5) <= 0.75;

export function through(g: Grid, [x, y]: Point): Point {
    const z = g[2] * x + g[5] * y + g[8];
    return [(g[0] * x + g[3] * y + g[6]) / z, (g[1] * x + g[4] * y + g[7]) / z];
}

/** where the photo's corners end up, clockwise from its top left, once it's enlarged to fill the frame */
function cornersOf(tip: Tip, { width, height }: Size): Point[] {
    const long = Math.max(width, height);
    const [x, y] = [(tip.x * Math.PI) / 180, (tip.y * Math.PI) / 180];
    const [cx, sx] = [Math.cos(x), Math.sin(x)];
    const [cy, sy] = [Math.cos(y), Math.sin(y)];
    /** a place measured from the middle, seen by the camera once it has turned */
    const seen = (x: number, y: number): Point => {
        const [px, py] = [(x * width) / long, (y * height) / long];
        const high = py * cy - AWAY * sy;
        const deep = py * sy + AWAY * cy;
        const across = px * cx - deep * sx;
        const far = px * sx + deep * cx;
        return [
            ((across / far) * long) / width,
            ((high / far) * long) / height,
        ];
    };
    const middle = seen(0, 0);
    const at = [
        seen(-0.5, -0.5),
        seen(0.5, -0.5),
        seen(0.5, 0.5),
        seen(-0.5, 0.5),
    ].map(([x, y]): Point => [x - middle[0], y - middle[1]]);
    let grow = 0;
    at.forEach(([x, y], i) => {
        const [u, v] = at[(i + 1) % 4]!;
        // straight out from this side
        const [nx, ny] = [v - y, x - u];
        const needs = (Math.abs(nx) + Math.abs(ny)) / 2;
        grow = Math.max(grow, needs / (nx * x + ny * y));
    });
    return at.map(([x, y]) => [x * grow + 0.5, y * grow + 0.5]);
}

/** null when it's flat */
export function bendOf(tip: Tip, size: Size): Bend | null {
    if (!isTipped(tip)) return null;
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = cornersOf(tip, size) as [
        Point,
        Point,
        Point,
        Point,
    ];
    // the whole square onto four points
    const [sx, sy] = [x0 - x1 + x2 - x3, y0 - y1 + y2 - y3];
    const [ax, ay, bx, by] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2];
    const all = ax * by - bx * ay;
    const g = (sx * by - bx * sy) / all;
    const h = (ax * sy - sx * ay) / all;
    const back: Grid = [
        x1 - x0 + g * x1,
        y1 - y0 + g * y1,
        g,
        x3 - x0 + h * x3,
        y3 - y0 + h * y3,
        h,
        x0,
        y0,
        1,
    ];
    const [a, d, , b, e, , c, f] = back;
    // turned inside out, and scaled so that its middle is 1 deep
    const raw: Grid = [
        e - f * h,
        f * g - d,
        d * h - e * g,
        c * h - b,
        a - c * g,
        b * g - a * h,
        b * f - c * e,
        c * d - a * f,
        a * e - b * d,
    ];
    const deep = (raw[2] + raw[5]) / 2 + raw[8];
    const to = raw.map((v) => v / deep) as Grid;
    const area =
        to[0] * (to[4] * to[8] - to[7] * to[5]) -
        to[3] * (to[1] * to[8] - to[7] * to[2]) +
        to[6] * (to[1] * to[5] - to[4] * to[2]);
    const depths = [to[8], to[2] + to[8], to[5] + to[8], to[2] + to[5] + to[8]];
    const most = Math.sqrt(Math.max(...depths) ** 3 / Math.abs(area));
    return { to, back, most, area };
}

/** an even grid on the photo as it was, bent along with it: each line's two ends */
export function bentGrid(
    tip: Tip,
    size: Size,
    squares: number,
): [Point, Point][] {
    const bend = bendOf(tip, size);
    const at = (x: number, y: number): Point =>
        bend ? through(bend.back, [x, y]) : [x, y];
    return Array.from({ length: squares + 1 }, (_, i) => i / squares).flatMap(
        (v): [Point, Point][] => [
            [at(v, 0), at(v, 1)],
            [at(0, v), at(1, v)],
        ],
    );
}

/** tipped further by a drag, in photo pixels: down brings its top nearer, and right its left side */
export function tipped(tip: Tip, size: Size, dx: number, dy: number): Tip {
    const per = PER_DRAG / Math.max(size.width, size.height);
    const turn = (from: number, along: number, other: number): number => {
        const far = Math.max(0, Math.abs(along) - STRAY * Math.abs(other));
        const to = from + Math.sign(along) * far * per;
        const held = Math.min(MOST_TIP, Math.max(-MOST_TIP, to));
        return Math.abs(held) < CATCH ? 0 : Math.round(held * 10) / 10;
    };
    return { x: turn(tip.x, dx, dy), y: turn(tip.y, dy, dx) };
}

/** keeps a place on the same thing when the photo is tipped */
export function carried<T extends { x: number; y: number }>(
    spot: T,
    size: Size,
    was: Tip,
    now: Tip,
): T {
    const from = bendOf(was, size);
    const onto = bendOf(now, size);
    let at: Point = [spot.x, spot.y];
    if (from) at = through(from.to, at);
    if (onto) at = through(onto.back, at);
    return { ...spot, x: at[0], y: at[1] };
}

function bentImage(image: ImageData, { to }: Bend): ImageData {
    const { width, height, data } = image;
    const made = new ImageData(width, height);
    const within = (v: number, size: number): number =>
        Math.min(size - 1, Math.max(0, v));
    for (let y = 0, i = 0; y < height; y++)
        for (let x = 0; x < width; x++, i += 4) {
            const at = through(to, [(x + 0.5) / width, (y + 0.5) / height]);
            const px = within(at[0] * width - 0.5, width);
            const py = within(at[1] * height - 0.5, height);
            const [left, top] = [Math.floor(px), Math.floor(py)];
            const [fx, fy] = [px - left, py - top];
            const a = (top * width + left) * 4;
            const b = left + 1 < width ? a + 4 : a;
            const down = top + 1 < height ? width * 4 : 0;
            for (let c = 0; c < 3; c++) {
                const high = data[a + c]! * (1 - fx) + data[b + c]! * fx;
                const low =
                    data[a + down + c]! * (1 - fx) + data[b + down + c]! * fx;
                made.data[i + c] = high * (1 - fy) + low * fy;
            }
            made.data[i + 3] = 255;
        }
    return made;
}

/** how each straightened copy was bent */
const bends = new WeakMap<HTMLCanvasElement, Bend>();

/** null for a copy that never was */
export const bendBy = (stage: HTMLCanvasElement): Bend | null =>
    bends.get(stage) ?? null;

let last: { photo: Photo; as: string; bent: Photo } | null = null;

/** the photo with its small copies straightened; the engine does the big ones itself */
export function bent(photo: Photo, tip: Tip): Photo {
    const bend = bendOf(tip, photo);
    if (!bend) return photo;
    const as = `${tip.x} ${tip.y}`;
    if (last?.photo === photo && last.as === as) return last.bent;
    const small = bentImage(smaller(photo.stage, 1024), bend);
    const stage = el('canvas');
    stage.width = small.width;
    stage.height = small.height;
    pen(stage).putImageData(small, 0, 0);
    bends.set(stage, bend);
    const made = {
        ...photo,
        stage,
        sample: bentImage(photo.sample, bend),
        thumb: bentImage(photo.thumb, bend),
    };
    last = { photo, as, bent: made };
    return made;
}
