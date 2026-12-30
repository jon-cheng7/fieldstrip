// Looks for faces away from the page, as the first look takes a while

import * as faceapi from '@vladmandic/face-api/dist/face-api.esm.js';
import manifest from '@vladmandic/face-api/model/tiny_face_detector_model-weights_manifest.json';
import weightsUrl from '@vladmandic/face-api/model/tiny_face_detector_model.bin?url';

/** the longest side it looks at; smaller misses people at the back, larger is slow */
const LOOKS = 640;
/** how sure it has to be */
const SURE = 0.5;

const { env, nets, tf } = faceapi;
const net = nets.tinyFaceDetector;

const ready = (async () => {
    // it expects a page to draw on, but only ever gets plain numbers from us
    const None = class {};
    env.setEnv({
        Canvas: None,
        CanvasRenderingContext2D: None,
        Image: None,
        ImageData: None,
        Video: None,
        createCanvasElement: () => new None(),
        createImageElement: () => new None(),
        createVideoElement: () => new None(),
        fetch,
        readFile: () => Promise.reject(new Error('no files here')),
    });
    if (!(await tf.setBackend('webgl').catch(() => false)))
        await tf.setBackend('cpu');
    await tf.ready();
    const answer = await fetch(weightsUrl);
    if (!answer.ok) throw new Error('no face model');
    const weights = await answer.arrayBuffer();
    net.loadFromWeightMap(
        tf.io.decodeWeights(
            weights,
            manifest.flatMap((group) => group.weights),
        ),
    );
})();

export interface FaceAsk {
    id: number;
    /** red, green and blue in turn */
    pixels: Uint8Array;
    width: number;
    height: number;
}

/** the middle and width of each face, surest first; null when it can't look */
export interface FaceAnswer {
    id: number;
    faces: { x: number; y: number; width: number }[] | null;
}

self.addEventListener('message', async (e: MessageEvent<FaceAsk>) => {
    const { id, pixels, width, height } = e.data;
    const answer = (faces: FaceAnswer['faces']): void =>
        self.postMessage({ id, faces } satisfies FaceAnswer);
    try {
        await ready;
        const picture = tf.tensor3d(
            Int32Array.from(pixels),
            [height, width, 3],
            'int32',
        );
        const found = await net.locateFaces(picture, {
            inputSize: LOOKS,
            scoreThreshold: SURE,
        });
        picture.dispose();
        answer(
            found
                .sort((a, b) => b.score - a.score)
                .map(({ box }) => ({
                    x: box.x + box.width / 2,
                    y: box.y + box.height / 2,
                    width: box.width,
                })),
        );
    } catch {
        answer(null);
    }
});
