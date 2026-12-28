// Framing: how the photo is turned, flipped, tilted and cropped. Angles go clockwise

export type Shape = 'free' | '1:1' | '4:5' | '3:2' | '16:9';

export interface Frame {
    /** quarter turns, 0-3 */
    turns: number;
    /** flipped left to right, before it is turned */
    mirror: boolean;
    /** degrees */
    tilt: number;
    shape: Shape;
    /** the crop's middle, measured from the photo's, and its size, as shares of the turned photo */
    crop: { x: number; y: number; w: number; h: number };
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
    turns: 0,
    mirror: false,
    tilt: 0,
    shape: 'free',
    crop: { x: 0, y: 0, w: 1, h: 1 },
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

export function framed(size: Size, frame: Frame): Framed {
    const crop = cropOf(size, frame);
    const width = Math.max(1, Math.round(crop.width));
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

/** turned clockwise by quarters, crop and all */
export function turned(frame: Frame, quarters: number): Frame {
    let { x, y, w, h } = frame.crop;
    for (let i = 0; i < wrap4(quarters); i++) [x, y, w, h] = [-y, x, h, w];
    return {
        ...frame,
        turns: wrap4(frame.turns + quarters),
        crop: { x, y, w, h },
    };
}

/** flipped as it now looks: across swaps left and right, down swaps top and bottom */
export function flipped(frame: Frame, way: 'across' | 'down'): Frame {
    const { x, y, w, h } = frame.crop;
    const across = way === 'across';
    return {
        ...frame,
        mirror: !frame.mirror,
        turns: wrap4((across ? 0 : 2) - frame.turns),
        tilt: frame.tilt ? -frame.tilt : 0,
        crop: { x: across ? -x : x, y: across ? y : -y, w, h },
    };
}

/** the largest crop of a shape; asking for the same shape again stands it on its side */
export function shaped(size: Size, frame: Frame, shape: Shape): Frame {
    if (shape === 'free') return { ...frame, shape };
    const { width: W, height: H } = turnedSize(size, frame);
    const [a, b] = shape.split(':').map(Number) as [number, number];
    const long = Math.max(a, b) / Math.min(a, b);
    const now = cropOf(size, frame);
    const wide = frame.shape === shape ? now.width <= now.height : W >= H;
    const ratio = wide ? long : 1 / long;
    const width = Math.min(W, H * ratio);
    return {
        ...frame,
        shape,
        crop: { x: 0, y: 0, w: width / W, h: width / ratio / H },
    };
}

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
    if (frame.shape !== 'free') {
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
    if (frame.shape !== 'free')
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
