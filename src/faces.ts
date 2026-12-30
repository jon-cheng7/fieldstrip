// Finds the faces in a photo, as it's cropped and turned, for Auto

import type { Spot } from './auto.ts';
import type { FaceAnswer, FaceAsk } from './face.worker.ts';
import { framed, type Frame } from './frame.ts';
import { shown } from './light.ts';
import { pixelsOf, shrink, type Photo } from './photo.ts';

/** the longest side of the picture it looks at */
const SIZE = 640;
/** strangers at the back don't count beside someone this many times bigger */
const DWARFED = 3;
/** two faces nearer than this, in widths, are the same one */
const SAME = 0.6;
/** it gives up after this long, in ms */
const PATIENCE = 15_000;

let worker: Worker | null = null;
let asked = 0;
/** the last look at each photo, as Auto is often pressed more than once */
const looked = new WeakMap<Photo, { frame: Frame; faces: Promise<Spot[]> }>();

function ask(
    question: Omit<FaceAsk, 'id'>,
): Promise<NonNullable<FaceAnswer['faces']>> {
    worker ??= new Worker(new URL('./face.worker.ts', import.meta.url), {
        type: 'module',
    });
    const from = worker;
    const id = ++asked;
    return new Promise((resolve, reject) => {
        const done = (faces: FaceAnswer['faces']): void => {
            clearTimeout(late);
            from.removeEventListener('message', hear);
            from.removeEventListener('error', fail);
            if (faces) return resolve(faces);
            // a fresh one next time
            from.terminate();
            if (worker === from) worker = null;
            reject(new Error('could not look for faces'));
        };
        const hear = ({ data }: MessageEvent<FaceAnswer>): void => {
            if (data.id === id) done(data.faces);
        };
        const fail = (): void => done(null);
        const late = setTimeout(fail, PATIENCE);
        from.addEventListener('message', hear);
        from.addEventListener('error', fail);
        from.postMessage({ id, ...question } satisfies FaceAsk, [
            question.pixels.buffer,
        ]);
    });
}

async function look(photo: Photo, frame: Frame): Promise<Spot[]> {
    const { from, turn, width, height } = framed(photo, frame);
    /** the photo's pixels in each of the picture's */
    const step = Math.max(width, height) / SIZE;
    const small = pixelsOf(
        shrink(photo.stage, Math.max(photo.width, photo.height) / step),
    );
    const { range } = photo.levels;
    const { data } = range > 1 ? shown(small, range) : small;
    const across = Math.max(1, Math.round(width / step));
    const down = Math.max(1, Math.round(height / step));
    const place = (x: number, y: number): [number, number] => [
        from[0] + (turn[0] * x + turn[2] * y) * step,
        from[1] + (turn[1] * x + turn[3] * y) * step,
    ];
    const pixels = new Uint8Array(across * down * 3);
    for (let y = 0; y < down; y++)
        for (let x = 0; x < across; x++) {
            const [px, py] = place(x + 0.5, y + 0.5);
            const i = Math.floor((px / photo.width) * small.width);
            const j = Math.floor((py / photo.height) * small.height);
            if (i < 0 || j < 0 || i >= small.width || j >= small.height)
                continue;
            const at = (j * small.width + i) * 4;
            pixels.set(data.subarray(at, at + 3), (y * across + x) * 3);
        }
    const found = await ask({ pixels, width: across, height: down });
    const most = Math.max(0, ...found.map((face) => face.width));
    return found
        .filter(
            (face, i) =>
                face.width * DWARFED > most &&
                !found
                    .slice(0, i)
                    .some(
                        ({ x, y, width }) =>
                            Math.hypot(face.x - x, face.y - y) < width * SAME,
                    ),
        )
        .map((face) => {
            const [x, y] = place(face.x, face.y);
            return { x, y, reach: (face.width / 2) * step };
        });
}

/** each face, in the photo's own pixels; none when it can't look */
export function facesIn(photo: Photo, frame: Frame): Promise<Spot[]> {
    const last = looked.get(photo);
    if (last?.frame === frame) return last.faces;
    const faces = look(photo, frame).catch(() => {
        // worth another try
        if (looked.get(photo)?.faces === faces) looked.delete(photo);
        return [];
    });
    looked.set(photo, { frame, faces });
    return faces;
}
