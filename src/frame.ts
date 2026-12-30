// Framing: how the photo is turned, flipped, tilted and cropped. Angles go clockwise

import { FLAT, type Tip } from './bend.ts';
import { BARE, type Border } from './border.ts';
import { UNDATED, type Stamp } from './stamp.ts';

/** width to height. Instagram's are 1:1, 4:5, 3:4 and 1.91:1 for posts, and 9:16 for stories and reels */
export const RATIOS = [
    '1:1',
    '4:5',
    '3:4',
    '9:16',
    '3:2',
    '16:9',
    '1.91:1',
] as const;
export type Ratio = (typeof RATIOS)[number];
export type Shape = 'free' | Ratio;

/** the crop's middle, measured from the photo's, and its size, as shares of the turned photo */
export interface Crop {
    x: number;
    y: number;
    w: number;
    h: number;
}

/** one colour of a trichrome */
export interface Layer {
    /** which of the photo's shots it comes from */
    shot: number;
    /** how far it was moved by hand after being lined up, in long sides */
    x: number;
    y: number;
}

/** red, green and blue; null for a colour left out */
export type Mix = [Layer | null, Layer | null, Layer | null];

export interface Frame {
    /** the shots its colours come from; null for an ordinary photo */
    mix: Mix | null;
    /** the perspective, put right before anything else, so the rest sees a straightened photo */
    tip: Tip;
    /** quarter turns, 0-3 */
    turns: number;
    /** flipped left to right, before it is turned */
    mirror: boolean;
    /** degrees */
    tilt: number;
    /** of each page */
    shape: Shape;
    /** a free crop that keeps the proportions it has */
    locked: boolean;
    /** side by side, saved apart: a carousel you swipe across */
    pages: 1 | 2;
    crop: Crop;
    /** the free crop from before a shape was picked, for going back to */
    loose: Crop;
    /** goes round the crop */
    border: Border;
    /** the date in its corner */
    stamp: Stamp;
}

export interface Size {
    width: number;
    height: number;
}

/** a rectangle in photo pixels, measured from the crop's middle */
export interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

/** the framed picture, and how to find each of its pixels: photo = from + turn * pixel */
export interface Framed extends Size {
    from: [number, number];
    /** by column, as the graphics card likes it */
    turn: [number, number, number, number];
}

export const WHOLE: Frame = {
    mix: null,
    tip: FLAT,
    turns: 0,
    mirror: false,
    tilt: 0,
    shape: 'free',
    locked: false,
    pages: 1,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    loose: { x: 0, y: 0, w: 1, h: 1 },
    border: BARE,
    stamp: UNDATED,
};

export const MOST_TILT = 20;
/** the smallest crop, as a share of the photo's short side */
const LEAST = 0.05;

const wrap4 = (n: number): number => ((n % 4) + 4) % 4;
const spin = (x: number, y: number, degrees: number): [number, number] => {
    const c = Math.cos((degrees * Math.PI) / 180);
    const s = Math.sin((degrees * Math.PI) / 180);
    return [x * c - y * s, x * s + y * c];
};

/** the photo's size once turned */
const turnedSize = ({ width, height }: Size, { turns }: Frame): Size =>
    turns % 2 ? { width: height, height: width } : { width, height };

/** the crop in photo pixels, pulled in until the tilted photo covers it */
function cropOf(size: Size, frame: Frame): Size & { x: number; y: number } {
    const { width: W, height: H } = turnedSize(size, frame);
    const { crop, tilt } = frame;
    const c = Math.abs(Math.cos((tilt * Math.PI) / 180));
    const s = Math.abs(Math.sin((tilt * Math.PI) / 180));
    const [x, y, w, h] = [crop.x * W, crop.y * H, crop.w * W, crop.h * H];
    const fit = Math.min(
        1,
        (W - 2 * Math.abs(x)) / (w * c + h * s),
        (H - 2 * Math.abs(y)) / (w * s + h * c),
    );
    return { x, y, width: w * fit, height: h * fit };
}

/** undoes the quarter turns and the flip; exact, so an untilted photo stays pixel for pixel */
function unturned(frame: Frame, x: number, y: number): [number, number] {
    const [a, b] = (
        [
            [x, y],
            [y, -x],
            [-x, -y],
            [-y, x],
        ] as const
    )[wrap4(frame.turns)]!;
    return [frame.mirror ? -a : a, b];
}

/** keeps the crop on the same part of the picture once the photo is trimmed differently;
 *  `right` and `down` are how far the photo's middle moved, in photo pixels */
export function recropped(
    frame: Frame,
    was: Size,
    now: Size,
    right: number,
    down: number,
): Frame {
    const [W, H] = [turnedSize(was, frame), turnedSize(now, frame)];
    const dx = frame.mirror ? right : -right;
    const [x, y] = (
        [
            [dx, -down],
            [down, dx],
            [-dx, down],
            [-down, -dx],
        ] as const
    )[wrap4(frame.turns)]!;
    const moved = (crop: Crop): Crop => {
        if (!crop.x && !crop.y && crop.w === 1 && crop.h === 1) return crop;
        const wide = (crop.w * W.width) / H.width;
        const high = (crop.h * W.height) / H.height;
        // both shrink together, so it keeps its shape
        const fit = 1 / Math.max(1, wide, high);
        const [w, h] = [wide * fit, high * fit];
        const within = (v: number, side: number): number =>
            Math.min((1 - side) / 2, Math.max((side - 1) / 2, v));
        return {
            x: within((crop.x * W.width + x) / H.width, w),
            y: within((crop.y * W.height + y) / H.height, h),
            w,
            h,
        };
    };
    return { ...frame, crop: moved(frame.crop), loose: moved(frame.loose) };
}

export function framed(size: Size, frame: Frame): Framed {
    const crop = cropOf(size, frame);
    // whole pixels on every page, so they join exactly
    const width =
        Math.max(1, Math.round(crop.width / frame.pages)) * frame.pages;
    const height = Math.max(1, Math.round(crop.height));
    const back = (x: number, y: number): [number, number] =>
        unturned(frame, ...spin(x, y, -frame.tilt));
    const right = back(1, 0);
    const down = back(0, 1);
    const corner = back(-width / 2, -height / 2);
    const middle = unturned(frame, crop.x, crop.y);
    return {
        width,
        height,
        turn: [right[0], right[1], down[0], down[1]],
        from: [
            size.width / 2 + middle[0] + corner[0],
            size.height / 2 + middle[1] + corner[1],
        ],
    };
}

/** the crop itself */
export function cropBox(size: Size, frame: Frame): Box {
    const { width, height } = cropOf(size, frame);
    return {
        left: -width / 2,
        top: -height / 2,
        right: width / 2,
        bottom: height / 2,
    };
}

/** the space the whole tilted photo takes up around the crop */
export function photoBox(size: Size, frame: Frame): Box {
    const { width: W, height: H } = turnedSize(size, frame);
    const crop = cropOf(size, frame);
    const corners = [
        [-W / 2, -H / 2],
        [W / 2, -H / 2],
        [-W / 2, H / 2],
        [W / 2, H / 2],
    ].map(([x, y]) => spin(x! - crop.x, y! - crop.y, frame.tilt));
    const xs = corners.map((c) => c[0]);
    const ys = corners.map((c) => c[1]);
    return {
        left: Math.min(...xs),
        top: Math.min(...ys),
        right: Math.max(...xs),
        bottom: Math.max(...ys),
    };
}

/** a page's width to its height, for a frame with a shape */
function leaning(size: Size, frame: Frame, shape: Ratio): number {
    const [a, b] = shape.split(':').map(Number) as [number, number];
    const now = cropOf(size, frame);
    const same = a > b === now.width / frame.pages > now.height;
    return same ? a / b : b / a;
}

/** the largest crop whose pages have this width to height */
function largest(size: Size, frame: Frame, ratio: number): Frame {
    const { width: W, height: H } = turnedSize(size, frame);
    const all = ratio * frame.pages;
    const width = Math.min(W, H * all);
    return { ...frame, crop: { x: 0, y: 0, w: width / W, h: width / all / H } };
}

/** turned clockwise by quarters, crop and all; two pages stay side by side */
export function turned(size: Size, frame: Frame, quarters: number): Frame {
    const spun = ({ x, y, w, h }: Crop): Crop => {
        for (let i = 0; i < wrap4(quarters); i++) [x, y, w, h] = [-y, x, h, w];
        return { x, y, w, h };
    };
    const next = {
        ...frame,
        turns: wrap4(frame.turns + quarters),
        crop: spun(frame.crop),
        loose: spun(frame.loose),
    };
    if (frame.pages === 1 || frame.shape === 'free' || quarters % 2 === 0)
        return next;
    return largest(size, next, leaning(size, frame, frame.shape));
}

/** on one page or two; a shape carries over to each */
export function paged(size: Size, frame: Frame, pages: 1 | 2): Frame {
    const next = { ...frame, pages };
    if (frame.shape === 'free') return next;
    return largest(size, next, leaning(size, frame, frame.shape));
}

/** flipped as it now looks: across swaps left and right, down swaps top and bottom */
export function flipped(frame: Frame, way: 'across' | 'down'): Frame {
    const across = way === 'across';
    const over = ({ x, y, w, h }: Crop): Crop => ({
        x: across ? -x : x,
        y: across ? y : -y,
        w,
        h,
    });
    return {
        ...frame,
        mirror: !frame.mirror,
        turns: wrap4((across ? 0 : 2) - frame.turns),
        tilt: frame.tilt ? -frame.tilt : 0,
        crop: over(frame.crop),
        loose: over(frame.loose),
    };
}

/** the largest crop of a shape; asking for the same shape again stands it on its side, and free goes back to the crop before any */
export function shaped(size: Size, frame: Frame, shape: Shape): Frame {
    const loose = frame.shape === 'free' ? frame.crop : frame.loose;
    if (shape === 'free')
        return { ...frame, shape, locked: false, crop: loose };
    const [a, b] = shape.split(':').map(Number) as [number, number];
    const ratio =
        frame.shape === shape ? 1 / leaning(size, frame, shape) : a / b;
    return largest(size, { ...frame, shape, locked: false, loose }, ratio);
}

/** true when the crop's proportions can't change */
export const isLocked = ({ shape, locked }: Frame): boolean =>
    shape !== 'free' || locked;

/** locks the crop's proportions, or lets go of them, shape and all; the crop stays where it is */
export const locked = (frame: Frame): Frame => ({
    ...frame,
    shape: 'free',
    locked: !isLocked(frame),
});

/** true when the tilted photo covers the whole box */
function covered(size: Size, frame: Frame, box: Box): boolean {
    const { width: W, height: H } = turnedSize(size, frame);
    const { x, y } = cropOf(size, frame);
    return [
        [box.left, box.top],
        [box.right, box.top],
        [box.left, box.bottom],
        [box.right, box.bottom],
    ].every(([a, b]) => {
        const [c, d] = spin(a!, b!, -frame.tilt);
        return (
            Math.abs(c + x) <= W / 2 + 0.01 && Math.abs(d + y) <= H / 2 + 0.01
        );
    });
}

/** as far from one box towards another as the photo allows */
function reach(size: Size, frame: Frame, from: Box, to: Box): Box {
    const between = (t: number): Box => ({
        left: from.left + (to.left - from.left) * t,
        top: from.top + (to.top - from.top) * t,
        right: from.right + (to.right - from.right) * t,
        bottom: from.bottom + (to.bottom - from.bottom) * t,
    });
    if (covered(size, frame, to)) return to;
    let [low, high] = [0, 1];
    for (let i = 0; i < 16; i++) {
        const t = (low + high) / 2;
        if (covered(size, frame, between(t))) low = t;
        else high = t;
    }
    return between(low);
}

function withBox(size: Size, frame: Frame, box: Box): Frame {
    const { width: W, height: H } = turnedSize(size, frame);
    const now = cropOf(size, frame);
    const [x, y] = spin(
        (box.left + box.right) / 2,
        (box.top + box.bottom) / 2,
        -frame.tilt,
    );
    return {
        ...frame,
        crop: {
            x: (now.x + x) / W,
            y: (now.y + y) / H,
            w: (box.right - box.left) / W,
            h: (box.bottom - box.top) / H,
        },
    };
}

/** slides the crop about, in photo pixels */
export function slid(size: Size, frame: Frame, dx: number, dy: number): Frame {
    const from = cropBox(size, frame);
    const across = reach(size, frame, from, {
        ...from,
        left: from.left + dx,
        right: from.right + dx,
    });
    const both = reach(size, frame, across, {
        ...across,
        top: across.top + dy,
        bottom: across.bottom + dy,
    });
    return withBox(size, frame, both);
}

/** pulls the crop by a side or corner: x is -1 for the left, 1 for the right, 0 for neither */
export function pulled(
    size: Size,
    frame: Frame,
    side: { x: number; y: number },
    dx: number,
    dy: number,
): Frame {
    const from = cropBox(size, frame);
    const width = from.right - from.left;
    const height = from.bottom - from.top;
    const least = Math.min(size.width, size.height) * LEAST;
    let wide = Math.max(least, width + side.x * dx);
    let high = Math.max(least, height + side.y * dy);
    if (isLocked(frame)) {
        const grow = Math.max(
            least / Math.min(width, height),
            side.x && side.y
                ? Math.max(wide / width, high / height)
                : side.x
                  ? wide / width
                  : high / height,
        );
        wide = width * grow;
        high = height * grow;
    }
    // the far side stays put; a lone side of a fixed shape grows evenly about the other way
    const grown = (
        low: number,
        top: number,
        length: number,
        which: number,
    ): [number, number] =>
        which > 0
            ? [low, low + length]
            : which < 0
              ? [top - length, top]
              : [(low + top - length) / 2, (low + top + length) / 2];
    const [left, right] = grown(from.left, from.right, wide, side.x);
    const [top, bottom] = grown(from.top, from.bottom, high, side.y);
    if (isLocked(frame))
        return withBox(
            size,
            frame,
            reach(size, frame, from, { left, top, right, bottom }),
        );
    const across = reach(size, frame, from, { ...from, left, right });
    return withBox(
        size,
        frame,
        reach(size, frame, across, { ...across, top, bottom }),
    );
}
