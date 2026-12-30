// Labels a saved file with what its colours mean, as a browser's own files don't say.
// The same numbers look richer as wide colours than as standard ones

export type Gamut = 'standard' | 'wide';

type Three = [number, number, number];

/** each one's red, green and blue, as a colour profile has them: in XYZ, under its own white */
const GAMUTS: Record<Gamut, { name: string; inks: [Three, Three, Three] }> = {
    standard: {
        name: 'sRGB',
        inks: [
            [0.43607, 0.22249, 0.01392],
            [0.38515, 0.71687, 0.09708],
            [0.14307, 0.06061, 0.7141],
        ],
    },
    wide: {
        name: 'Display P3',
        inks: [
            [0.51512, 0.2412, -0.00105],
            [0.29198, 0.69225, 0.04189],
            [0.1571, 0.06657, 0.78407],
        ],
    },
};
/** the white every profile is written under */
const WHITE: Three = [0.9642, 1, 0.8249];
/** from daylight to that white, by row */
const ADAPTED = [
    1.04788, 0.02292, -0.0502, 0.02959, 0.99048, -0.01707, -0.00925, 0.01508,
    0.75168,
];
/** sRGB's curve from numbers to light, which both of them use */
const CURVE = [2.4, 1 / 1.055, 0.055 / 1.055, 1 / 12.92, 0.04045];

type Bytes = Uint8Array<ArrayBuffer>;

const join = (...parts: ArrayLike<number>[]): Bytes => {
    const all = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
    let at = 0;
    for (const part of parts) {
        all.set(part, at);
        at += part.length;
    }
    return all;
};
const letters = (text: string): number[] =>
    [...text].map((letter) => letter.charCodeAt(0));
const four = (v: number): number[] => [
    (v >>> 24) & 255,
    (v >>> 16) & 255,
    (v >>> 8) & 255,
    v & 255,
];
/** numbers with a fraction, as profiles keep them */
const fixed = (values: readonly number[]): number[] =>
    values.flatMap((v) => four(Math.round(v * 65536)));

/** the colour profile itself, as the ICC lays it out */
export function profileOf(gamut: Gamut): Bytes {
    const { name, inks } = GAMUTS[gamut];
    const tag = (kind: string, ...parts: number[][]): Bytes =>
        join(letters(kind), four(0), ...parts);
    const words = (text: string): Bytes =>
        tag(
            'mluc',
            four(1),
            four(12),
            letters('enUS'),
            four(text.length * 2),
            four(28),
            letters(text).flatMap((letter) => [0, letter]),
        );
    const curve = tag('para', [0, 3, 0, 0], fixed(CURVE));
    const tags: [string, Bytes][] = [
        ['desc', words(name)],
        ['cprt', words('No copyright, use freely')],
        ['wtpt', tag('XYZ ', fixed(WHITE))],
        ['rXYZ', tag('XYZ ', fixed(inks[0]))],
        ['gXYZ', tag('XYZ ', fixed(inks[1]))],
        ['bXYZ', tag('XYZ ', fixed(inks[2]))],
        ['rTRC', curve],
        ['gTRC', curve],
        ['bTRC', curve],
        ['chad', tag('sf32', fixed(ADAPTED))],
    ];
    const index: number[] = four(tags.length);
    const data: Bytes[] = [];
    let at = 128 + 4 + tags.length * 12;
    for (const [key, value] of tags) {
        index.push(...letters(key), ...four(at), ...four(value.length));
        // each starts on a multiple of four
        const padded = new Uint8Array(Math.ceil(value.length / 4) * 4);
        padded.set(value);
        data.push(padded);
        at += padded.length;
    }
    const head = new Uint8Array(128);
    head.set(four(at), 0);
    head.set([4], 8);
    head.set(letters('mntrRGB XYZ '), 12);
    // a date is needed, though nothing reads it
    head.set([7, 234, 0, 1, 0, 1], 24);
    head.set(letters('acsp'), 36);
    head.set(fixed(WHITE), 68);
    return join(head, index, ...data);
}

/** a JPEG with the profile put in after its opening */
function intoJpeg(file: Bytes, profile: Bytes): Bytes {
    const said = join(letters('ICC_PROFILE\0'), [1, 1], profile);
    const long = said.length + 2;
    const view = new DataView(file.buffer);
    // past the JFIF header, which has to come first
    const at = view.getUint16(2) === 0xffe0 ? 4 + view.getUint16(4) : 2;
    return join(
        file.subarray(0, at),
        [0xff, 0xe2, long >> 8, long & 255],
        said,
        file.subarray(at),
    );
}

/** the check a PNG makes on each of its parts */
function sumOf(bytes: Bytes): number {
    let sum = 0xffffffff;
    for (const byte of bytes) {
        sum ^= byte;
        for (let bit = 0; bit < 8; bit++)
            sum = (sum >>> 1) ^ (sum & 1 ? 0xedb88320 : 0);
    }
    return ~sum >>> 0;
}

/** whatever a browser may have said about a PNG's colours, which ours replaces */
const SAID = ['sRGB', 'iCCP', 'gAMA', 'cHRM', 'cICP'];

async function intoPng(file: Bytes, profile: Bytes): Promise<Bytes> {
    const packed = new Uint8Array(
        await new Response(
            new Blob([profile])
                .stream()
                .pipeThrough(new CompressionStream('deflate')),
        ).arrayBuffer(),
    );
    const body = join(letters('iCCPprofile\0'), [0], packed);
    const part = join(four(body.length - 4), body, four(sumOf(body)));
    const view = new DataView(file.buffer);
    const parts: Bytes[] = [file.subarray(0, 8)];
    for (let at = 8; at < file.length;) {
        const next = at + 12 + view.getUint32(at);
        const kind = String.fromCharCode(...file.subarray(at + 4, at + 8));
        if (!SAID.includes(kind)) parts.push(file.subarray(at, next));
        // it goes right after the header
        if (kind === 'IHDR') parts.push(part);
        at = next;
    }
    return join(...parts);
}

/** the same picture, saying what its colours mean */
export async function labelled(blob: Blob, gamut: Gamut): Promise<Blob> {
    const file = new Uint8Array(await blob.arrayBuffer());
    const profile = profileOf(gamut);
    const said =
        blob.type === 'image/png'
            ? await intoPng(file, profile)
            : intoJpeg(file, profile);
    return new Blob([said], { type: blob.type });
}
