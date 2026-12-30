// Develops a RAW file: the light a camera caught, before it made a picture of it.
// It comes out as bright and as colourful as the camera's own small preview, and keeps what's brighter than white for the sliders to bring back

import type { ThumbnailImageData } from 'libraw-wasm';

/** a photo in 10-bit colour, packed for the graphics card */
export interface Deep {
    width: number;
    height: number;
    data: Uint32Array<ArrayBuffer>;
    /** how bright its brightest is, where 1 is white */
    range: number;
}

export const RAWS = [
    '3fr',
    'arw',
    'cr2',
    'cr3',
    'dng',
    'erf',
    'iiq',
    'kdc',
    'mos',
    'mrw',
    'nef',
    'nrw',
    'orf',
    'pef',
    'raf',
    'raw',
    'rw2',
    'rwl',
    'sr2',
    'srf',
    'srw',
    'x3f',
];

/** above this the preview has squeezed its highlights, so it says little about the light */
const TRUSTED = 0.8;
const MOST_RANGE = 3;
/** how many shares of the pixels are compared */
const SHARES = 200;
/** the tones in a curve */
const STEPS = 1024;
/** mixing can take a strong colour past the brightest light */
const ROOM = 1.5;
/** how firmly the mixer stays near doing nothing */
const HOLD = 2;

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** from an amount of light to a tone, as a screen has it */
const encoded = (v: number): number =>
    v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;

const decoded = (v: number): number =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;

/** what each of red, green and blue is made of, by row; each row adds up to 1, so greys stay grey */
type Mixer = [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
];
const PLAIN: Mixer = [1, 0, 0, 0, 1, 0, 0, 0, 1];

const mixed = (
    m: Mixer,
    r: number,
    g: number,
    b: number,
): [number, number, number] => [
    Math.max(0, m[0] * r + m[1] * g + m[2] * b),
    Math.max(0, m[3] * r + m[4] * g + m[5] * b),
    Math.max(0, m[6] * r + m[7] * g + m[8] * b),
];

/** the tone at each share of the pixels, dark to light */
function spread(tones: Float32Array): number[] {
    tones.sort();
    return Array.from(
        { length: SHARES },
        (_, i) => tones[Math.floor(((i + 0.5) / SHARES) * tones.length)]!,
    );
}

/** some of the RAW's tones, and its brightest */
function tonesIn(
    light: Uint16Array,
    mixer: Mixer,
): { tones: Float32Array; top: number } {
    const step = Math.max(1, Math.floor(light.length / 3 / 100_000)) * 3;
    const tones = new Float32Array(Math.floor((light.length - 3) / step) + 1);
    let top = 0;
    for (let i = 0; i < tones.length; i++) {
        const [r, g, b] = mixed(
            mixer,
            light[i * step]! / 65535,
            light[i * step + 1]! / 65535,
            light[i * step + 2]! / 65535,
        ).map(encoded) as [number, number, number];
        tones[i] = r * 0.299 + g * 0.587 + b * 0.114;
        top = Math.max(top, r, g, b);
    }
    return { tones, top };
}

function tonesOf({ data }: ImageData): Float32Array {
    const tones = new Float32Array(data.length / 4);
    for (let i = 0; i < tones.length; i++)
        tones[i] =
            (data[i * 4]! * 0.299 +
                data[i * 4 + 1]! * 0.587 +
                data[i * 4 + 2]! * 0.114) /
            255;
    return tones;
}

/** without a preview: brightened until its middle tone is a good one */
const guessed = (middle: number): ((tone: number) => number) => {
    const times = Math.min(2.5, Math.max(1, 0.42 / Math.max(0.05, middle)));
    return (tone) => tone * times;
};

/** what each of the RAW's tones becomes, from 0 up to `top`, its brightest. It can go past white */
export function curveOf(
    light: Uint16Array,
    preview: ImageData | null,
    mixer: Mixer = PLAIN,
): { curve: Float32Array; top: number } {
    const { tones, top } = tonesIn(light, mixer);
    const from = spread(tones);
    const to = preview && spread(tonesOf(preview));
    const curve = new Float32Array(STEPS);
    const place = (i: number): number => (i / (STEPS - 1)) * top;
    if (!to) {
        const lift = guessed(from[SHARES >> 1]!);
        for (let i = 0; i < STEPS; i++) curve[i] = lift(place(i));
        return { curve, top };
    }
    const knots: [number, number][] = [[0, 0]];
    for (let i = 0; i < SHARES; i++) {
        if (to[i]! > TRUSTED) break;
        // too close together says more about noise than light
        if (from[i]! - knots.at(-1)![0] > 0.01) knots.push([from[i]!, to[i]!]);
    }
    const [endX, endY] = knots.at(-1)!;
    // further up, it carries on as steeply as it was going
    const [backX, backY] = knots.filter(([x]) => x < endX * 0.8).at(-1) ?? [
        0, 0,
    ];
    const steep = Math.min(
        2.5,
        Math.max(0.6, (endY - backY) / Math.max(0.01, endX - backX)),
    );
    let k = 0;
    for (let i = 0; i < STEPS; i++) {
        const x = place(i);
        while (k < knots.length - 2 && knots[k + 1]![0] < x) k++;
        const [a, b] = [knots[k]!, knots[k + 1] ?? knots[k]!];
        curve[i] =
            x >= endX
                ? endY + (x - endX) * steep
                : a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
    }
    return { curve: smoothed(curve), top };
}

/** without corners, which would show as edges in a smooth sky */
function smoothed(curve: Float32Array): Float32Array {
    const reach = STEPS >> 5;
    let now = curve;
    for (let pass = 0; pass < 2; pass++) {
        const was = now;
        now = was.map((_, i) => {
            // both ends stay where they are
            const wide = Math.min(reach, i, STEPS - 1 - i);
            let sum = 0;
            for (let j = i - wide; j <= i + wide; j++) sum += was[j]!;
            return sum / (wide * 2 + 1);
        });
    }
    return now;
}

/** the average light in each square of a grid laid over a picture */
function gridOf(
    width: number,
    height: number,
    [across, down]: readonly [number, number],
    at: (x: number, y: number, c: number) => number,
): Float32Array {
    const grid = new Float32Array(across * down * 3);
    // a few spots in each are plenty
    const spots = 8;
    for (let y = 0; y < down * spots; y++)
        for (let x = 0; x < across * spots; x++) {
            const px = Math.floor(((x + 0.5) / across / spots) * width);
            const py = Math.floor(((y + 0.5) / down / spots) * height);
            const i =
                (Math.floor(y / spots) * across + Math.floor(x / spots)) * 3;
            for (let c = 0; c < 3; c++)
                grid[i + c]! += at(px, py, c) / spots ** 2;
        }
    return grid;
}

/** the mixer that brings the RAW's colours closest to the preview's */
function mixerOf(
    width: number,
    height: number,
    light: Uint16Array,
    preview: ImageData,
): Mixer {
    const shape = width / height;
    const turned = Math.abs(Math.log((preview.width / preview.height) * shape));
    const upright = Math.abs(Math.log(preview.width / preview.height / shape));
    // cropped in the camera, so they don't line up
    if (Math.min(turned, upright) > 0.04) return PLAIN;
    const size: [number, number] = shape > 1 ? [48, 32] : [32, 48];
    const ours = gridOf(
        width,
        height,
        size,
        (x, y, c) => light[(y * width + x) * 3 + c]! / 65535,
    );
    const { curve, top } = curveOf(light, preview);
    /** the light behind each of the preview's 256 levels */
    const behind = Float32Array.from({ length: 256 }, (_, v) => {
        const i = curve.findIndex((tone) => tone >= v / 255);
        return decoded(((i < 0 ? STEPS - 1 : i) / (STEPS - 1)) * top);
    });
    const [w, h] = [preview.width, preview.height];
    const theirsAt = (x: number, y: number, c: number): number =>
        behind[preview.data[(y * w + x) * 4 + c]!]!;
    // some cameras leave the preview lying on its side, or upside down
    const ways: ((x: number, y: number, c: number) => number)[] =
        upright <= turned
            ? [theirsAt, (x, y, c) => theirsAt(w - 1 - x, h - 1 - y, c)]
            : [
                  (x, y, c) => theirsAt(y, h - 1 - x, c),
                  (x, y, c) => theirsAt(w - 1 - y, x, c),
              ];
    const [gw, gh] = upright <= turned ? [w, h] : [h, w];
    const apart = (grid: Float32Array): number =>
        grid.reduce(
            (sum, v, i) => sum + Math.abs(encoded(v) - encoded(ours[i]!)),
            0,
        );
    const theirs = ways
        .map((at) => gridOf(gw, gh, size, at))
        .sort((a, b) => apart(a) - apart(b))[0]!;

    // each row, as how much of red less green and of blue less green to add to green
    const rows = [0, 1, 2].map((c) => {
        const start = [PLAIN[c * 3]!, PLAIN[c * 3 + 2]!] as const;
        // a photo with little colour in it says little, so it stays near the start
        let [aa, ab, bb] = [HOLD, 0, HOLD];
        let [ay, by] = [HOLD * start[0], HOLD * start[1]];
        for (let i = 0; i < ours.length; i += 3) {
            const [r, g, b] = [ours[i]!, ours[i + 1]!, ours[i + 2]!];
            const most = Math.max(theirs[i]!, theirs[i + 1]!, theirs[i + 2]!);
            // blown out in one or the other
            if (Math.max(r, g, b) > 0.9 || most >= behind[245]!) continue;
            const much = 1 / (0.299 * r + 0.587 * g + 0.114 * b + 0.01) ** 2;
            const [red, blue, off] = [r - g, b - g, theirs[i + c]! - g];
            aa += much * red * red;
            ab += much * red * blue;
            bb += much * blue * blue;
            ay += much * red * off;
            by += much * blue * off;
        }
        const whole = aa * bb - ab * ab;
        const near = (v: number, from: number): number =>
            Math.min(from + 0.6, Math.max(from - 0.6, v));
        const red = near((ay * bb - by * ab) / whole, start[0]);
        const blue = near((by * aa - ay * ab) / whole, start[1]);
        return [red, 1 - red - blue, blue];
    });
    const strong = (grid: Float32Array): number => {
        let sum = 0;
        for (let i = 0; i < grid.length; i += 3)
            sum +=
                Math.abs(grid[i]! - grid[i + 1]!) +
                Math.abs(grid[i + 2]! - grid[i + 1]!);
        return sum;
    };
    // it was set to shoot in black and white, but the RAW still has its colours
    if (strong(theirs) < strong(ours) * 0.15) return PLAIN;
    return rows.flat() as Mixer;
}

/** `light` is red, green and blue in turn, 16 bits each */
export function developed(
    width: number,
    height: number,
    light: Uint16Array,
    preview: ImageData | null,
): Deep {
    const mixer = preview ? mixerOf(width, height, light, preview) : PLAIN;
    const { curve, top } = curveOf(light, preview, mixer);
    // a dull day still has its white where white is
    const range = Math.min(MOST_RANGE, Math.max(1, curve.at(-1)!));
    const table = new Uint16Array(65536);
    for (let v = 0; v < table.length; v++) {
        const at = clamp(encoded((v / 65535) * ROOM) / top) * (STEPS - 1);
        const i = Math.min(STEPS - 2, Math.floor(at));
        const tone = curve[i]! + (curve[i + 1]! - curve[i]!) * (at - i);
        table[v] = Math.round(clamp(tone / range) * 1023);
    }
    const data = new Uint32Array(width * height);
    const m = mixer.map((v) => v / ROOM) as Mixer;
    /** a colour's place in the table */
    const spot = (v: number): number => (v < 0 ? 0 : v > 65535 ? 65535 : v | 0);
    for (let p = 0, i = 0; p < data.length; p++, i += 3) {
        const [r, g, b] = [light[i]!, light[i + 1]!, light[i + 2]!];
        data[p] =
            table[spot(m[0] * r + m[1] * g + m[2] * b)]! |
            (table[spot(m[3] * r + m[4] * g + m[5] * b)]! << 10) |
            (table[spot(m[6] * r + m[7] * g + m[8] * b)]! << 20) |
            (3 << 30);
    }
    return { width, height, data, range };
}

/** in 8 bits, each tone passed through `turn` */
export function flattened(
    { width, height, data }: Deep,
    turn: (tone: number) => number,
): ImageData {
    const table = Uint8Array.from({ length: 1024 }, (_, v) =>
        Math.round(clamp(turn(v / 1023)) * 255),
    );
    const image = new ImageData(width, height);
    const to = new Uint32Array(image.data.buffer);
    for (let p = 0; p < data.length; p++) {
        const v = data[p]!;
        to[p] =
            table[v & 1023]! |
            (table[(v >>> 10) & 1023]! << 8) |
            (table[(v >>> 20) & 1023]! << 16) |
            (255 << 24);
    }
    return image;
}

/** half the size, for a graphics card that can't hold all of it */
export function halved(deep: Deep): Deep {
    const width = deep.width >> 1;
    const height = deep.height >> 1;
    const data = new Uint32Array(width * height);
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const at = y * 2 * deep.width + x * 2;
            const four = [at, at + 1, at + deep.width, at + deep.width + 1];
            let packed = 3 << 30;
            for (const shift of [0, 10, 20]) {
                let sum = 2;
                for (const i of four) sum += (deep.data[i]! >>> shift) & 1023;
                packed |= (sum >> 2) << shift;
            }
            data[y * width + x] = packed;
        }
    return { ...deep, width, height, data };
}

/** the camera's own small picture, which most RAW files carry */
async function previewIn({
    data,
    width,
    height,
    format,
}: ThumbnailImageData): Promise<ImageData | null> {
    try {
        if (format === 'bitmap') {
            if (data.length !== width * height * 3) return null;
            const image = new ImageData(width, height);
            for (let p = 0; p < width * height; p++) {
                image.data.set(data.subarray(p * 3, p * 3 + 3), p * 4);
                image.data[p * 4 + 3] = 255;
            }
            return image;
        }
        const image = await createImageBitmap(new Blob([data.slice()]));
        const scale = Math.min(1, 480 / Math.max(image.width, image.height));
        const canvas = new OffscreenCanvas(
            Math.max(1, Math.round(image.width * scale)),
            Math.max(1, Math.round(image.height * scale)),
        );
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        image.close();
        return ctx.getImageData(0, 0, canvas.width, canvas.height);
    } catch {
        return null;
    }
}

export const SETTINGS = {
    useCameraWb: true,
    noAutoBright: true,
    outputBps: 16,
    // as much light as it was, not yet as a screen has it
    gamm: [1, 1],
    // rebuilds a highlight that only some of the colours blew out in
    highlight: 2,
} as const;

/** throws when it isn't a RAW file, or is one that can't be read */
export async function openRaw(file: File): Promise<Deep> {
    const { default: LibRaw } = await import('libraw-wasm');
    const raw = new LibRaw();
    try {
        await raw.open(new Uint8Array(await file.arrayBuffer()), {
            ...SETTINGS,
            gamm: [...SETTINGS.gamm],
        });
        const small = await raw.thumbnailData().catch(() => undefined);
        const made = await raw.imageData();
        if (!made || made.colors !== 3 || !(made.data instanceof Uint16Array))
            throw new Error('not in colour');
        const preview = small ? await previewIn(small) : null;
        return developed(made.width, made.height, made.data, preview);
    } finally {
        raw.dispose();
    }
}
