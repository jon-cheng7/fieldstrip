// Colour grading: tints the shadows, midtones and highlights apart.
// Worked in OKLab, so a tint never changes how bright something looks, and black and white stay clean

import { START, type Dial, type Look } from './look.ts';
import { labOf, smooth, unlab } from './recolour.ts';

/** a third of the tones, and its settings */
export interface Region {
    name: string;
    hue: Dial;
    tint: Dial;
    light: Dial;
}

export const REGIONS = [
    { name: 'Shadows', hue: 'darkHue', tint: 'darkTint', light: 'darkLight' },
    { name: 'Midtones', hue: 'midHue', tint: 'midTint', light: 'midLight' },
    {
        name: 'Highlights',
        hue: 'brightHue',
        tint: 'brightTint',
        light: 'brightLight',
    },
] as const satisfies Region[];

export const GRADE = [
    ...REGIONS.flatMap(({ hue, tint, light }) => [hue, tint, light]),
    'balance',
    'blend',
] as const satisfies Dial[];

const PLAIN: Partial<Look> = Object.fromEntries(
    GRADE.map((dial) => [dial, START[dial]]),
);

/** the look before any change to single colours or grading, which come last */
export const ungraded = (look: Look): Look => ({
    ...look,
    ...PLAIN,
    swatches: [],
});

/** the strongest tint, and the most a region is lit or darkened */
export const DEEPEST = 0.12;
const LIFT = 0.15;

export interface Grade {
    /** for each region, dark first: its tint's two OKLab numbers, then its light */
    tints: Float32Array;
    /** the tone that is most midtone, and how softly regions run together */
    middle: number;
    soft: number;
}

/** null when it would change nothing */
export function gradeOf(look: Look): Grade | null {
    if (REGIONS.every(({ tint, light }) => !look[tint] && !look[light]))
        return null;
    return {
        tints: Float32Array.from(
            REGIONS.flatMap(({ hue, tint, light }) => {
                const turn = (look[hue] * Math.PI) / 180;
                const much = (look[tint] / 100) * DEEPEST;
                return [
                    Math.cos(turn) * much,
                    Math.sin(turn) * much,
                    (look[light] / 100) * LIFT,
                ];
            }),
        ),
        middle: 0.55 - look.balance / 400,
        soft: 0.15 + look.blend * 0.003,
    };
}

/** grades an rgb colour, 0-1, in place; matches grade() in develop.glsl */
export function grading(look: Look): ((rgb: number[]) => void) | null {
    const grade = gradeOf(look);
    if (!grade) return null;
    const { tints, middle, soft } = grade;
    return (rgb) => {
        const [L, A, B] = labOf(rgb[0]!, rgb[1]!, rgb[2]!);
        const low = middle - 0.15;
        const high = middle + 0.15;
        const dark = 1 - smooth(low - soft, low + soft, L);
        const bright = smooth(high - soft, high + soft, L);
        const mid = Math.max(0, 1 - dark - bright);
        const sum = (i: number): number =>
            dark * tints[i]! + mid * tints[3 + i]! + bright * tints[6 + i]!;
        unlab(
            Math.min(1, Math.max(0, L + sum(2))),
            A + sum(0),
            B + sum(1),
            rgb,
        );
    };
}
