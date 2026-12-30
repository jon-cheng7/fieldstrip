// Judges the colour of a photo's light by its skin and its greys, and how much of it to take out

import { balanceOf, type Look, START } from './look.ts';
import { labOf } from './recolour.ts';

type Colour = readonly [number, number, number];

/** what there is to judge the light by; every colour is 0-1 */
export interface Sight {
    /** spread evenly over the picture */
    all: Colour[];
    faces: { colour: Colour; size: number }[];
}

/** skin's hue in good light, in degrees, whether it's pale or deep; people differ by this much */
const HUE = 42;
const DIFFER = 7;
/** past this the light itself is coloured, or it isn't a face */
const STRANGE = 26;
/** less colour than this is grey */
const GREY = 0.05;
/** the least of the picture that has to be grey before it's believed */
const LEAST = 0.03;
/** how strongly it holds back, so candlelight and sunsets stay warm */
const COOLING = 45;
const WARMING = 45;
const TINTING = 40;
/** greys alone are easily something else, such as a pale sky, so it holds back more */
const UNSURE = 2;
/** the furthest it goes */
const MOST = 40;

const turned = (colour: Colour, white: Colour): Colour => [
    Math.min(1, colour[0] * white[0]),
    Math.min(1, colour[1] * white[1]),
    Math.min(1, colour[2] * white[2]),
];

const hueOf = (colour: Colour): { off: number; vivid: number } => {
    const [, a, b] = labOf(...colour);
    const hue = (Math.atan2(b, a) * 180) / Math.PI;
    return {
        off: ((hue - HUE + 540) % 360) - 180,
        vivid: Math.hypot(a, b),
    };
};

/** the Temp and Tint that put its light right, or part of the way */
export function castOf({ all, faces }: Sight): Pick<Look, 'warmth' | 'tint'> {
    const skins = faces.filter(({ colour }) => {
        const { off, vivid } = hueOf(colour);
        return vivid > 0.02 && Math.abs(off) < STRANGE;
    });
    const sizes = skins.reduce((sum, { size }) => sum + size, 0);

    const greys = all.filter((colour) => {
        const [L, a, b] = labOf(...colour);
        return L > 0.35 && L < 0.97 && Math.hypot(a, b) < GREY;
    });
    const share = greys.length / all.length;
    // a black and white photo has no cast to judge
    const colourful = all.some((colour) => hueOf(colour).vivid > 0.02);
    const believed =
        share < LEAST || !colourful ? 0 : Math.min(1, share / (LEAST * 5));
    const grey = [0, 1, 2].map(
        (c) =>
            greys.reduce((sum, colour) => sum + colour[c]!, 0) /
            Math.max(1, greys.length),
    ) as unknown as Colour;
    if (!skins.length && !believed) return { warmth: 0, tint: 0 };

    const hold = skins.length ? 1 : UNSURE;
    const wrong = (warmth: number, tint: number): number => {
        const white = balanceOf({ ...START, warmth, tint });
        let sum =
            ((hold * warmth) / (warmth < 0 ? COOLING : WARMING)) ** 2 +
            ((hold * tint) / TINTING) ** 2;
        for (const { colour, size } of skins) {
            const far = Math.abs(hueOf(turned(colour, white)).off) - DIFFER;
            sum += ((Math.max(0, far) / 10) ** 2 * size) / sizes;
        }
        if (believed) {
            const { vivid } = hueOf(turned(grey, white));
            sum += believed * (vivid / 0.03) ** 2;
        }
        return sum;
    };
    let best = { warmth: 0, tint: 0 };
    let least = wrong(0, 0);
    for (let warmth = -MOST; warmth <= MOST; warmth++)
        for (let tint = -MOST; tint <= MOST; tint++) {
            const now = wrong(warmth, tint);
            if (now < least) [best, least] = [{ warmth, tint }, now];
        }
    // too little to see
    if (Math.hypot(best.warmth, best.tint) < 3) return { warmth: 0, tint: 0 };
    return best;
}
