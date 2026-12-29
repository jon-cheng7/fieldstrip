// A look: every setting that turns the photo into the picture

export type GrainKind = 'film' | 'speckle' | 'dither';
export type Format = '16mm' | '35mm' | '120';

export interface Look {
    style: string;
    /** slides the style's colours through the tones, -100 to 100 */
    shift: number;
    strength: number;
    exposure: number;
    midtones: number;
    contrast: number;
    highlights: number;
    shadows: number;
    warmth: number;
    saturation: number;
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
    style: 'thermal',
    shift: 0,
    strength: 100,
    exposure: 0,
    midtones: 0,
    contrast: 0,
    highlights: 0,
    shadows: 0,
    warmth: 0,
    saturation: 0,
    grain: 'film',
    amount: 40,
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
