// Opens an iPhone's HEIC away from the page, for browsers that can't do it themselves

import libheif from 'libheif-js/libheif-wasm/libheif-bundle.mjs';

self.addEventListener('message', (e: MessageEvent<ArrayBuffer>) => {
    const answer = (pixels: Uint8ClampedArray<ArrayBuffer> | null) =>
        self.postMessage(
            pixels && { width, height, pixels },
            pixels ? { transfer: [pixels.buffer] } : undefined,
        );
    let [width, height] = [0, 0];
    try {
        // the first is the photo itself; a Live Photo or a burst may have more
        const image = new (libheif().HeifDecoder)().decode(e.data)[0];
        if (!image) return answer(null);
        [width, height] = [image.get_width(), image.get_height()];
        const pixels = new Uint8ClampedArray(width * height * 4);
        image.display({ data: pixels, width, height }, (done) =>
            answer(done && pixels),
        );
    } catch {
        answer(null);
    }
});
