// The styles. Each paints a photo's tones, darkest to lightest, in its own colours

export interface Style {
    id: string;
    name: string;
    /** [tone 0-100, colour], darkest first */
    stops: [number, string][];
    /** how much of the photo's own colour survives, 0-1 */
    keep: number;
    /** how much of its reds survive on top of that, 0-1 */
    keepReds: number;
    /** black and white film has one layer, so its grain has no colour */
    oneLayer?: boolean;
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
        keep: 0,
        keepReds: 0,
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
];

export const styleOf = (id: string): Style =>
    STYLES.find((style) => style.id === id) ?? ORIGINAL;
