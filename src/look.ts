// A look: every setting that turns the photo into the picture

import { layerFrom, UNTOUCHED, type Layer, type OldSubject } from './layers.ts';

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

/** the colours slide apart, turn against each other, or each drift on their own */
export type SplitKind = 'shift' | 'twist' | 'warp';

/** the slices each repeat the clear spot, or mirror one another as in a kaleidoscope.
 *  A swirl has no slices: it repeats the photo's lights in growing rings */
export type PrismKind = 'repeat' | 'mirror' | 'swirl';

export type FlareKind = 'ghosts' | 'streak' | 'star';

export interface Look {
    style: string;
    /** slides the style's colours through the tones, -100 to 100 */
    shift: number;
    strength: number;
    /** for Burn: the colour that burns, 0-255 */
    heat: readonly [number, number, number];
    /** how far from that colour still burns */
    reach: number;
    /** which way the burning colours turn round the wheel, and the cold ones */
    hot: number;
    cold: number;
    /** for Solarise: moves the tone that glows, how bright the outlines are, and its tint as #rrggbb */
    turn: number;
    rim: number;
    toned: string | null;
    exposure: number;
    midtones: number;
    contrast: number;
    /** contrast between neighbouring places, not across the whole photo */
    clarity: number;
    sharpen: number;
    dehaze: number;
    highlights: number;
    shadows: number;
    warmth: number;
    /** greener below 0, pinker above */
    tint: number;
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
    /** how much of the grading shows, 0-100 */
    graded: number;
    /** above 0, more of the tones count as highlights */
    balance: number;
    /** how softly the regions run together */
    blend: number;
    /** the long exposure: how far the camera moved, and which way in degrees */
    streak: number;
    way: number;
    /** lowest first; they go over everything above, and under the shutter's effects */
    layers: readonly Layer[];
    /** the layer whose mask neither streaks nor splits, by its id */
    subject: number | null;
    /** only the subject streaks and splits, not what's around it */
    subjectOnly: boolean;
    /** the colour split: how far apart, and which way red goes in degrees */
    splitKind: SplitKind;
    split: number;
    splitWay: number;
    /** off, it keeps its settings for next time */
    vignetteOn: boolean;
    /** below 0 the picture's edges go darker, above 0 paler */
    vignette: number;
    /** how far in it comes */
    vignetteSize: number;
    vignetteSoft: number;
    flareOn: boolean;
    flareKind: FlareKind;
    /** the light it comes from, as shares of the photo's width and height; it can be past the edges */
    flareAt: { x: number; y: number };
    flare: number;
    flareSize: number;
    /** 0 is the kind's own colour; -100 and 100 meet halfway round the wheel */
    flareHue: number;
    oilOn: boolean;
    oil: number;
    oilBands: number;
    /** thinner below 0, thicker above */
    oilHue: number;
    prismOn: boolean;
    prismKind: PrismKind;
    /** the middle of the clear spot, as shares of the photo's width and height */
    prismAt: { x: number; y: number };
    /** or a swirl's rings */
    prismSlices: number;
    prismSize: number;
    /** -100 and 100 are half a slice each way, or half the way round for a mirror or a swirl */
    prismTurn: number;
    prismFringe: number;
    diopterOn: boolean;
    /** a point on its edge, as shares of the photo's width and height */
    diopterAt: { x: number; y: number };
    /** which side of the photo it covers, in degrees anticlockwise from the right */
    diopterWay: number;
    diopter: number;
    diopterBlur: number;
    ribsOn: boolean;
    ribs: number;
    /** degrees anticlockwise from the right; the ribs run across it */
    ribsWay: number;
    ribsWide: number;
    leakOn: boolean;
    /** the light leak: how far in it comes, and from which side in degrees */
    leak: number;
    leakWay: number;
    leakLight: number;
    /** 0 is film's own red and orange; -100 and 100 meet halfway round the wheel */
    leakHue: number;
    /** which of its shapes it has */
    leakShape: number;
    grainOn: boolean;
    grain: GrainKind;
    amount: number;
    size: number;
    roughness: number;
    /** how far each colour's grain strays from the others */
    colour: number;
    /** smaller film is enlarged more, so its grain is bigger */
    format: Format;
    halationOn: boolean;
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
    // sunlit skin, which takes in reds and oranges
    heat: [206, 120, 82],
    reach: 60,
    hot: 0,
    cold: 0,
    turn: 0,
    rim: 75,
    toned: null,
    exposure: 0,
    midtones: 0,
    contrast: 0,
    clarity: 0,
    sharpen: 0,
    dehaze: 0,
    highlights: 0,
    shadows: 0,
    warmth: 0,
    tint: 0,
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
    graded: 100,
    balance: 0,
    blend: 50,
    streak: 0,
    way: 0,
    layers: [],
    subject: null,
    subjectOnly: false,
    split: 0,
    splitKind: 'shift',
    splitWay: 0,
    vignetteOn: false,
    vignette: -40,
    vignetteSize: 50,
    vignetteSoft: 60,
    flareOn: false,
    flareKind: 'ghosts',
    flareAt: { x: 0.28, y: 0.24 },
    flare: 50,
    flareSize: 50,
    flareHue: 0,
    oilOn: false,
    oil: 50,
    oilBands: 60,
    oilHue: 0,
    prismOn: false,
    prismKind: 'repeat',
    prismAt: { x: 0.5, y: 0.5 },
    prismSlices: 6,
    prismSize: 40,
    prismTurn: 0,
    prismFringe: 15,
    diopterOn: false,
    diopterAt: { x: 0.5, y: 0.6 },
    diopterWay: 270,
    diopter: 40,
    diopterBlur: 40,
    ribsOn: false,
    ribs: 50,
    ribsWay: 0,
    ribsWide: 30,
    leakOn: false,
    leak: 50,
    leakWay: 0,
    leakLight: 50,
    leakHue: 0,
    leakShape: 0,
    grainOn: false,
    grain: 'film',
    amount: 20,
    size: 50,
    roughness: 40,
    colour: 30,
    format: '35mm',
    halationOn: false,
    halation: 60,
    own: false,
    hue: 24,
    spread: 50,
    threshold: 50,
    mist: 0,
};

/** what Temp and Tint do to red, green and blue; Tint leaves greys as bright as they were */
export function balanceOf(
    look: Pick<Look, 'warmth' | 'tint'>,
): [number, number, number] {
    const warm = look.warmth / 500;
    const pink = look.tint / 700;
    return [
        (1 + warm) * (1 + pink),
        1 - pink * (0.413 / 0.587),
        (1 - warm) * (1 + pink),
    ];
}

/** a look kept from before, with a fresh start for any setting added since */
export function mended(kept: Partial<Look> & OldSubject): Look {
    const known = Object.entries(kept).filter(([key]) => key in START);
    const look = { ...START, ...(Object.fromEntries(known) as Partial<Look>) };
    // these were once on whenever they weren't 0
    for (const [dial, on] of [
        ['vignette', 'vignetteOn'],
        ['leak', 'leakOn'],
        ['amount', 'grainOn'],
    ] as const) {
        if (on in kept) continue;
        look[on] = !!kept[dial];
        look[dial] ||= START[dial];
    }
    if (!('halationOn' in kept)) {
        look.halationOn = !!(kept.halation || kept.mist);
        if (!look.halationOn) look.halation = START.halation;
    }
    look.layers = look.layers.map((layer) => ({
        ...layer,
        edits: { ...UNTOUCHED, ...layer.edits },
    }));
    // the subject was once an ellipse of its own
    const drawn = layerFrom(kept);
    if (drawn) {
        look.layers = [drawn];
        look.subject = drawn.id;
        look.subjectOnly = !!kept.invert;
    }
    return look;
}
