// A look: every setting that turns the photo into the picture

export type GrainKind = 'film' | 'speckle' | 'dither';
export type Format = '16mm' | '35mm' | '120';

/** a colour picked off the photo, and what to do to it */
export interface Swatch {
    /** as it was when picked, 0-255 */
    at: readonly [number, number, number];
    /** -100 to 100 is all the way round the wheel */
    hue: number;
    saturation: number;
    lightness: number;
    /** how far from the colour still counts as it */
    range: number;
}

/** an ellipse on the photo */
export interface Oval {
    /** its middle, as shares of the photo's width and height */
    x: number;
    y: number;
    /** from its middle to its sides, as shares of the photo's long side */
    w: number;
    h: number;
    /** degrees clockwise */
    turn: number;
}

export interface Look {
    style: string;
    /** slides the style's colours through the tones, -100 to 100 */
    shift: number;
    strength: number;
    exposure: number;
    midtones: number;
    contrast: number;
    /** contrast between neighbouring places, not across the whole photo */
    clarity: number;
    dehaze: number;
    highlights: number;
    shadows: number;
    warmth: number;
    saturation: number;
    /** changes to single colours, after the style */
    swatches: readonly Swatch[];
    /** grading: each region's tint, by its hue in degrees and its strength, and its light */
    darkHue: number;
    darkTint: number;
    darkLight: number;
    midHue: number;
    midTint: number;
    midLight: number;
    brightHue: number;
    brightTint: number;
    brightLight: number;
    /** how strong every colour is, under the tints */
    vivid: number;
    /** above 0, more of the tones count as highlights */
    balance: number;
    /** how softly the regions run together */
    blend: number;
    /** the long exposure: how far the camera moved, and which way in degrees */
    streak: number;
    way: number;
    /** the subject, which neither streaks nor splits */
    still: Oval | null;
    /** how softly the subject's edge fades */
    feather: number;
    /** only the subject streaks and splits, not what's around it */
    invert: boolean;
    /** the colour split: how far apart, and which way red goes in degrees */
    split: number;
    splitWay: number;
    /** below 0 the picture's edges go darker, above 0 paler */
    vignette: number;
    /** how far in it comes */
    vignetteSize: number;
    vignetteSoft: number;
    /** the light leak: how far in it comes, and from which side in degrees */
    leak: number;
    leakWay: number;
    leakLight: number;
    /** 0 is film's own red and orange; -100 and 100 meet halfway round the wheel */
    leakHue: number;
    /** which of its shapes it has */
    leakShape: number;
    grain: GrainKind;
    amount: number;
    size: number;
    roughness: number;
    /** how far each colour's grain strays from the others */
    colour: number;
    /** smaller film is enlarged more, so its grain is bigger */
    format: Format;
    /** how strong the glow round bright lights is */
    halation: number;
    /** each light glows in its own colour, not in `hue` */
    own: boolean;
    /** the glow's colour, 0-359 round the wheel */
    hue: number;
    /** the glow's size */
    spread: number;
    /** how bright something must be to glow */
    threshold: number;
    /** softens the lights themselves, and hazes what's round them */
    mist: number;
}

/** the settings that are plain numbers */
export type Dial = {
    [K in keyof Look]: Look[K] extends number ? K : never;
}[keyof Look];

export const START: Look = {
    style: 'original',
    shift: 0,
    strength: 100,
    exposure: 0,
    midtones: 0,
    contrast: 0,
    clarity: 0,
    dehaze: 0,
    highlights: 0,
    shadows: 0,
    warmth: 0,
    saturation: 0,
    swatches: [],
    darkHue: 0,
    darkTint: 0,
    darkLight: 0,
    midHue: 0,
    midTint: 0,
    midLight: 0,
    brightHue: 0,
    brightTint: 0,
    brightLight: 0,
    vivid: 0,
    balance: 0,
    blend: 50,
    streak: 0,
    way: 0,
    still: null,
    feather: 40,
    invert: false,
    split: 0,
    splitWay: 0,
    vignette: 0,
    vignetteSize: 50,
    vignetteSoft: 60,
    leak: 0,
    leakWay: 0,
    leakLight: 50,
    leakHue: 0,
    leakShape: 0,
    grain: 'film',
    amount: 0,
    size: 50,
    roughness: 40,
    colour: 30,
    format: '35mm',
    halation: 0,
    own: false,
    hue: 24,
    spread: 50,
    threshold: 50,
    mist: 0,
};
