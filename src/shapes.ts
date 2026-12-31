// A mask's shape as it's marked on the photo: its outline, its handles, and what dragging one does

import type { Size } from './frame.ts';
import { isPicture, type Place, type Shape } from './layers.ts';

/** its middle; a radial's two sizes; a linear's full and faded ends */
export type Handle = 'middle' | 'across' | 'down' | 'full' | 'faded';

/** the smallest a radial can be, as a share of the photo's long side */
const LEAST = 0.02;
/** corners in a drawn ellipse */
const CORNERS = 64;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

/** from long sides off a place, to shares of the photo */
const off = (
    { x, y }: Place,
    { width, height }: Size,
    dx: number,
    dy: number,
): Place => {
    const long = Math.max(width, height);
    return { x: x + (dx * long) / width, y: y + (dy * long) / height };
};

const middleOf = (shape: Shape): Place =>
    shape.kind === 'linear'
        ? { x: (shape.x + shape.bx) / 2, y: (shape.y + shape.by) / 2 }
        : { x: shape.x, y: shape.y };

/** where its handles are; a picture has none, as it covers the whole photo */
export function handlesOf(shape: Shape, size: Size): [Handle, Place][] {
    if (isPicture(shape.kind)) return [];
    const middle: [Handle, Place] = ['middle', middleOf(shape)];
    if (shape.kind === 'linear')
        return [
            middle,
            ['full', { x: shape.x, y: shape.y }],
            ['faded', { x: shape.bx, y: shape.by }],
        ];
    const turn = (shape.turn * Math.PI) / 180;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return [
        middle,
        ['across', off(shape, size, c * shape.rx, s * shape.rx)],
        ['down', off(shape, size, -s * shape.ry, c * shape.ry)],
    ];
}

/** whether a place is well inside it: in the ellipse, or between a linear's two lines */
export function holds(shape: Shape, size: Size, at: Place): boolean {
    const long = Math.max(size.width, size.height);
    const [w, h] = [size.width / long, size.height / long];
    const [dx, dy] = [(at.x - shape.x) * w, (at.y - shape.y) * h];
    if (isPicture(shape.kind)) return false;
    if (shape.kind === 'linear') {
        const [ax, ay] = [(shape.bx - shape.x) * w, (shape.by - shape.y) * h];
        const along = (dx * ax + dy * ay) / (ax * ax + ay * ay || 1e-9);
        return along > 0 && along < 1;
    }
    const turn = (shape.turn * Math.PI) / 180;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return (
        Math.hypot((dx * c + dy * s) / shape.rx, (dy * c - dx * s) / shape.ry) <
        1
    );
}

/** the shape once a handle has been dragged to a place */
export function pulledTo(
    shape: Shape,
    size: Size,
    handle: Handle,
    to: Place,
): Partial<Shape> {
    if (handle === 'full') return { x: to.x, y: to.y };
    if (handle === 'faded') return { bx: to.x, by: to.y };
    if (handle === 'middle') {
        const was = middleOf(shape);
        const [dx, dy] = [clamp(to.x) - was.x, clamp(to.y) - was.y];
        return {
            x: shape.x + dx,
            y: shape.y + dy,
            bx: shape.bx + dx,
            by: shape.by + dy,
        };
    }
    const long = Math.max(size.width, size.height);
    const x = ((to.x - shape.x) * size.width) / long;
    const y = ((to.y - shape.y) * size.height) / long;
    const far = Math.max(LEAST, Math.hypot(x, y));
    if (handle === 'down') return { ry: far };
    // this one turns it as well
    return { rx: far, turn: (Math.atan2(y, x) * 180) / Math.PI };
}

/** its lines on the photo: where it's full, or its rim, then where it has faded, or starts to */
export function linesOf(
    shape: Shape,
    size: Size,
): { solid: Place[]; dashed: Place[]; closed: boolean } {
    if (isPicture(shape.kind)) return { solid: [], dashed: [], closed: false };
    if (shape.kind === 'linear') {
        const long = Math.max(size.width, size.height);
        const x = ((shape.bx - shape.x) * size.width) / long;
        const y = ((shape.by - shape.y) * size.height) / long;
        const far = Math.hypot(x, y) || 1;
        // long enough to leave the photo at both ends
        const [ax, ay] = [(-y / far) * 3, (x / far) * 3];
        const through = (at: Place): Place[] => [
            off(at, size, -ax, -ay),
            off(at, size, ax, ay),
        ];
        return {
            solid: through({ x: shape.x, y: shape.y }),
            dashed: through({ x: shape.bx, y: shape.by }),
            closed: false,
        };
    }
    const turn = (shape.turn * Math.PI) / 180;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const round = (share: number): Place[] =>
        Array.from({ length: CORNERS }, (_, i) => {
            const way = (i / CORNERS) * Math.PI * 2;
            const x = Math.cos(way) * shape.rx * share;
            const y = Math.sin(way) * shape.ry * share;
            return off(shape, size, x * c - y * s, x * s + y * c);
        });
    const { feather } = shape;
    return {
        solid: round(1),
        // too near the rim or the middle to be worth drawing
        dashed: feather > 4 && feather < 96 ? round(1 - feather / 100) : [],
        closed: true,
    };
}
