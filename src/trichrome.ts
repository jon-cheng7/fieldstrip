// The trichrome: three shots of one scene, red from the first, green from the second and blue from the third.
// Whatever stayed still has its own colours, and whatever moved comes apart into bright ones

import { align, greyOf, STILL, type Grey, type Shift } from './align.ts';
import { smaller } from './clarity.ts';
import { el, pen } from './dom.ts';
import type { Size } from './frame.ts';

/** the long side they're lined up at */
const LONG = 2048;
/** shots further apart in brightness than this were meant to be */
const APART = 0.6;

export class Mismatch extends Error {}

/** how to draw a shot over the green one, as a canvas transform */
export function placed(
    { a, b, right, down }: Shift,
    shot: Size,
    onto: Size,
): [number, number, number, number, number, number] {
    const long = Math.max(onto.width, onto.height);
    const size = long / Math.max(shot.width, shot.height);
    // the way back from the shot to the green one
    const all = (1 + a) ** 2 + b ** 2;
    const [c, s] = [((1 + a) / all) * size, (-b / all) * size];
    const x = shot.width / 2 + (right * long) / size;
    const y = shot.height / 2 + (down * long) / size;
    return [
        c,
        s,
        -s,
        c,
        onto.width / 2 - c * x + s * y,
        onto.height / 2 - s * x - c * y,
    ];
}

/** the part all of them cover, in whole pixels */
export function shared(
    all: { size: Size; how: ReturnType<typeof placed> }[],
    { width, height }: Size,
): { left: number; top: number; width: number; height: number } {
    let [left, top, right, foot] = [0, 0, width, height];
    for (const { size, how } of all) {
        const [a, b, c, d, e, f] = how;
        const at = (x: number, y: number): [number, number] => [
            a * x + c * y + e,
            b * x + d * y + f,
        ];
        const nw = at(0, 0);
        const ne = at(size.width, 0);
        const sw = at(0, size.height);
        const se = at(size.width, size.height);
        left = Math.max(left, nw[0], sw[0]);
        top = Math.max(top, nw[1], ne[1]);
        right = Math.min(right, ne[0], se[0]);
        foot = Math.min(foot, sw[1], se[1]);
    }
    // a hair over is only rounding
    left = Math.ceil(left - 0.01);
    top = Math.ceil(top - 0.01);
    return {
        left,
        top,
        width: Math.floor(right + 0.01) - left,
        height: Math.floor(foot + 0.01) - top,
    };
}

/** how much to dim each shot so they're as bright as the darkest, or a brighter one would tint the lot */
export function evened(greys: Grey[]): number[] {
    const middles = greys.map(({ data }) => {
        const some = data.filter((_, i) => i % 37 === 0).sort();
        return some[some.length >> 1] ?? 0;
    });
    const least = Math.min(...middles);
    if (least <= APART * Math.max(...middles)) return greys.map(() => 1);
    return middles.map((v) => least / v);
}

/** in the order they were shot, going by their numbers */
const inOrder = (files: File[]): File[] =>
    [...files].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true }),
    );

/** throws a Mismatch when they aren't the same shape, or something else when one can't be read */
export async function merge(files: File[]): Promise<File> {
    const shots: ImageBitmap[] = [];
    try {
        const ordered = inOrder(files);
        for (const file of ordered) shots.push(await createImageBitmap(file));
        const green = shots[1]!;
        const shape = green.width / green.height;
        if (shots.some((s) => Math.abs(s.width / s.height / shape - 1) > 0.005))
            throw new Mismatch();

        const greys = shots.map((shot) => greyOf(smaller(shot, LONG)));
        const middle = greys[1]!;
        const layers = shots.map((size, i) => {
            const grey = greys[i]!;
            const alike =
                grey.width === middle.width && grey.height === middle.height;
            const shift = i === 1 || !alike ? STILL : align(middle, grey);
            return { size, how: placed(shift, size, green) };
        });
        const { left, top, width, height } = shared(layers, green);
        const light = evened(greys);

        const canvas = el('canvas');
        const layer = el('canvas');
        canvas.width = layer.width = width;
        canvas.height = layer.height = height;
        const ctx = pen(canvas);
        const under = pen(layer);
        ctx.fillRect(0, 0, width, height);
        ctx.globalCompositeOperation = 'lighter';
        under.imageSmoothingQuality = 'high';
        layers.forEach(({ how }, i) => {
            under.setTransform(1, 0, 0, 1, 0, 0);
            under.globalCompositeOperation = 'source-over';
            const tint = [0, 0, 0];
            tint[i] = Math.round(light[i]! * 255);
            under.fillStyle = `rgb(${tint.join(' ')})`;
            under.fillRect(0, 0, width, height);
            under.globalCompositeOperation = 'multiply';
            const [a, b, c, d, e, f] = how;
            under.setTransform(a, b, c, d, e - left, f - top);
            under.drawImage(shots[i]!, 0, 0);
            ctx.drawImage(layer, 0, 0);
        });
        const blob = await new Promise<Blob | null>((done) =>
            canvas.toBlob(done, 'image/jpeg', 1),
        );
        if (!blob) throw new Error('no room to merge');
        const name = ordered[0]!.name.replace(/\.[^.]*$/, '');
        return new File([blob], `${name} trichrome.jpg`, { type: blob.type });
    } finally {
        for (const shot of shots) shot.close();
    }
}
