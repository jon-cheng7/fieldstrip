// Opens a photo of any kind: whatever the browser can, then HEIC, TIFF and RAW, whose decoders only load when they're needed

import { el, pen } from './dom.ts';
import { eased } from './light.ts';
import { flattened, halved, openRaw, RAWS, type Deep } from './raw.ts';
import { canHold } from './room.ts';

export interface Opened {
    image: ImageBitmap | HTMLCanvasElement;
    /** a RAW's full range; `image` is only what fits on a screen */
    deep: Deep | null;
}

const HEICS = ['heic', 'heif', 'hif'];
const TIFFS = ['tif', 'tiff'];

/** what the file picker offers, as browsers don't count these as images */
export const KINDS = [
    'image/*',
    ...[...HEICS, ...TIFFS, ...RAWS].map((kind) => `.${kind}`),
].join();

const kindOf = ({ name }: File): string =>
    name.slice(name.lastIndexOf('.') + 1).toLowerCase();

/** takes a few seconds to open */
export const isSlow = (file: File): boolean =>
    [...HEICS, ...RAWS].includes(kindOf(file));

export function canvasOf(image: ImageData): HTMLCanvasElement {
    const canvas = el('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    pen(canvas).putImageData(image, 0, 0);
    return canvas;
}

/** iPhones shoot in Display P3, and the profile's name is in the file as two-byte letters */
export function isWide(file: Uint8Array): boolean {
    const name = [...'Display P3'].flatMap((c) => [0, c.charCodeAt(0)]);
    // it comes before the picture
    const end = Math.min(file.length, 100_000) - name.length;
    for (let i = 0; i < end; i++)
        if (name.every((byte, j) => file[i + j] === byte)) return true;
    return false;
}

function openHeic(file: ArrayBuffer): Promise<ImageBitmap> {
    const worker = new Worker(new URL('./heic.worker.ts', import.meta.url), {
        type: 'module',
    });
    const wide = isWide(new Uint8Array(file));
    return new Promise<ImageBitmap>((resolve, reject) => {
        type Made = {
            width: number;
            height: number;
            pixels: Uint8ClampedArray<ArrayBuffer>;
        };
        worker.addEventListener('message', (e: MessageEvent<Made | null>) => {
            if (!e.data) return reject(new Error('not a HEIC'));
            const { width, height, pixels } = e.data;
            const colorSpace = wide ? 'display-p3' : 'srgb';
            resolve(
                createImageBitmap(
                    new ImageData(pixels, width, height, { colorSpace }),
                ),
            );
        });
        worker.addEventListener('error', reject);
        worker.postMessage(file, [file]);
    }).finally(() => worker.terminate());
}

async function openTiff(file: ArrayBuffer): Promise<Opened['image']> {
    const all = await import('utif2');
    // it's an older kind of package, which may come wrapped
    const { decode, decodeImage, toRGBA8 } =
        'default' in all ? (all.default as typeof all) : all;
    // it can hold small copies too
    const pages = decode(file);
    const areaOf = (page: (typeof pages)[number]): number =>
        Number((page['t256'] as number[] | undefined)?.[0] ?? 0) *
        Number((page['t257'] as number[] | undefined)?.[0] ?? 0);
    const [page] = pages.sort((a, b) => areaOf(b) - areaOf(a));
    if (!page) throw new Error('an empty TIFF');
    decodeImage(file, page);
    const pixels = new Uint8ClampedArray(toRGBA8(page));
    const image = new ImageData(pixels, page.width, page.height);
    return canHold(image) ? canvasOf(image) : createImageBitmap(image);
}

/** throws when it's no kind of photo we know */
export async function openFile(file: File): Promise<Opened> {
    const kind = kindOf(file);
    if (RAWS.includes(kind)) {
        let deep = await openRaw(file);
        while (!canHold(deep)) deep = halved(deep);
        const { range } = deep;
        const shown = flattened(deep, (tone) => eased(tone * range, range));
        return { image: canvasOf(shown), deep };
    }
    try {
        return { image: await createImageBitmap(file), deep: null };
    } catch (error) {
        const open = HEICS.includes(kind)
            ? openHeic
            : TIFFS.includes(kind)
              ? openTiff
              : null;
        if (!open) throw error;
        return { image: await open(await file.arrayBuffer()), deep: null };
    }
}
