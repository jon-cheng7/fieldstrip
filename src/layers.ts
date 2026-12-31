// Layers: each has a mask on the photo, and edits that only show where that falls

export type MaskKind = 'subject' | 'linear' | 'radial' | 'alpha';

/** a place in the photo, as shares of its width and height */
export interface Place {
    x: number;
    y: number;
}

/** one piece of a layer's mask */
export interface Shape {
    kind: MaskKind;
    /** it takes away from the shapes before it */
    cut: boolean;
    /** a radial's middle, or where a linear is still full */
    x: number;
    y: number;
    /** where a linear has faded out */
    bx: number;
    by: number;
    /** a radial's size each way, as shares of the photo's long side */
    rx: number;
    ry: number;
    /** degrees clockwise */
    turn: number;
    /** how much of a radial is spent fading, or how far a subject's outline is softened, 0-100 */
    feather: number;
    /** a subject's or an alpha's picture, by its name in masks.ts */
    map: string;
}

/** what a layer can change */
export interface Edits {
    exposure: number;
    contrast: number;
    midtones: number;
    highlights: number;
    shadows: number;
    warmth: number;
    tint: number;
    saturation: number;
    clarity: number;
    /** how much of the photo's filter shows, 0-100 */
    filter: number;
}

export interface Layer {
    id: number;
    name: string;
    /** its edits are off, but it can still be the subject */
    hidden: boolean;
    invert: boolean;
    /** never empty */
    shapes: readonly Shape[];
    edits: Edits;
}

export const UNTOUCHED: Edits = {
    exposure: 0,
    contrast: 0,
    midtones: 0,
    highlights: 0,
    shadows: 0,
    warmth: 0,
    tint: 0,
    saturation: 0,
    clarity: 0,
    filter: 100,
};

export const EDIT_NAMES: Record<keyof Edits, string> = {
    exposure: 'Exposure',
    contrast: 'Contrast',
    midtones: 'Midtones',
    highlights: 'Highlights',
    shadows: 'Shadows',
    warmth: 'Temp',
    tint: 'Tint',
    saturation: 'Saturation',
    clarity: 'Clarity',
    filter: 'Filter',
};

export const KINDS: Record<MaskKind, string> = {
    subject: 'Subject',
    linear: 'Linear',
    radial: 'Radial',
    alpha: 'Alpha',
};

/** develop.glsl has room for this many */
export const MOST_LAYERS = 8;
export const MOST_SHAPES = 5;

/** the picture an alpha starts with: the photo's own light */
export const LIGHT = 'light';

/** it's a picture over the whole photo, so it can't be moved or sized */
export const isPicture = (kind: MaskKind): boolean =>
    kind === 'subject' || kind === 'alpha';

/** the feather a new one has */
export const featherOf = (kind: MaskKind): number =>
    kind === 'subject' ? 0 : 50;

const changed = ({ edits }: Layer): (keyof Edits)[] =>
    (Object.keys(UNTOUCHED) as (keyof Edits)[]).filter(
        (key) => edits[key] !== UNTOUCHED[key],
    );

/** it changes nothing yet */
export const isIdle = (layer: Layer): boolean => !changed(layer).length;

/** it changes the light or colour, not just how much filter there is */
export const isLit = (layer: Layer): boolean =>
    changed(layer).some((key) => key !== 'filter');

export function shapeOf(
    kind: MaskKind,
    at: Pick<Shape, 'x' | 'y' | 'bx' | 'by'>,
    cut = false,
    map = LIGHT,
): Shape {
    const size = cut ? 0.09 : 0.13;
    return {
        kind,
        cut,
        ...at,
        rx: size,
        ry: size,
        turn: 0,
        feather: featherOf(kind),
        map,
    };
}

/** a layer to go on top of the others, with the next free name */
export function layerOf(shape: Shape, others: readonly Layer[]): Layer {
    const name = KINDS[shape.kind];
    const used = others
        .filter((l) => l.name.startsWith(`${name} `))
        .map((l) => Number(l.name.slice(name.length + 1)));
    return {
        id: Math.max(0, ...others.map((l) => l.id)) + 1,
        name: `${name} ${Math.max(0, ...used) + 1}`,
        hidden: false,
        invert: false,
        shapes: [shape],
        edits: { ...UNTOUCHED },
    };
}

/** the ellipse a subject once was; `feather` went outwards from its line */
export interface OldSubject {
    still?: {
        x: number;
        y: number;
        w: number;
        h: number;
        turn: number;
    } | null;
    feather?: number;
    invert?: boolean;
}

export function layerFrom({ still, feather = 40 }: OldSubject): Layer | null {
    if (!still) return null;
    const { x, y, w, h, turn } = still;
    const fade = Math.max(0.02, (feather / 100) * 1.5);
    const shape = shapeOf('radial', { x, y, bx: x, by: y });
    return layerOf(
        {
            ...shape,
            rx: w * (1 + fade),
            ry: h * (1 + fade),
            turn,
            feather: Math.round((fade / (1 + fade)) * 100),
        },
        [],
    );
}

/** keeps every mask on the same thing when the photo under it moves; `size` is for when it's enlarged too */
export function carriedAlong(
    layers: readonly Layer[],
    along: (at: Place) => Place,
    size = 1,
): readonly Layer[] {
    if (!layers.length) return layers;
    return layers.map((layer) => ({
        ...layer,
        shapes: layer.shapes.map((shape) => {
            const from = along({ x: shape.x, y: shape.y });
            const to = along({ x: shape.bx, y: shape.by });
            return {
                ...shape,
                x: from.x,
                y: from.y,
                bx: to.x,
                by: to.y,
                rx: shape.rx * size,
                ry: shape.ry * size,
            };
        }),
    }));
}
