// Ribbed glass held in front of the picture, which slices it into strips

import type { Look } from './look.ts';

export interface Glass {
    /** which way the ribs repeat, y down; how wide each is, in long sides; how strongly they bend */
    ribs: [number, number, number, number];
    /** the furthest anything is seen from where it was, in long sides */
    reach: number;
}

/** null when there's none in the way */
export function glassOf(look: Look): Glass | null {
    if (!look.ribsOn || !look.ribs) return null;
    const turn = (look.ribsWay * Math.PI) / 180;
    const wide = 0.01 + (look.ribsWide / 100) * 0.12;
    const bend = look.ribs / 100;
    return {
        ribs: [Math.cos(turn), -Math.sin(turn), wide, bend],
        // matches glassy() in develop.glsl
        reach: bend * wide * 1.5,
    };
}
