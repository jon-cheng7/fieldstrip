// The styles. Each paints a photo's tones, darkest to lightest, in its own colours, or is a real film

import type { Film } from './films.ts';
import type { Dial } from './look.ts';

export interface Style {
    id: string;
    name: string;
    /** [tone 0-100, colour], darkest first */
    stops: [number, string][];
    /** for Auto: the tone each tenth of the style's reference picture ends at, darkest first */
    tones?: number[];
    /** the tones a subject can be, there; it goes to whichever is nearer */
    subject?: number[];
    /** how much of the photo's own colour survives, 0-1 */
    keep: number;
    /** how much of its reds survive on top of that, 0-1 */
    keepReds: number;
    /** black and white film has one layer, so its grain has no colour */
    oneLayer?: boolean;
    /** a film, which turns every colour into another; it has no stops. Burn works like one */
    film?: Film;
    /** its colours are worked out from the look and the photo, so it has no stops, and its outlines glow */
    solar?: boolean;
    /** for Auto: the settings that suit a well-exposed photo, when they are not all 0 */
    best?: Partial<Record<Dial, number>>;
}

/** the photo as it was shot */
export const ORIGINAL: Style = {
    id: 'original',
    name: 'Original',
    stops: [
        [0, '#000000'],
        [100, '#ffffff'],
    ],
    keep: 1,
    keepReds: 0,
};

export const STYLES: Style[] = [
    ORIGINAL,
    {
        id: 'thermal',
        name: 'Thermal',
        stops: [
            [0, '#000000'],
            [18, '#05040a'],
            [26, '#6a5cb8'],
            [52, '#8878cc'],
            [64, '#8cc4a8'],
            [74, '#f4e2a0'],
            [82, '#ff7a3c'],
            [100, '#ff2a0a'],
        ],
        tones: [0, 0, 25, 37, 44, 52, 53, 58, 69, 81, 100],
        subject: [8, 90],
        keep: 0,
        keepReds: 0,
    },
    {
        id: 'koi',
        name: 'Koi',
        stops: [
            [0, '#000000'],
            [30, '#040404'],
            [36, '#6a7a1c'],
            [43, '#ff9a1e'],
            [56, '#f0421c'],
            [70, '#b46a9c'],
            [82, '#5a78a8'],
            [100, '#2a6a8c'],
        ],
        tones: [0, 0, 0, 10, 30, 31, 33, 41, 60, 93, 100],
        subject: [92],
        keep: 0,
        keepReds: 0,
    },
    {
        id: 'heron',
        name: 'Heron',
        stops: [
            [0, '#000000'],
            [20, '#03060c'],
            [30, '#082b5e'],
            [46, '#0b4488'],
            [57, '#474fa0'],
            [66, '#8a5ab2'],
            [75, '#b28eb0'],
            [84, '#b0ccbb'],
            [100, '#d8ffd6'],
        ],
        tones: [1, 16, 19, 21, 25, 30, 40, 44, 47, 56, 100],
        subject: [92],
        keep: 0,
        keepReds: 0.8,
    },
    {
        id: 'burn',
        name: 'Burn',
        stops: [],
        keep: 0,
        keepReds: 0,
        film: 'burn',
    },
    {
        id: 'solarise',
        name: 'Solarise',
        stops: [],
        keep: 0,
        keepReds: 0,
        oneLayer: true,
        solar: true,
    },
    {
        id: 'umbrella',
        name: 'Umbrella',
        stops: [
            [0, '#000000'],
            [28, '#030a07'],
            [55, '#3c5a50'],
            [80, '#a8c0b4'],
            [100, '#f4fff8'],
        ],
        keep: 0,
        keepReds: 1,
    },
    {
        id: 'harbour',
        name: 'Harbour',
        stops: [
            [0, '#0c1c22'],
            [30, '#2c4a4c'],
            [60, '#b08c68'],
            [100, '#fff0d4'],
        ],
        keep: 0.65,
        keepReds: 0,
    },
    {
        id: 'soot',
        name: 'Soot',
        stops: [
            [0, '#060606'],
            [22, '#141413'],
            [60, '#8c8a86'],
            [85, '#e4e2dc'],
            [100, '#faf8f2'],
        ],
        keep: 0,
        keepReds: 0,
        oneLayer: true,
    },
    {
        id: 'flamingo',
        name: 'Flamingo',
        stops: [],
        keep: 0,
        keepReds: 0,
        film: 'infrared',
    },
    {
        id: 'portra',
        name: 'Portra',
        stops: [],
        keep: 0,
        keepReds: 0,
        film: 'portra',
    },
    {
        id: 'kodachrome',
        name: 'Kodachrome',
        stops: [],
        keep: 0,
        keepReds: 0,
        film: 'kodachrome',
    },
    {
        id: 'phoenix',
        name: 'Phoenix',
        stops: [],
        keep: 0,
        keepReds: 0,
        film: 'phoenix',
        best: {
            exposure: -26,
            midtones: -6,
            highlights: -32,
            shadows: 15,
            contrast: -52,
            saturation: 18,
        },
    },
    {
        id: 'purple',
        name: 'Lomo Purple',
        stops: [],
        keep: 0,
        keepReds: 0,
        film: 'purple',
    },
    {
        id: 'turquoise',
        name: 'Turquoise',
        stops: [],
        keep: 0,
        keepReds: 0,
        film: 'turquoise',
    },
];

export const styleOf = (id: string): Style =>
    STYLES.find((style) => style.id === id) ?? ORIGINAL;

/** it takes the photo's light as it is, where the others stretch it to fit their colours */
export const ownLight = (style: Style): boolean =>
    style === ORIGINAL || (!!style.film && style.film !== 'burn');
