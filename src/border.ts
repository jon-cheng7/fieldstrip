// The border: plain card round the picture, the same width all round or out to a shape

import type { Ratio, Size } from './frame.ts';

export type BorderShape = 'even' | Ratio;
export type BorderInk = 'white' | 'black';

export interface Border {
    /** off, it keeps its settings for next time */
    on: boolean;
    /** what the picture and its border come to together */
    shape: BorderShape;
    /** the shape stood on its side */
    aside: boolean;
    /** the least there is on any side */
    size: number;
    ink: BorderInk;
}

export const BARE: Border = {
    on: false,
    shape: 'even',
    aside: false,
    size: 20,
    ink: 'white',
};

/** the widest it goes, as a share of the picture's short side */
const WIDEST = 0.25;

const INKS: Record<BorderInk, [number, number, number]> = {
    white: [1, 1, 1],
    black: [0, 0, 0],
};

export const inkOf = (border: Border): [number, number, number] =>
    INKS[border.ink];

/** the picture with its border, and where its corner is from the picture's: never above 0 */
export interface Mat extends Size {
    left: number;
    top: number;
}

/** `pages` are side by side; a shape is each one's, and the border goes round them all */
export function matOf({ width, height }: Size, border: Border, pages = 1): Mat {
    if (!border.on) return { left: 0, top: 0, width, height };
    const least = Math.round(
        (border.size / 100) * WIDEST * Math.min(width, height),
    );
    let wide = width + least * 2;
    let high = height + least * 2;
    if (border.shape !== 'even') {
        const [a, b] = border.shape.split(':').map(Number) as [number, number];
        const ratio = (border.aside ? b / a : a / b) * pages;
        if (wide < high * ratio) wide = high * ratio;
        else high = wide / ratio;
    }
    // whole pixels, and the same on both sides
    const left = Math.round((wide - width) / 2);
    const top = Math.round((high - height) / 2);
    return {
        left: left && -left,
        top: top && -top,
        width: width + left * 2,
        height: height + top * 2,
    };
}

/** asking for the same shape again stands it on its side */
export const reshaped = (border: Border, shape: BorderShape): Border => ({
    ...border,
    shape,
    aside: border.shape === shape && !border.aside,
});
