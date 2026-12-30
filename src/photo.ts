// The photo being edited: the original, and smaller copies for whatever doesn't need all of it

import { el, pen } from './dom.ts';
import { canvasOf, openFile } from './files.ts';
import type { Mix } from './frame.ts';
import { shown } from './light.ts';
import { levelsOf, type Levels } from './preview.ts';
import { flattened, type Deep } from './raw.ts';
import {
    inOrder,
    mixOnto,
    readied,
    trimOf,
    type Photograph,
    type Shot,
    type Trim,
} from './trichrome.ts';

const STAGE = 2560;
const SAMPLE = 320;
const THUMB = 240;

/** every photo that was opened for this one. An ordinary photo has one; a trichrome's colours come from any of them */
export interface Pool {
    files: Photograph[];
    /** the same ones, once they're ready to merge */
    shots: Shot[];
}

export interface Photo {
    name: string;
    pool: Pool;
    /** the shots it was merged from; null for an ordinary photo */
    mix: Mix | null;
    trim: Trim;
    /** what to draw in its place while a shot is being moved */
    live: HTMLCanvasElement | null;
    /** the original's size in pixels */
    width: number;
    height: number;
    full: ImageBitmap | HTMLCanvasElement;
    /** a RAW's full range. The smaller copies hold all of it too, dimmed to fit */
    deep: Deep | null;
    /** for when the whole photo is on show */
    stage: HTMLCanvasElement;
    /** for measuring tones */
    sample: ImageData;
    thumb: ImageData;
    levels: Levels;
}

export function shrink(
    from: ImageBitmap | HTMLCanvasElement,
    longest: number,
): HTMLCanvasElement {
    const scale = Math.min(1, longest / Math.max(from.width, from.height));
    const canvas = el('canvas');
    canvas.width = Math.max(1, Math.round(from.width * scale));
    canvas.height = Math.max(1, Math.round(from.height * scale));
    const ctx = pen(canvas);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, canvas.width, canvas.height);
    return canvas;
}

export const pixelsOf = (canvas: HTMLCanvasElement): ImageData =>
    pen(canvas).getImageData(0, 0, canvas.width, canvas.height);

/** the pool's photo as a mix has it */
export function photoOf(pool: Pool, mix: Mix | null): Photo {
    const first = pool.files[0]!;
    let name = first.file?.name ?? 'Test card';
    let from = first.image;
    let trim: Trim = {
        left: 0,
        top: 0,
        width: from.width,
        height: from.height,
    };
    if (mix) {
        trim = trimOf(pool.shots, mix);
        from = el('canvas');
        from.width = trim.width;
        from.height = trim.height;
        mixOnto(from, pool.shots, mix, trim, false);
        name = `${name.replace(/\.[^.]*$/, '')} trichrome.jpg`;
    }
    const deep = (!mix && first.deep) || null;
    const range = deep?.range ?? 1;
    const stage = shrink(
        deep ? canvasOf(flattened(deep, (tone) => tone)) : from,
        STAGE,
    );
    const sample = pixelsOf(shrink(stage, SAMPLE));
    return {
        name,
        pool,
        mix,
        trim,
        live: null,
        width: from.width,
        height: from.height,
        full: from,
        deep,
        stage,
        sample,
        thumb: pixelsOf(shrink(stage, THUMB)),
        levels: { ...levelsOf(deep ? shown(sample, range) : sample), range },
    };
}

/** gives a pool's memory back at once */
export function letGo({ files }: Pool): void {
    for (const { image } of files)
        if (image instanceof ImageBitmap) image.close();
}

/** gets every photo in the pool ready to merge */
function ready(pool: Pool): void {
    for (const photograph of pool.files.slice(pool.shots.length))
        pool.shots.push(readied(photograph, pool.files[0]!));
}

/** opens a pool's files, in order; throws when the browser can't read one, or they aren't the same shape */
export async function openPool(files: (File | null)[]): Promise<Pool> {
    const pool: Pool = { files: [], shots: [] };
    try {
        for (const file of files)
            pool.files.push({
                file,
                ...(file ? await openFile(file) : { image: testCard() }),
            });
        if (files.length > 1) ready(pool);
        return pool;
    } catch (error) {
        letGo(pool);
        throw error;
    }
}

/** adds one more to a pool, and says which it is; it throws as openPool() does, leaving the pool as it was */
export async function addTo(pool: Pool, file: File): Promise<number> {
    const { image, deep } = await openFile(file);
    pool.files.push({ file, image, deep });
    try {
        ready(pool);
        return pool.files.length - 1;
    } catch (error) {
        pool.files.pop();
        if (image instanceof ImageBitmap) image.close();
        throw error;
    }
}

const layer = (shot: number): { shot: number; x: number; y: number } => ({
    shot,
    x: 0,
    y: 0,
});

/** one photo, or three shots to merge */
export async function openPhoto(files: File[]): Promise<Photo> {
    if (files.length !== 3) return photoOf(await openPool(files), null);
    // the green one is first, as the others are lined up with it and it's the nearest in time to both
    const [red, green, blue] = inOrder(files);
    const pool = await openPool([green!, red!, blue!]);
    return photoOf(pool, [layer(1), layer(0), layer(2)]);
}

export const testPhoto = (): Photo =>
    photoOf({ files: [{ file: null, image: testCard() }], shots: [] }, null);

/** a made-up evening on the water, so there is something to play with at once */
function testCard(): HTMLCanvasElement {
    const canvas = el('canvas');
    canvas.width = 3000;
    canvas.height = 2000;
    const ctx = pen(canvas);
    ctx.scale(2, 2);
    const fade = (top: number, end: number, ...colours: string[]): void => {
        const wash = ctx.createLinearGradient(0, top, 0, end);
        colours.forEach((c, i) =>
            wash.addColorStop(i / (colours.length - 1), c),
        );
        ctx.fillStyle = wash;
        ctx.fillRect(0, top, 1500, end - top);
    };
    const ridge = (base: number, tall: number, colour: string): void => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(0, 560);
        for (let x = 0; x <= 1500; x += 6) {
            const y =
                Math.sin(x / 210 + tall) * 0.5 +
                Math.sin(x / 83 + tall * 2) * 0.3 +
                Math.sin(x / 19) * 0.06;
            ctx.lineTo(x, base - y * tall);
        }
        ctx.lineTo(1500, 560);
        ctx.fill();
    };

    fade(0, 560, '#33506e', '#8c8ca0', '#f0b47c');
    const glow = ctx.createRadialGradient(1010, 390, 30, 1010, 390, 460);
    glow.addColorStop(0, '#fff4d8');
    glow.addColorStop(0.14, '#ffd89ccc');
    glow.addColorStop(1, '#ffb06000');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1500, 560);
    ridge(450, 90, '#6c6c80');
    ridge(510, 60, '#3a4456');
    fade(560, 1000, '#c8987c', '#54687c', '#1c2c3c');

    for (let i = 0; i < 2600; i++) {
        const deep = Math.random() ** 1.4;
        const y = 562 + deep * 438;
        const spread = 90 + deep * 520;
        const x = 1010 + (Math.random() + Math.random() - 1) * spread * 1.6;
        const long = 6 + deep * 60 * Math.random();
        ctx.fillStyle =
            Math.random() < 0.62
                ? `rgb(255 ${200 + Math.random() * 50} 150 / 0.75)`
                : 'rgb(20 34 50 / 0.5)';
        ctx.beginPath();
        ctx.ellipse(x, y, long, 1 + deep * 4, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // a little red boat and its rower
    ctx.fillStyle = '#0a0c10';
    ctx.beginPath();
    ctx.ellipse(500, 784, 190, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b8201c';
    ctx.beginPath();
    ctx.moveTo(300, 712);
    ctx.quadraticCurveTo(500, 750, 710, 706);
    ctx.quadraticCurveTo(660, 786, 590, 786);
    ctx.lineTo(400, 786);
    ctx.quadraticCurveTo(330, 780, 300, 712);
    ctx.fill();
    ctx.fillStyle = '#0a0c10';
    ctx.beginPath();
    ctx.arc(498, 572, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(446, 732);
    ctx.quadraticCurveTo(450, 604, 498, 602);
    ctx.quadraticCurveTo(552, 606, 556, 732);
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(500, 660);
    ctx.lineTo(790, 800);
    ctx.stroke();

    return canvas;
}
