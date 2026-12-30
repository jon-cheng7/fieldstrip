// The Grab tool: a drag up or down on the photo lightens or darkens tones like the one under it

import { struck, type Spot } from './auto.ts';
import type { Look } from './look.ts';
import type { Photo } from './photo.ts';

type Pull = Pick<Look, 'shadows' | 'midtones' | 'highlights'>;

/** how far to drag to move a slider from 0 to its end, in css pixels */
const REACH = 200;

const smooth = (from: number, to: number, v: number): number => {
    const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
    return t * t * (3 - 2 * t);
};

/** how much of a drag goes to each slider, by the tone it began on; they add up to 1 */
export function sharesOf(tone: number): Pull {
    // Midtones moves the whole photo, so it only gets what the others can't reach
    const shadows = 1 - smooth(0.35, 0.55, tone);
    const highlights = smooth(0.45, 0.7, tone);
    return { shadows, midtones: 1 - shadows - highlights, highlights };
}

/** takes hold of a spot, then says where the sliders go for a drag this far up, in css pixels */
export function grab(
    photo: Photo,
    look: Look,
    spot: Spot,
): (up: number) => Pull {
    const shares = sharesOf(struck(photo, look, spot));
    return (up) => {
        const to = (dial: keyof Pull): number =>
            Math.max(
                -100,
                Math.min(
                    100,
                    look[dial] + Math.round((up / REACH) * 100 * shares[dial]),
                ),
            );
        return {
            shadows: to('shadows'),
            midtones: to('midtones'),
            highlights: to('highlights'),
        };
    };
}
