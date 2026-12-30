// Glass held in front of the picture: ribs that slice it into strips, a prism that repeats or mirrors it
// round a clear spot, or swirls its lights round it, and a diopter: half of a close-up lens over one side

import { placeIn } from './flare.ts';
import { framed, type Frame, type Size } from './frame.ts';
import type { Look } from './look.ts';

type Four = [number, number, number, number];

/** what develop.glsl needs. Lengths are in long sides, places are from the picture's middle, and y runs down */
export interface Glass {
    /** which way the ribs repeat, how wide each is, and how strongly they bend */
    ribs: Four;
    /** the clear spot's middle and radius, and how far its colours spread */
    prism: Four;
    /** how many slices, 0 for no prism; how far they're turned; 1 to mirror them and 0 to repeat */
    slices: [number, number, number];
    /** how many copies a swirl makes of the lights, 0 for none; how much each grows; and which way they wander */
    swirl: Four;
    /** which side the diopter covers, and the point its edge goes through, which stays put as it enlarges */
    diopter: Four;
    /** how much it enlarges beyond life size, and how far it blurs; both 0 for none */
    closer: [number, number];
    /** the furthest anything is seen from where it was */
    reach: number;
    /** some of it spreads or blurs the finished colours, so they must be done first */
    deep: boolean;
}

/** a swirl's copies to a ring; matches develop.glsl */
const TO_A_RING = 10;
/** how much bigger the last ring is than the light it came from */
const GROWN = 5;
/** how far the rings wander off to one side, in long sides */
const WANDER = 0.1;

/** which way the diopter lies in the picture */
export function lieOf(way: number, size: Size, frame: Frame): [number, number] {
    const { turn } = framed(size, frame);
    const [x, y] = [
        Math.cos((way * Math.PI) / 180),
        -Math.sin((way * Math.PI) / 180),
    ];
    return [turn[0] * x + turn[1] * y, turn[2] * x + turn[3] * y];
}

/** and back: the way it covers the photo, from how it lies in the picture */
export function wayOf(x: number, y: number, size: Size, frame: Frame): number {
    const { turn } = framed(size, frame);
    const across = turn[0] * x + turn[2] * y;
    const down = turn[1] * x + turn[3] * y;
    return ((Math.atan2(-down, across) * 180) / Math.PI + 360) % 360;
}

/** null when there's none in the way */
export function glassOf(look: Look, size: Size, frame: Frame): Glass | null {
    const ribbed = look.ribsOn && look.ribs > 0;
    const closer: [number, number] = look.diopterOn
        ? [(look.diopter / 100) * 1.5, (look.diopterBlur / 100) ** 1.5 * 0.03]
        : [0, 0];
    const halved = closer[0] + closer[1] > 0;
    if (!ribbed && !look.prismOn && !halved) return null;

    const turn = (look.ribsWay * Math.PI) / 180;
    const wide = 0.01 + (look.ribsWide / 100) * 0.12;
    const bend = ribbed ? look.ribs / 100 : 0;

    const mirror = look.prismKind === 'mirror';
    const swirls = look.prismOn && look.prismKind === 'swirl';
    const sliced = look.prismOn && !swirls;
    const copies = look.prismSlices * TO_A_RING;
    const off = (look.prismTurn / 100 + 1) * Math.PI;
    // copies with no clear spot would have nothing to repeat
    const clear = (mirror ? 0 : 0.04) + (look.prismSize / 100) * 0.3;
    const [x, y] = placeIn(look.prismAt, size, frame);

    return {
        ribs: [Math.cos(turn), -Math.sin(turn), wide, bend],
        prism: [x, y, clear, look.prismFringe / 100],
        slices: [
            sliced ? look.prismSlices : 0,
            // a mirror starts from below, as above is so often only sky
            mirror
                ? (look.prismTurn / 100 + 1) * Math.PI
                : (look.prismTurn / 100) * (Math.PI / look.prismSlices),
            mirror ? 1 : 0,
        ],
        swirl: [
            swirls ? copies : 0,
            GROWN ** (1 / copies),
            Math.cos(off) * WANDER,
            Math.sin(off) * WANDER,
        ],
        diopter: [
            ...lieOf(look.diopterWay, size, frame),
            ...placeIn(look.diopterAt, size, frame),
        ],
        closer,
        // these match glassy() in develop.glsl
        reach:
            bend * wide * 1.5 +
            (halved
                ? 1.5 - 1.5 / (1 + closer[0] * 1.06) + closer[1] * 2 + 0.01
                : 0) +
            (sliced ? (mirror ? 3 : clear * 2.9) : 0),
        deep: sliced || halved,
    };
}
