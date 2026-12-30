// Burn's colours: whatever is like the colour the heat is on turns to fire, and greys turn cold

import type { Look } from './look.ts';
import { labOf, smooth, unlab } from './recolour.ts';

export type Heat = Pick<Look, 'heat' | 'reach' | 'hot' | 'cold'>;

/** [tone 0-100, colour], darkest first */
type Stops = [number, string][];

const HOT: Stops = [
    [0, '#000000'],
    [12, '#1c0202'],
    [28, '#8c140a'],
    [44, '#e4340c'],
    [64, '#fa5e10'],
    [82, '#ff9a20'],
    [93, '#ffdc68'],
    [100, '#fff8dc'],
];
const COLD: Stops = [
    [0, '#000000'],
    [14, '#010608'],
    [30, '#083850'],
    [48, '#1f4e8c'],
    [64, '#4f58a4'],
    [79, '#8468b4'],
    [89, '#a898c4'],
    [95, '#b4dcc8'],
    [100, '#f8ffec'],
];
/** where the two meet */
const SEAM: Stops = [
    [0, '#000000'],
    [30, '#0c3414'],
    [60, '#3c8a34'],
    [100, '#d8f0a0'],
];

/** colours along each side of the cube; more than a film has, as these change faster */
const SIDE = 33;
/** how far the Hot and Cold sliders turn their colours, in radians */
const TURN = Math.PI / 2;
/** cubes kept, for dragging back and forth */
const KEPT = 12;

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** a list as 256 rgb triples, its colours turned round the wheel */
function rampOf(stops: Stops, turn: number): Float32Array {
    const ramp = new Float32Array(256 * 3);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const inks = stops.map(([at, hex]) => ({
        at: at / 100,
        rgb: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    }));
    const rgb = [0, 0, 0];
    for (let i = 0; i < 256; i++) {
        const t = i / 255;
        const next = Math.max(
            1,
            inks.findIndex(({ at }) => at >= t),
        );
        const [a, b] = [inks[next - 1]!, inks[next]!];
        const along = (t - a.at) / (b.at - a.at);
        for (let c = 0; c < 3; c++)
            rgb[c] = a.rgb[c]! + (b.rgb[c]! - a.rgb[c]!) * along;
        if (turn) {
            const [L, A, B] = labOf(rgb[0]!, rgb[1]!, rgb[2]!);
            unlab(L, A * cos - B * sin, A * sin + B * cos, rgb);
        }
        ramp.set(rgb, i * 3);
    }
    return ramp;
}

/** how strong a colour is for how bright it is, so a dark brown counts as much as an orange */
const strengthOf = (L: number, A: number, B: number): number =>
    Math.hypot(A, B) / Math.max(L, 0.2);

/** too grey to have a heat of its own */
export function isGrey([r, g, b]: Look['heat']): boolean {
    return strengthOf(...labOf(r / 255, g / 255, b / 255)) < 0.05;
}

function made({ heat, reach, hot, cold }: Heat): Uint8Array<ArrayBuffer> {
    const fire = rampOf(HOT, (hot / 100) * TURN);
    const ice = rampOf(COLD, (cold / 100) * TURN);
    const seam = rampOf(SEAM, 0);
    const [pL, pA, pB] = labOf(heat[0] / 255, heat[1] / 255, heat[2] / 255);
    const strong = strengthOf(pL, pA, pB);
    const wide = reach / 100;
    // how far round the wheel still burns, in radians, and how weak a colour can be
    const round = 0.3 + 0.9 * wide;
    const weakest = Math.max(0.05, strong * (0.92 - 0.75 * wide));

    const table = new Uint8Array(SIDE ** 3 * 3);
    const most = SIDE - 1;
    const rgb = [0, 0, 0];
    let i = 0;
    for (let z = 0; z < SIDE; z++)
        for (let y = 0; y < SIDE; y++)
            for (let x = 0; x < SIDE; x++, i += 3) {
                const [r, g, b] = [x / most, y / most, z / most];
                const [L, A, B] = labOf(r, g, b);
                const at =
                    Math.round((r * 0.299 + g * 0.587 + b * 0.114) * 255) * 3;
                const vivid = strengthOf(L, A, B);
                const off = Math.abs(
                    Math.atan2(pA * B - pB * A, pA * A + pB * B + 1e-9),
                );
                const burns =
                    (1 - smooth(round * 0.6, round, off)) *
                    smooth(weakest * 0.7, weakest * 1.3, vivid);
                // other strong colours keep their hue, only deeper
                const keeps =
                    smooth(round, round * 1.4, off) * smooth(0.14, 0.3, vivid);
                const deep = L * (0.72 + 0.28 * L);
                unlab(deep, A * 1.35, B * 1.35, rgb);
                const edge = 4 * burns * (1 - burns) * 0.55;
                for (let c = 0; c < 3; c++) {
                    const cool =
                        ice[at + c]! + (rgb[c]! - ice[at + c]!) * keeps;
                    const both = cool + (fire[at + c]! - cool) * burns;
                    table[i + c] = Math.round(
                        clamp(both + (seam[at + c]! - both) * edge) * 255,
                    );
                }
            }
    return table;
}

const known = new Map<string, Uint8Array<ArrayBuffer>>();

/** what Burn turns every colour into, as a cube like a film's */
export function burnt(look: Heat): Uint8Array<ArrayBuffer> {
    const key = JSON.stringify([look.heat, look.reach, look.hot, look.cold]);
    const table = known.get(key) ?? made(look);
    // the ones used last stay longest
    known.delete(key);
    known.set(key, table);
    if (known.size > KEPT) known.delete(known.keys().next().value!);
    return table;
}
