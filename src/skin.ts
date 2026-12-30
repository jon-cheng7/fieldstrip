// Finds the skin in a photo, by its colour alone, for the Skin key in the Lens menu

import { shown } from './light.ts';
import type { Photo } from './photo.ts';
import { framed, type Frame } from './frame.ts';
import type { Swatch } from './look.ts';
import { freshSwatch, labOf, smooth } from './recolour.ts';

/** skin's hue in OKLab, in degrees, and how far it strays; pale or deep, it's nearly the same */
const HUE = 52;
const STRAY = 13;
/** hues and brightnesses are counted in steps this wide */
const TURN = 5;
const STEP = 0.05;
const ROWS = 360 / TURN;
const COLUMNS = 1 / STEP;
/** the least of the picture that counts, or a stray brown thing would do */
const LEAST = 0.004;
/** past this, more of a colour makes it only a little likelier, or a wooden wall would beat a face */
const PLENTY = 0.03;
/** a style that leaves less colour than this has no skin colour to change */
const FAINT = 0.02;

/** how much a colour is like skin, 0-1 */
function likeness(L: number, vivid: number, hue: number): number {
    const off = (((hue - HUE + 540) % 360) - 180) / STRAY;
    return (
        Math.exp(-off * off) *
        // deeper skin has less room to be vivid
        smooth(0.03, 0.06, vivid / Math.max(L, 0.1)) *
        (1 - smooth(0.12, 0.16, vivid)) *
        smooth(0.12, 0.2, L) *
        (1 - smooth(0.92, 0.97, L))
    );
}

/** a swatch that lightens the skin and takes some orange out; null when there's none to be seen.
 *  It's looked for in the photo as it was shot, and picked from `seen`, the same photo in its style */
export function skinIn(
    photo: Photo,
    frame: Frame,
    seen: ImageData,
): Swatch | null {
    const { range } = photo.levels;
    const { data, width, height } =
        range > 1 ? shown(photo.sample, range) : photo.sample;
    const { from, turn, ...picture } = framed(photo, frame);
    const step = photo.width / width;
    /** how much each is like skin in all, and how many there are */
    const likes = new Float32Array(ROWS * COLUMNS);
    const counts = new Float32Array(ROWS * COLUMNS);
    const found: { i: number; row: number; column: number; much: number }[] =
        [];
    let all = 0;
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const dx = (x + 0.5) * step - from[0];
            const dy = (y + 0.5) * step - from[1];
            const across = turn[0] * dx + turn[1] * dy;
            const down = turn[2] * dx + turn[3] * dy;
            if (across < 0 || down < 0) continue;
            if (across > picture.width || down > picture.height) continue;
            all++;
            const i = (y * width + x) * 4;
            const [L, a, b] = labOf(
                data[i]! / 255,
                data[i + 1]! / 255,
                data[i + 2]! / 255,
            );
            const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
            const much = likeness(L, Math.hypot(a, b), hue);
            if (much < 0.1) continue;
            const row = Math.floor(hue / TURN) % ROWS;
            const column = Math.min(COLUMNS - 1, Math.floor(L / STEP));
            likes[row * COLUMNS + column]! += much;
            counts[row * COLUMNS + column]! += 1;
            found.push({ i, row, column, much });
        }

    /** how likely a colour is to be the skin, along with the steps either side */
    const chance = (row: number, column: number): number => {
        let much = 0;
        let count = 0;
        for (let j = -1; j <= 1; j++)
            for (let i = -1; i <= 1; i++) {
                const at = column + i;
                if (at < 0 || at >= COLUMNS) continue;
                const cell = ((row + j + ROWS) % ROWS) * COLUMNS + at;
                much += likes[cell]!;
                count += counts[cell]!;
            }
        if (much < all * LEAST || !count) return 0;
        return (much / (much + all * PLENTY)) * (much / count) ** 2;
    };
    let best = { row: 0, column: 0, sure: 0 };
    for (let row = 0; row < ROWS; row++)
        for (let column = 0; column < COLUMNS; column++) {
            const sure = chance(row, column);
            if (sure > best.sure) best = { row, column, sure };
        }
    if (!best.sure) return null;

    const sum: [number, number, number] = [0, 0, 0];
    let total = 0;
    for (const { i, row, column, much } of found) {
        if (Math.abs(row - best.row) > 1) continue;
        if (Math.abs(column - best.column) > 1) continue;
        for (const c of [0, 1, 2] as const) sum[c] += seen.data[i + c]! * much;
        total += much;
    }
    const at = sum.map((v) => Math.round(v / total)) as typeof sum;
    const [L, a, b] = labOf(at[0] / 255, at[1] / 255, at[2] / 255);
    if (Math.hypot(a, b) < FAINT) return null;
    // the same step shows more on deeper skin
    const pale = smooth(0.4, 0.7, L);
    return {
        ...freshSwatch(at),
        saturation: -Math.round(10 + 10 * pale),
        lightness: Math.round(7 + 8 * pale),
    };
}

/** the same colour as one already picked, near enough */
export const isPicked = (
    { at }: Swatch,
    swatches: readonly Swatch[],
): boolean =>
    swatches.some((other) =>
        at.every((v, c) => Math.abs(v - other.at[c as 0 | 1 | 2]) < 8),
    );
