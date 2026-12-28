// A look: every setting that turns the photo into the picture

export type GrainKind = 'film' | 'speckle' | 'dither';
export type Format = '16mm' | '35mm' | '120';

export interface Look {
    style: string;
    /** slides the style's colours through the tones, -100 to 100 */
    shift: number;
    strength: number;
    exposure: number;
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
};
