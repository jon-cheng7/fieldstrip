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
    'vivid',
    'graded',
    'balance',
    'blend',
] as const satisfies Dial[];

export const PLAIN: Partial<Look> = Object.fromEntries(
    GRADE.map((dial) => [dial, START[dial]]),
);

/** ready-made grades; whatever one leaves out is where it starts */
export const READY: { name: string; grade: Partial<Look> }[] = [
    {
        name: 'Naturalistic',
        grade: {
            darkHue: 235,
            darkTint: 12,
            darkLight: -8,
            midHue: 65,
            midTint: 6,
            midLight: 6,
            brightHue: 75,
            brightTint: 14,
            vivid: -8,
        },
    },
    {
        name: 'Teal and orange',
        grade: {
            darkHue: 210,
            darkTint: 45,
            midHue: 60,
            midTint: 10,
            brightHue: 65,
            brightTint: 40,
        },
    },
    {
        name: 'Pastel',
        grade: {
            darkHue: 300,
            darkTint: 22,
            darkLight: 75,
            midHue: 350,
            midTint: 14,
            midLight: 55,
            brightHue: 60,
            brightTint: 14,
            brightLight: 5,
            vivid: -25,
        },
    },
    {
        name: 'Bleach bypass',
        grade: {
            darkHue: 240,
            darkTint: 10,
            darkLight: -55,
            brightHue: 100,
            brightTint: 6,
            brightLight: 20,
            vivid: -65,
        },
    },
];

/** the ready-made grade a look has, at any strength, if it hasn't been changed since */
export const readyIn = (look: Look): string | undefined =>
    READY.find(({ grade }) =>
        GRADE.every(
            (dial) =>
                dial === 'graded' ||
                look[dial] === (grade[dial] ?? START[dial]),
        ),
    )?.name;

/** a grade part of the way between two, 0-1; dots go straight across the wheel, not round it */
export function between(from: Look, to: Look, gone: number): Partial<Look> {
    const part: Partial<Look> = {};
    for (const dial of GRADE)
        part[dial] = Math.round(from[dial] + (to[dial] - from[dial]) * gone);
    for (const { hue, tint } of REGIONS) {
        const at = (look: Look): [number, number] => {
            const turn = (look[hue] * Math.PI) / 180;
            return [Math.cos(turn) * look[tint], Math.sin(turn) * look[tint]];
        };
        const [a, b] = [at(from), at(to)];
        const x = a[0] + (b[0] - a[0]) * gone;
        const y = a[1] + (b[1] - a[1]) * gone;
        part[tint] = Math.round(Math.hypot(x, y));
        part[hue] = Math.round((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    }
    return part;
}

/** the look before any change to single colours or grading, which come last */
export const ungraded = (look: Look): Look => ({
    ...look,
    ...PLAIN,
    swatches: [],
    layers: [],
});

/** the strongest tint, and the most a region is lit or darkened */
export const DEEPEST = 0.12;
const LIFT = 0.15;

export interface Grade {
    /** for each region, dark first: its tint's two OKLab numbers, then its light */
    tints: Float32Array;
    /** what every colour's strength is multiplied by first */
    vivid: number;
    /** the tone that is most midtone, and how softly regions run together */
    middle: number;
    soft: number;
}

/** whether any region has a tint or a change of light */
export const hasRegions = (look: Look): boolean =>
    REGIONS.some(({ tint, light }) => look[tint] || look[light]);

export const isGraded = (look: Look): boolean =>
    !!look.vivid || hasRegions(look);

/** null when it would change nothing */
export function gradeOf(look: Look): Grade | null {
    if (!look.graded || !isGraded(look)) return null;
    const shown = look.graded / 100;
    return {
        tints: Float32Array.from(
            REGIONS.flatMap(({ hue, tint, light }) => {
                const turn = (look[hue] * Math.PI) / 180;
                const much = (look[tint] / 100) * DEEPEST * shown;
                return [
                    Math.cos(turn) * much,
                    Math.sin(turn) * much,
                    (look[light] / 100) * LIFT * shown,
                ];
            }),
        ),
        vivid: 1 + (look.vivid / 100) * shown,
        middle: 0.55 - look.balance / 400,
        soft: 0.15 + look.blend * 0.003,
    };
}

/** grades an rgb colour, 0-1, in place; matches grade() in develop.glsl */
export function grading(look: Look): ((rgb: number[]) => void) | null {
    const grade = gradeOf(look);
    if (!grade) return null;
    const { tints, vivid, middle, soft } = grade;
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
            A * vivid + sum(0),
            B * vivid + sum(1),
            rgb,
        );
    };
}
