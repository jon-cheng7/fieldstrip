// The photo being edited: the original, and smaller copies for whatever doesn't need all of it

import { el, pen } from './dom.ts';
import { canvasOf, openFile } from './files.ts';
import type { Mix } from './frame.ts';
import { shown } from './light.ts';
import { levelsOf, type Levels } from './preview.ts';
import { flattened, type Deep } from './raw.ts';
import { takenOn, type Day } from './taken.ts';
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
    /** when it was taken; null when its file doesn't say */
    day: Day | null;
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
    let name = first.file?.name ?? '';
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
        day: first.day,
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
export async function openPool(files: File[]): Promise<Pool> {
    const pool: Pool = { files: [], shots: [] };
    try {
        for (const file of files)
            pool.files.push({
                file,
                day: await takenOn(file),
                ...(await openFile(file)),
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
    pool.files.push({ file, day: await takenOn(file), image, deep });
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

/** what there is before any photo is opened; it's never on show */
export function noPhoto(): Photo {
    const image = el('canvas');
    image.width = 3;
    image.height = 2;
    return photoOf(
        { files: [{ file: null, day: null, image }], shots: [] },
        null,
    );
}
