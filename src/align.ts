// Lines up two shots of one scene taken by hand: how far the second slid, turned and grew.
// It starts on tiny copies and works up to big ones, and whatever moved in the scene counts for less

import { blur } from './clarity.ts';

export interface Grey {
    width: number;
    height: number;
    data: Float32Array;
}

/** where a place in the first shot is in the second, both measured from the middle in long sides:
 *  x goes to x + a·x − b·y + right, and y to y + b·x + a·y + down */
export interface Shift {
    a: number;
    b: number;
    right: number;
    down: number;
}

export const STILL: Shift = { a: 0, b: 0, right: 0, down: 0 };

/** the copies to work through stop at about this long */
const LEAST = 64;
/** how far a shot may have slid, in long sides, and turned or grown, before we don't believe it */
const FURTHEST = 0.12;
const MOST_TURN = 0.1;
/** about how many pixels each step looks at */
const ENOUGH = 120_000;

export function greyOf({ width, height, data }: ImageData): Grey {
    return {
        width,
        height,
        data: Float32Array.from(
            { length: width * height },
            (_, i) =>
                (data[i * 4]! * 0.299 +
                    data[i * 4 + 1]! * 0.587 +
                    data[i * 4 + 2]! * 0.114) /
                255,
        ),
    };
}

function halved({ width, height, data }: Grey): Grey {
    const [wide, high] = [width >> 1, height >> 1];
    const small = new Float32Array(wide * high);
    for (let y = 0; y < high; y++)
        for (let x = 0; x < wide; x++) {
            const i = y * 2 * width + x * 2;
            small[y * wide + x] =
                (data[i]! +
                    data[i + 1]! +
                    data[i + width]! +
                    data[i + width + 1]!) /
                4;
        }
    return { width: wide, height: high, data: small };
}

/** only the shapes, evenly strong, so a brighter shot looks the same as a darker one */
function shapes({ width, height, data }: Grey): Grey {
    const reach = Math.max(2, Math.round(Math.max(width, height) * 0.03));
    const round = blur(data, width, height, reach);
    const made = data.map((v, i) => v - round[i]!);
    let sum = 0;
    for (const v of made) sum += v * v;
    const strong = Math.sqrt(sum / made.length) + 1e-4;
    return { width, height, data: made.map((v) => v / strong) };
}

/** each copy half the size of the one before, biggest first */
function copies(grey: Grey): Grey[] {
    const all = [grey];
    for (let last = grey; Math.max(last.width, last.height) >= LEAST * 2;) {
        last = halved(last);
        all.push(last);
    }
    return all.map(shapes);
}

/** solves four equations in four unknowns; null when they don't settle it */
function solved(rows: number[][]): number[] | null {
    for (let i = 0; i < 4; i++) {
        let best = i;
        for (let j = i + 1; j < 4; j++)
            if (Math.abs(rows[j]![i]!) > Math.abs(rows[best]![i]!)) best = j;
        [rows[i], rows[best]] = [rows[best]!, rows[i]!];
        const row = rows[i]!;
        if (Math.abs(row[i]!) < 1e-9) return null;
        for (let j = 0; j < 4; j++) {
            if (j === i) continue;
            const much = rows[j]![i]! / row[i]!;
            for (let k = i; k < 5; k++) rows[j]![k]! -= much * row[k]!;
        }
    }
    return rows.map((row, i) => row[4]! / row[i]!);
}

/** how unlike the two are when lined up this way, and the step that would bring them closer */
function compare(
    first: Grey,
    second: Grey,
    { a, b, right, down }: Shift,
    /** pixels of the biggest copy to each of ours, and that copy's size */
    size: number,
    whole: { width: number; height: number },
    /** how unlike a pixel can be before it counts for less */
    loose: number,
): { unlike: number; step: number[] | null } {
    const { width, height, data } = first;
    const long = Math.max(whole.width, whole.height);
    const [midX, midY] = [whole.width / long / 2, whole.height / long / 2];
    const skip = Math.max(1, Math.round(Math.sqrt((width * height) / ENOUGH)));
    const rows = [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0]);
    let unlike = 0;
    let count = 0;
    for (let j = 1; j < height - 1; j += skip)
        for (let i = 1; i < width - 1; i += skip) {
            const x = ((i + 0.5) * size) / long - midX;
            const y = ((j + 0.5) * size) / long - midY;
            const u = ((x + a * x - b * y + right + midX) * long) / size - 0.5;
            const v = ((y + b * x + a * y + down + midY) * long) / size - 0.5;
            const [p, q] = [Math.floor(u), Math.floor(v)];
            if (p < 0 || q < 0 || p >= width - 1 || q >= height - 1) continue;
            const [fx, fy] = [u - p, v - q];
            const at = q * width + p;
            const c00 = second.data[at]!;
            const c10 = second.data[at + 1]!;
            const c01 = second.data[at + width]!;
            const c11 = second.data[at + width + 1]!;
            const top = c00 + (c10 - c00) * fx;
            const foot = c01 + (c11 - c01) * fx;
            const off = top + (foot - top) * fy - data[j * width + i]!;
            const part = (off / loose) ** 2;
            unlike += part / (1 + part);
            count++;
            const heed = 1 / (1 + part) ** 2;
            const across =
                (((c10 - c00) * (1 - fy) + (c11 - c01) * fy) * long) / size;
            const along = ((foot - top) * long) / size;
            const ways = [
                across * x + along * y,
                along * x - across * y,
                across,
                along,
            ];
            for (let m = 0; m < 4; m++) {
                const row = rows[m]!;
                const pull = ways[m]! * heed;
                for (let n = 0; n < 4; n++) row[n]! += pull * ways[n]!;
                row[4]! -= pull * off;
            }
        }
    // most of both must still overlap
    const enough = count > (width * height * 0.4) / (skip * skip);
    return {
        unlike: enough ? unlike / count : Infinity,
        step: enough ? solved(rows) : null,
    };
}

/** how the second shot lies over the first; STILL when nothing lines them up better than leaving them */
export function align(one: Grey, two: Grey): Shift {
    const [firsts, seconds] = [copies(one), copies(two)];
    const from = firsts.length - 1;
    let shift = STILL;

    // the tiniest copies are tried every which way, as a step can't find its way from far off
    const tiny = 2 ** from;
    const long = Math.max(one.width, one.height);
    const far = Math.ceil((FURTHEST * long) / tiny);
    let least = Infinity;
    for (let down = -far; down <= far; down++)
        for (let right = -far; right <= far; right++) {
            const tried = {
                ...STILL,
                right: (right * tiny) / long,
                down: (down * tiny) / long,
            };
            const { unlike } = compare(
                firsts[from]!,
                seconds[from]!,
                tried,
                tiny,
                one,
                1,
            );
            if (unlike < least) [least, shift] = [unlike, tried];
        }

    for (let n = from; n >= 0; n--)
        for (let i = 0; i < 12; i++) {
            const { step } = compare(
                firsts[n]!,
                seconds[n]!,
                shift,
                2 ** n,
                one,
                0.6,
            );
            if (!step) break;
            const [a, b, right, down] = step as [
                number,
                number,
                number,
                number,
            ];
            shift = {
                a: shift.a + a,
                b: shift.b + b,
                right: shift.right + right,
                down: shift.down + down,
            };
            const moved = Math.hypot(a, b) + Math.hypot(right, down);
            if (moved * long < 0.02 * 2 ** n) break;
        }

    const wild =
        !Number.isFinite(shift.a + shift.b + shift.right + shift.down) ||
        Math.hypot(shift.right, shift.down) > FURTHEST * 1.5 ||
        Math.hypot(shift.a, shift.b) > MOST_TURN;
    if (wild) return STILL;
    // on a smaller copy, as a slight nudge smooths noise and would look better for it
    const on = Math.min(2, from);
    const judge = (how: Shift): number =>
        compare(firsts[on]!, seconds[on]!, how, 2 ** on, one, 0.6).unlike;
    // shots from a tripod are best left alone, so it must be clearly better
    return judge(shift) < judge(STILL) * 0.97 ? shift : STILL;
}
