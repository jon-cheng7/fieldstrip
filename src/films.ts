// What each film turns every colour into, as cubes of colours to look up and blend between.
// The packed tables are adapted from Fotufilm's profiles; see films/LICENCE.txt

import { burnt, type Heat } from './burn.ts';
import packed from './films/tables.bin?url&inline';
import { infrared } from './infrared.ts';
import { turquoise } from './turquoise.ts';

/** in the order the tables are packed */
const FILMS = ['portra', 'kodachrome', 'phoenix', 'purple'] as const;
export type Film = (typeof FILMS)[number] | 'infrared' | 'turquoise' | 'burn';

/** colours along each side of a film's cube */
const SIDE = 17;
const LENGTH = SIDE ** 3 * 3;

const all = Uint8Array.from(atob(packed.slice(packed.indexOf(',') + 1)), (c) =>
    c.charCodeAt(0),
);

/** a cube worked out from what each colour becomes */
const cubeOf = (
    become: (r: number, g: number, b: number) => number[],
): Uint8Array<ArrayBuffer> =>
    Uint8Array.from({ length: LENGTH }, (_, i) => {
        const at = Math.floor(i / 3);
        const most = SIDE - 1;
        const made = become(
            (at % SIDE) / most,
            (Math.floor(at / SIDE) % SIDE) / most,
            Math.floor(at / SIDE ** 2) / most,
        );
        return Math.round(made[i % 3]! * 255);
    });
const worked = { infrared: cubeOf(infrared), turquoise: cubeOf(turquoise) };

/** how many colours are along each side of a cube */
export const sideOf = (table: Uint8Array): number =>
    Math.round(Math.cbrt(table.length / 3));

/** a film's colours as rgb bytes; red moves fastest, then green, then blue */
export function tableOf(film: Film, look: Heat): Uint8Array<ArrayBuffer> {
    if (film === 'burn') return burnt(look);
    if (film === 'infrared' || film === 'turquoise') return worked[film];
    const from = FILMS.indexOf(film) * LENGTH;
    return all.subarray(from, from + LENGTH);
}

/** puts what a colour becomes into `to`; everything is 0-1 */
export function expose(
    table: Uint8Array,
    r: number,
    g: number,
    b: number,
    to: number[],
): void {
    const side = sideOf(table);
    const most = side - 1;
    const x = Math.min(most - 1, Math.floor(r * most));
    const y = Math.min(most - 1, Math.floor(g * most));
    const z = Math.min(most - 1, Math.floor(b * most));
    const fx = r * most - x;
    const fy = g * most - y;
    const fz = b * most - z;
    const down = side * 3;
    const back = side * down;
    const at = z * back + y * down + x * 3;
    for (let c = 0; c < 3; c++) {
        const i = at + c;
        const row = (from: number): number =>
            table[from]! * (1 - fx) + table[from + 3]! * fx;
        const near = row(i) * (1 - fy) + row(i + down) * fy;
        const far = row(i + back) * (1 - fy) + row(i + back + down) * fy;
        to[c] = (near * (1 - fz) + far * fz) / 255;
    }
}
