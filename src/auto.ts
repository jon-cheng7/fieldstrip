// What Auto does: finds where the sliders must sit for a photo's faces to be well lit, or for it to have the balance of its style's reference picture

import { framed, type Frame } from './frame.ts';
import { clearing } from './haze.ts';
import { castOf, type Sight } from './cast.ts';
import { bowed, eased, lighting } from './light.ts';
import { type Dial, type Look, balanceOf, START } from './look.ts';
import type { Photo } from './photo.ts';
import { ownLight, styleOf } from './styles.ts';

/** the sliders it moves */
export const AUTO = [
    'exposure',
    'midtones',
    'highlights',
    'shadows',
    'contrast',
    'saturation',
    'shift',
    'warmth',
    'tint',
] as const satisfies readonly Dial[];
type Dials = Record<(typeof AUTO)[number], number>;

const STILL: Dials = {
    exposure: 0,
    midtones: 0,
    highlights: 0,
    shadows: 0,
    contrast: 0,
    saturation: 0,
    shift: 0,
    warmth: 0,
    tint: 0,
};

/** finished photos have their highlights brought down and their shadows up, never the other way, unless they're flat */
const LIMITS: Partial<Record<Dial, [number, number]>> = {
    highlights: [-100, 0],
    shadows: [0, 100],
};

/** how much of the picture is darker than each tone we compare; the lightest specks matter most */
const SHARES = [
    ...Array.from({ length: 39 }, (_, i) => (i + 1) / 40),
    0.985,
    0.99,
    0.995,
    0.998,
];

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** the nearest place there is */
const within = (v: number, count: number): number =>
    Math.min(count - 1, Math.max(0, Math.floor(v)));

/** a round patch of the photo, in its own pixels */
export interface Spot {
    x: number;
    y: number;
    reach: number;
}

/** how bright a point of the photo is, once dehazed and warmed but not otherwise changed */
function toneAt({ sample, stage, width, height }: Photo, look: Look) {
    const clear = look.dehaze ? clearing(stage, look.dehaze, sample) : null;
    const white = balanceOf(look);
    const px = sample.data;
    const place = (v: number, of: number, count: number): number =>
        within((v / of) * count, count);
    return (x: number, y: number): number => {
        const [a, b] = [
            place(x, width, sample.width),
            place(y, height, sample.height),
        ];
        const i = (b * sample.width + a) * 4;
        const rgb = [px[i]! / 255, px[i + 1]! / 255, px[i + 2]! / 255];
        clear?.(rgb, a, b);
        return (
            rgb[0]! * 0.299 * white[0] +
            rgb[1]! * 0.587 * white[1] +
            rgb[2]! * 0.114 * white[2]
        );
    };
}

/** the picture's tones at each share, leaving out whatever is cropped away */
function tonesOf(photo: Photo, frame: Frame, look: Look): number[] {
    const tone = toneAt(photo, look);
    const { width, height, from, turn } = framed(photo, frame);
    const [a, b, c, d] = turn;
    const step = photo.width / photo.sample.width;
    const across = Math.max(1, Math.round(width / step));
    const down = Math.max(1, Math.round(height / step));
    const tones = new Float32Array(across * down);
    for (let j = 0; j < down; j++)
        for (let i = 0; i < across; i++) {
            const x = ((i + 0.5) / across) * width;
            const y = ((j + 0.5) / down) * height;
            tones[j * across + i] = tone(
                from[0] + a * x + c * y,
                from[1] + b * x + d * y,
            );
        }
    tones.sort();
    return SHARES.map((share) => tones[Math.floor(share * tones.length)]!);
}

/** the average tone in a spot */
function toneIn(photo: Photo, look: Look, { x, y, reach }: Spot): number {
    const tone = toneAt(photo, look);
    let sum = 0;
    let count = 0;
    const steps = 8;
    for (let j = -steps; j <= steps; j++)
        for (let i = -steps; i <= steps; i++) {
            if (i * i + j * j > steps * steps) continue;
            sum += tone(x + (i / steps) * reach, y + (j / steps) * reach);
            count++;
        }
    return sum / count;
}

/** where the lit skin of a face is, leaving out its hair, eyes and shadows */
function skinOf(photo: Photo, look: Look, { x, y, reach }: Spot): Skin {
    const tone = toneAt(photo, look);
    const spots: { x: number; y: number; tone: number }[] = [];
    const steps = 8;
    for (let j = -steps; j <= steps; j++)
        for (let i = -steps; i <= steps; i++) {
            if (i * i + j * j > steps * steps) continue;
            // the edges are hair and whatever is behind
            const px = x + (i / steps) * reach * 0.65;
            const py = y + (j / steps) * reach * 0.65;
            spots.push({ x: px, y: py, tone: tone(px, py) });
        }
    spots.sort((a, b) => a.tone - b.tone);
    const lit = spots.slice(
        Math.floor(spots.length * 0.45),
        Math.floor(spots.length * 0.85),
    );
    const sum = lit.reduce((all, spot) => all + spot.tone, 0);
    return { spots: lit, tone: sum / lit.length, size: reach };
}

interface Skin {
    spots: { x: number; y: number }[];
    tone: number;
    size: number;
}

/** what a face's tone should become. Good light shows deep skin and pale skin at different tones,
 *  so only what's too dark or bright for anyone moves far, and the order never changes */
const LIGHT = [
    [0, 0.08],
    [0.1, 0.21],
    [0.2, 0.31],
    [0.3, 0.36],
    [0.4, 0.43],
    [0.5, 0.51],
    [0.7, 0.7],
    [0.8, 0.77],
    [1, 0.86],
] as const;
function wellLit(tone: number): number {
    const i = Math.max(
        1,
        LIGHT.findIndex(([from]) => from >= tone),
    );
    const [[a, low], [b, high]] = [LIGHT[i - 1]!, LIGHT[i]!];
    return low + ((high - low) * (clamp(tone) - a)) / (b - a);
}

/** blacks paler than this make a photo flat, as haze and stray light do */
const PALE = 0.1;

/** with no reference to go by: near black to near white, and the middle neither dark nor pale.
 *  `finished` is for a photo that may be faded on purpose, unlike a RAW */
function exposed(tones: number[], finished: boolean): number[] {
    const low = tones[0]!;
    const high = tones.at(-1)!;
    const span = Math.max(0.01, high - low);
    const at = (tone: number): number => clamp((tone - low) / span);
    const dark = Math.min(low, 0.05);
    const light = Math.min(Math.max(high, 0.94), high + 0.4);
    // most photos are fine already; the rest go halfway, so night still looks like night
    const now = tones[19]!;
    const middle = Math.min(0.9, Math.max(0.1, at(now)));
    const fine =
        now > 0.35 && now < 0.72
            ? middle
            : Math.min(0.72, Math.max(0.35, middle));
    const bend = Math.log((middle + fine) / 2) / Math.log(middle);
    const deeper = finished ? 0.4 : 1;
    return tones.map((tone) => {
        const along = at(tone);
        const by =
            (dark - low) * (1 - along) ** 2 * deeper +
            (light - high) * along * 0.6 +
            (light - dark) * (along ** bend - along) * 0.6;
        // a small step may be meant
        return tone + Math.sign(by) * Math.max(0, Math.abs(by) - 0.015);
    });
}

/** where the light settings move a tone; the steps match lighting() in light.ts */
function lit(from: number, dials: Dials, range = 1): number {
    const gain = range * 2 ** (dials.exposure / 50 / 2.2);
    const tone = eased(from * gain, gain);
    const was = clamp(tone);
    const nudge =
        (dials.shadows / 200) * (1 - was) * (1 - was) * was * 4 +
        (dials.highlights / 200) * was * was;
    const contrast = 1 + dials.contrast / 100;
    return (
        clamp(bowed(tone + nudge, contrast)) ** (2 ** (-dials.midtones / 50))
    );
}

/** the tone of a spot as the light sliders find it: after exposure, before they move it */
export const struck = (photo: Photo, look: Look, spot: Spot): number =>
    lit(
        toneIn(photo, look, spot),
        { ...STILL, exposure: look.exposure },
        photo.levels.range,
    );

/** how much a subject counts, against all the rest of the picture */
const WEIGHT = 1;
/** faces count for more, and share it */
const FACES = 2.5;
/** the furthest a subject's tone is taken */
const FURTHEST = 0.2;

/** a tone that counts for more than the rest, and where it should end up */
interface Aim {
    from: number;
    to: number;
    weight: number;
}

/** the colours of the photo as it was shot, for judging its light */
function sightOf(photo: Photo, frame: Frame, look: Look, skins: Skin[]): Sight {
    const { sample, stage, levels, width, height } = photo;
    const clear = look.dehaze ? clearing(stage, look.dehaze, sample) : null;
    const light = levels.range > 1 ? lighting(START, levels.range) : null;
    const at = (x: number, y: number): [number, number, number] => {
        const a = Math.floor((x / width) * sample.width);
        const b = Math.floor((y / height) * sample.height);
        const i =
            (within(b, sample.height) * sample.width +
                within(a, sample.width)) *
            4;
        const rgb: [number, number, number] = [
            sample.data[i]! / 255,
            sample.data[i + 1]! / 255,
            sample.data[i + 2]! / 255,
        ];
        clear?.(rgb, within(a, sample.width), within(b, sample.height));
        light?.(rgb, 0);
        return rgb;
    };
    const { from, turn, ...picture } = framed(photo, frame);
    const across = 60;
    const down = Math.max(
        1,
        Math.round((across * picture.height) / picture.width),
    );
    const all = Array.from({ length: across * down }, (_, n) => {
        const x = (((n % across) + 0.5) / across) * picture.width;
        const y = ((Math.floor(n / across) + 0.5) / down) * picture.height;
        return at(
            from[0] + turn[0] * x + turn[2] * y,
            from[1] + turn[1] * x + turn[3] * y,
        );
    });
    const faces = skins.map(({ spots, size }) => {
        const sum: [number, number, number] = [0, 0, 0];
        for (const { x, y } of spots)
            at(x, y).forEach(
                (v, c) => (sum[c as 0 | 1 | 2] += v / spots.length),
            );
        return { colour: sum, size };
    });
    return { all, faces };
}

/** measures the picture once, then says where the sliders go, for its faces, a subject, or neither */
export function meter(
    photo: Photo,
    frame: Frame,
    before: Look,
    found: readonly Spot[] = [],
): (spot?: Spot) => Dials {
    const style = styleOf(before.style);
    const { tones: reference } = style;
    // a style with a reference has colours of its own, and only the light to match
    const cast = reference
        ? { warmth: before.warmth, tint: before.tint }
        : castOf(
              sightOf(
                  photo,
                  frame,
                  before,
                  found.map((face) => skinOf(photo, before, face)),
              ),
          );
    const look = { ...before, ...cast };
    const tones = tonesOf(photo, frame, look);
    const faces = reference
        ? []
        : found.map((face) => skinOf(photo, look, face));
    const { range } = photo.levels;
    /** a tone as it looks before any change */
    const plain = (tone: number): number => eased(tone * range, range);
    const best: Dials = { ...STILL, ...(reference ? {} : style.best), ...cast };
    const { low, high } = ownLight(style) ? { low: 0, high: 1 } : photo.levels;
    const goal = reference
        ? SHARES.map((share) => {
              const at = share * (reference.length - 1);
              const i = Math.floor(at);
              const [a, b] = [reference[i]!, reference[i + 1]!];
              return (a + (b - a) * (at - i)) / 100;
          })
        : exposed(
              tones.map((tone) => clamp((plain(tone) - low) / (high - low))),
              !photo.deep,
          ).map((tone) => lit(tone, best));
    // elsewhere Shift only repeats what Exposure does, and Saturation moves no tones
    const free = AUTO.filter(
        (dial) =>
            dial !== 'saturation' &&
            dial !== 'warmth' &&
            dial !== 'tint' &&
            (reference || dial !== 'shift'),
    );

    const level = (tone: number): number => clamp((tone - low) / (high - low));

    /** the tone a subject should end up */
    const wanted = (subject: number): number => {
        if (!style.subject) {
            const now = level(plain(subject));
            const fine = Math.min(0.62, Math.max(0.42, now));
            return lit(
                Math.min(now + FURTHEST, Math.max(now - FURTHEST, fine)),
                best,
            );
        }
        const rank = tones.findIndex((tone) => tone >= subject);
        const now = goal.at(rank)!;
        const far = (tone: number): number => Math.abs(tone / 100 - now);
        return [...style.subject].sort((a, b) => far(a) - far(b))[0]! / 100;
    };

    // a reference is worth big moves; elsewhere, sliders that only undo each other are not
    const stay = reference ? 0.00005 : 0.0002;
    const undoing = reference ? 0 : 0.001;
    /** how much it minds light areas turning blank, which a reference may want */
    const blank = reference ? 0 : 5;

    const aimFor = (skins: Skin[]): Aim[] => {
        // a bigger face counts for more, but not by its whole area
        const all = skins.reduce((sum, { size }) => sum + size, 0);
        return skins.map(({ tone, size }) => ({
            from: tone,
            to: lit(level(wellLit(plain(tone))), best),
            weight: (FACES * size) / all,
        }));
    };

    /** how far these settings leave the photo from its goal */
    const miss = (dials: Dials, aims: readonly Aim[]): number => {
        const end = (tone: number): number =>
            clamp(level(lit(tone, dials, range)) + dials.shift / 200);
        const off = aims.reduce(
            (all, { from, to, weight }) =>
                all + Math.abs(end(from) - to) * weight,
            0,
        );
        let sum = 0;
        let last = 0;
        tones.forEach((from, i) => {
            const tone = end(from);
            // tones that swap places look like a negative
            sum += Math.abs(tone - goal[i]!) + Math.max(0, last - tone) * 5;
            sum += Math.max(0, tone - Math.max(0.97, goal[i]!)) * blank;
            last = tone;
        });
        // of two that do as well, the one that moves the sliders least
        const moved = free.reduce(
            (all, dial) => all + Math.abs(dials[dial] - best[dial]),
            0,
        );
        const [one, other] = [
            dials.exposure - best.exposure,
            dials.midtones - best.midtones,
        ];
        const undone =
            one * other < 0 ? Math.min(Math.abs(one), Math.abs(other)) : 0;
        return sum / tones.length + off + moved * stay + undone * undoing;
    };

    // lifting a dark face by flattening everything else leaves it grey
    const limits: typeof LIMITS = reference
        ? LIMITS
        : {
              ...LIMITS,
              contrast: [Math.min(0, best.contrast), 100],
              shadows: [level(plain(tones[0]!)) > PALE ? -60 : 0, 100],
          };
    const nudged = (
        dials: Dials,
        dial: Dial & keyof Dials,
        by: number,
    ): Dials => {
        const [least, most] = limits[dial] ?? [-100, 100];
        return {
            ...dials,
            [dial]: Math.max(least, Math.min(most, dials[dial] + by)),
        };
    };
    function fit(aims: readonly Aim[]): Dials {
        let found = best;
        let least = Infinity;
        // it only ever steps downhill, so start from a few places
        for (const by of [0, -50, 50]) {
            let dials = nudged(best, 'exposure', by);
            let far = miss(dials, aims);
            for (const step of [40, 20, 10, 5, 2, 1]) {
                for (let better = true; better;) {
                    better = false;
                    for (const one of free)
                        for (const other of free)
                            for (const [a, b] of [
                                [step, 0],
                                [-step, 0],
                                [step, -step],
                                [step, step],
                                [-step, -step],
                            ] as const) {
                                if ((one === other) !== (b === 0)) continue;
                                const next = nudged(
                                    nudged(dials, one, a),
                                    other,
                                    b,
                                );
                                const now = miss(next, aims);
                                if (now > far - 0.00001) continue;
                                dials = next;
                                far = now;
                                better = true;
                            }
                }
            }
            if (far < least) [found, least] = [dials, far];
        }
        return found;
    }

    /** by the face, or the subject's tone in fiftieths, as a drag asks for the same ones over and over */
    const known = new Map<string, Dials>();
    return (spot) => {
        const face = spot
            ? faces[
                  found.findIndex(
                      ({ x, y, reach }) =>
                          Math.hypot(spot.x - x, spot.y - y) < reach * 1.2,
                  )
              ]
            : undefined;
        const tone =
            spot && !face
                ? Math.round(toneIn(photo, look, spot) * 50) / 50
                : null;
        const key = face ? `face ${faces.indexOf(face)}` : String(tone);
        const aims =
            tone === null
                ? aimFor(face ? [face] : faces)
                : [{ from: tone, to: wanted(tone), weight: WEIGHT }];
        const dials = known.get(key) ?? fit(aims);
        known.set(key, dials);
        return dials;
    };
}
