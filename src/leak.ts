// The light leak: daylight that got in at one side of the camera and fogged the film.
// Red gets through the most, so a leak is red where it fades and paler where it came in

import type { Size } from './frame.ts';
import { wheel, type Ink } from './halation.ts';
import type { Look } from './look.ts';
import { lightestOf } from './preview.ts';
import { styleOf } from './styles.ts';

/** a leak's usual colour, in degrees round the wheel */
const WARM = 16;

export interface Leak {
    /** towards the side it comes from; y runs down */
    side: [number, number];
    /** from the middle to that side, in long sides */
    edge: number;
    /** how far in it comes, as a share of the way across */
    reach: number;
    light: number;
    shape: number;
    ink: Ink;
}

/** null when no light gets in */
export function leakOf(look: Look, { width, height }: Size): Leak | null {
    if (!look.leakOn || !look.leak || !look.leakLight) return null;
    const turn = (look.leakWay * Math.PI) / 180;
    const [x, y] = [Math.cos(turn), -Math.sin(turn)];
    const long = Math.max(width, height);
    return {
        side: [x, y],
        edge: (Math.abs(x) * width + Math.abs(y) * height) / 2 / long,
        reach: (look.leak / 100) * 0.7,
        light: look.leakLight / 50,
        shape: look.leakShape,
        ink: inkOf(look),
    };
}

function inkOf(look: Look): Ink {
    const style = styleOf(look.style);
    const real = (v: number): number => v ** 2.2;
    // black and white film can only go pale, until you choose a colour
    if (look.leakHue === 0 && style.oneLayer) {
        const [r = 1, g = 1, b = 1] = lightestOf(style, look);
        return [real(r) * 0.6, real(g) * 0.6, real(b) * 0.6];
    }
    const [r, g, b] = wheel((WARM + look.leakHue * 1.8 + 360) % 360);
    return [real(r), real(g), real(b)];
}

/** a slow, uneven ripple, 0-1 */
const ripple = (u: number, shape: number): number =>
    0.5 +
    0.25 * Math.sin(u * 5 + shape * 1.7) +
    0.15 * Math.sin(u * 11 + shape * 2.9) +
    0.1 * Math.sin(u * 19 + shape * 4.1);

/** how much light lands at a place, measured from the middle in long sides; matches leaked() in develop.glsl */
export function leakAt(leak: Leak, x: number, y: number): number {
    const { side, edge, reach, light, shape } = leak;
    const deep = Math.max(0, 0.5 - (x * side[0] + y * side[1]) / edge / 2);
    const u = y * side[0] - x * side[1];
    const wide = reach * (0.35 + 0.9 * ripple(u, shape));
    const wash = Math.exp(-1.5 * (deep / wide) ** 2);
    // where most of it gets in
    const spot = (((shape * 0.618) % 1) - 0.5) * 0.7;
    const core =
        Math.exp(-(((u - spot) / 0.16) ** 2)) * Math.exp(-deep / reach / 0.35);
    return light * (wash * (0.3 + 0.9 * ripple(u + 3, shape)) + core * 5);
}
