// Asks for the subject under a point in a photo, as a mask

import { smaller } from './clarity.ts';
import type { FindAnswer, FindAsk } from './finder.worker.ts';
import type { Place } from './layers.ts';
import { shown } from './light.ts';
import { LONG, type Grey } from './masks.ts';
import type { Photo } from './photo.ts';

/** it gives up after hearing nothing for this long, in ms */
const PATIENCE = 90_000;
/** it takes a lot of memory, so it's let go once it's been idle this long */
const IDLE = 20_000;

let worker: Worker | null = null;
let asked = 0;
let resting = 0;

function stop(): void {
    worker?.terminate();
    worker = null;
}

/** null when there's nothing there; `got` hears how much of the finder has been fetched, 0-1 */
export function subjectAt(
    { stage, levels }: Photo,
    { x, y }: Place,
    got: (share: number) => void,
): Promise<Grey | null> {
    clearTimeout(resting);
    const small = smaller(stage, LONG);
    const { data, width, height } =
        levels.range > 1 ? shown(small, levels.range) : small;
    worker ??= new Worker(new URL('./finder.worker.ts', import.meta.url), {
        type: 'module',
    });
    const from = worker;
    const id = ++asked;
    return new Promise((resolve, reject) => {
        let late = 0;
        const done = (mask: Uint8Array | null): void => {
            clearTimeout(late);
            from.removeEventListener('message', hear);
            from.removeEventListener('error', fail);
            if (!mask) {
                stop();
                reject(new Error('could not look for a subject'));
                return;
            }
            resting = window.setTimeout(stop, IDLE);
            const found = mask.some((v) => v > 127);
            resolve(found ? { width, height, data: mask.slice() } : null);
        };
        const fail = (): void => done(null);
        const wait = (): void => {
            clearTimeout(late);
            late = window.setTimeout(fail, PATIENCE);
        };
        const hear = ({ data: said }: MessageEvent<FindAnswer>): void => {
            if (said.id !== id) return;
            if ('mask' in said) return done(said.mask);
            got(said.got);
            wait();
        };
        from.addEventListener('message', hear);
        from.addEventListener('error', fail);
        wait();
        const pixels = new Uint8ClampedArray(data);
        from.postMessage(
            { id, pixels, width, height, x, y } satisfies FindAsk,
            [pixels.buffer],
        );
    });
}
