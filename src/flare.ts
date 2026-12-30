// The lens flare: a bright light bouncing about inside the lens. It stays on its light when you crop

import { framed, type Frame, type Size } from './frame.ts';
import { wheel, type Ink } from './halation.ts';
import type { FlareKind, Look } from './look.ts';
import { styleOf } from './styles.ts';

export interface Flare {
    /** as develop.glsl numbers them */
    kind: number;
    /** the light, from the picture's middle in long sides */
    at: [number, number];
    bright: number;
    size: number;
    /** how far its colours are turned, 0-1, and how strong they are */
    hue: number;
    vivid: number;
    ink: Ink;
}

const KINDS: Record<FlareKind, number> = { ghosts: 1, streak: 2, star: 3 };

/** each kind's own colour */
const INKS: Record<FlareKind, Ink> = {
    ghosts: [1, 0.84, 0.62],
    streak: [0.22, 0.46, 1],
    star: [1, 0.9, 0.74],
};

/** where a place in the photo is in the picture: from its middle, in long sides */
export function placeIn(
    at: { x: number; y: number },
    size: Size,
    frame: Frame,
): [number, number] {
    const { width, height, from, turn } = framed(size, frame);
    const x = at.x * size.width - from[0];
    const y = at.y * size.height - from[1];
    const long = Math.max(width, height);
    return [
        (turn[0] * x + turn[1] * y - width / 2) / long,
        (turn[2] * x + turn[3] * y - height / 2) / long,
    ];
}

/** null when there's none to draw */
export function flareOf(look: Look, size: Size, frame: Frame): Flare | null {
    if (!look.flareOn || !look.flare) return null;
    const plain = look.flareHue === 0;
    // black and white film stays that way, until you choose a colour
    const grey = plain && styleOf(look.style).oneLayer;
    const [r, g, b] = wheel((look.flareHue * 1.8 + 360) % 360);
    return {
        kind: KINDS[look.flareKind],
        at: placeIn(look.flareAt, size, frame),
        bright: look.flare / 50,
        size: 0.4 + look.flareSize * 0.012,
        hue: look.flareHue / 200,
        vivid: grey ? 0 : 1,
        ink: grey
            ? [0.8, 0.8, 0.8]
            : plain
              ? INKS[look.flareKind]
              : [r ** 2.2, g ** 2.2, b ** 2.2],
    };
}
