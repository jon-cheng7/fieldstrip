// Finds what's under a point in a photo, away from the page, as it takes a few seconds

import { InteractiveSegmenter } from '@mediapipe/tasks-vision';
import loaderUrl from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import wasmUrl from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';
import modelUrl from './models/subject.task?url';
import { trimmed } from './trim.ts';

/** where the model is kept between visits */
const SHELF = 'subject-finder';

export interface FindAsk {
    id: number;
    pixels: Uint8ClampedArray<ArrayBuffer>;
    width: number;
    height: number;
    /** shares of the width and height */
    x: number;
    y: number;
}

/** how much of the model has come, 0-1; then the mask, or null when it can't look */
export type FindAnswer =
    { id: number; got: number } | { id: number; mask: Uint8Array | null };

// the package reports how it's used to its makers, so nothing in here may call anywhere but home
const call = self.fetch.bind(self);
self.fetch = (what, how) => {
    const url = what instanceof Request ? what.url : String(what);
    return new URL(url, self.location.href).origin === self.location.origin
        ? call(what, how)
        : Promise.reject(new TypeError('not from here'));
};

async function fetchModel(got: (share: number) => void): Promise<Uint8Array> {
    // there's no shelf on a page that isn't secure
    const shelf = await self.caches?.open(SHELF).catch(() => null);
    const had = await shelf?.match(modelUrl);
    if (had) return new Uint8Array(await had.arrayBuffer());
    const answer = await call(modelUrl);
    if (!answer.ok || !answer.body) throw new Error('no model');
    const long = Number(answer.headers.get('content-length'));
    const parts: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    const reader = answer.body.getReader();
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        size += value.length;
        got(long ? Math.min(1, size / long) : 0);
    }
    const whole = new Blob(parts);
    // no room for it only means fetching it again
    await shelf?.put(modelUrl, new Response(whole)).catch(() => {});
    return new Uint8Array(await whole.arrayBuffer());
}

let finder: Promise<InteractiveSegmenter> | null = null;

const start = async (
    got: (share: number) => void,
): Promise<InteractiveSegmenter> =>
    InteractiveSegmenter.createFromOptions(
        { wasmLoaderPath: loaderUrl, wasmBinaryPath: wasmUrl },
        {
            baseOptions: {
                modelAssetBuffer: await fetchModel(got),
                delegate: 'CPU',
            },
        },
    );

self.addEventListener('message', async (e: MessageEvent<FindAsk>) => {
    const { id, pixels, width, height, x, y } = e.data;
    const answer = (what: FindAnswer): void => self.postMessage(what);
    try {
        finder ??= start((got) => answer({ id, got }));
        const ready = await finder;
        answer({ id, got: 1 });
        ready.setImage(new ImageData(pixels, width, height));
        const found = ready.segment([
            { brushMode: 1, point: [{ x, y }], isCompleted: true },
        ]);
        const mask = trimmed(found.getAsFloat32Array(), pixels, {
            width,
            height,
        });
        found.close();
        answer({ id, mask });
    } catch {
        finder = null;
        answer({ id, mask: null });
    }
});
