// What Auto does: finds where the sliders must sit for a photo to have the balance of its style's reference picture

import { framed, type Frame } from './frame.ts';
import { clearing } from './haze.ts';
import { bowed, eased } from './light.ts';
import { type Dial, type Look, balanceOf } from './look.ts';
import type { Photo } from './photo.ts';
import { ORIGINAL, styleOf } from './styles.ts';

/** the sliders it moves */
export const AUTO = [
    'exposure',
    'midtones',
    'highlights',
    'shadows',
    'contrast',
    'saturation',
    'shift',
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
};

/** how a well-exposed photo is finished, unless its style says otherwise */
const FINISH: Dials = {
    ...STILL,
    exposure: 8,
    midtones: -5,
    highlights: -15,
    shadows: 15,
};

/** finished photos have their highlights brought down and their shadows up, never the other way */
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
        Math.min(count - 1, Math.max(0, Math.floor((v / of) * count)));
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

/** with no reference to go by: near black to near white, and the middle neither dark nor pale */
function exposed(tones: number[]): number[] {
    const low = tones[0]!;
    const high = tones.at(-1)!;
    // a foggy photo stays a little foggy
    const dark = Math.max(Math.min(low, 0.03), low - 0.15);
    const light = Math.min(Math.max(high, 0.96), high + 0.4);
    const at = (tone: number): number =>
        clamp((tone - low) / Math.max(0.01, high - low));
    const middle = Math.min(0.9, Math.max(0.1, at(tones[19]!)));
    // most photos are fine already; the rest go halfway, so night still looks like night
    const fine = Math.min(0.65, Math.max(0.35, middle));
    const bend = Math.log((middle + fine) / 2) / Math.log(middle);
    return tones.map((tone) => dark + (light - dark) * at(tone) ** bend);
}

/** where the light settings move a tone; the steps match lighting() in light.ts */
function lit(from: number, dials: Dials): number {
    const gain = 2 ** (dials.exposure / 50 / 2.2);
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

/** how much a subject counts, against all the rest of the picture */
const WEIGHT = 1;

/** measures the picture once, then says where the sliders go, for a subject or without one */
export function meter(
    photo: Photo,
    frame: Frame,
    look: Look,
): (spot?: Spot) => Dials {
    const style = styleOf(look.style);
    const tones = tonesOf(photo, frame, look);
    const { tones: reference } = style;
    const best: Dials = reference ? STILL : { ...FINISH, ...style.best };
    // films and the original take the photo's light as it is
    const { low, high } =
        style.film || style === ORIGINAL ? { low: 0, high: 1 } : photo.levels;
    const goal = reference
        ? SHARES.map((share) => {
              const at = share * (reference.length - 1);
              const i = Math.floor(at);
              const [a, b] = [reference[i]!, reference[i + 1]!];
              return (a + (b - a) * (at - i)) / 100;
          })
        : exposed(tones.map((tone) => clamp((tone - low) / (high - low)))).map(
              (tone) => lit(tone, best),
          );
    // elsewhere Shift only repeats what Exposure does, and Saturation moves no tones
    const free = AUTO.filter(
        (dial) => dial !== 'saturation' && (reference || dial !== 'shift'),
    );

    const level = (tone: number): number => clamp((tone - low) / (high - low));

    /** the tone a subject should end up */
    const wanted = (subject: number): number => {
        if (!style.subject)
            return lit(Math.min(0.62, Math.max(0.42, level(subject))), best);
        const rank = tones.findIndex((tone) => tone >= subject);
        const now = goal.at(rank)!;
        const far = (tone: number): number => Math.abs(tone / 100 - now);
        return [...style.subject].sort((a, b) => far(a) - far(b))[0]! / 100;
    };

    // a reference is worth big moves; elsewhere, sliders that only undo each other are not
    const stay = reference ? 0.00005 : 0.0002;

    /** how far these settings leave the photo from its goal */
    const miss = (
        dials: Dials,
        subject: number | null,
        aim: number,
    ): number => {
        const end = (tone: number): number =>
            clamp(level(lit(tone, dials)) + dials.shift / 200);
        const off =
            subject === null ? 0 : Math.abs(end(subject) - aim) * WEIGHT;
        let sum = 0;
        let last = 0;
        tones.forEach((from, i) => {
            const tone = end(from);
            // tones that swap places look like a negative
            sum += Math.abs(tone - goal[i]!) + Math.max(0, last - tone) * 5;
            last = tone;
        });
        // of two that do as well, the one that moves the sliders least
        const moved = free.reduce(
            (all, dial) => all + Math.abs(dials[dial] - best[dial]),
            0,
        );
        return sum / tones.length + off + moved * stay;
    };

    const nudged = (
        dials: Dials,
        dial: Dial & keyof Dials,
        by: number,
    ): Dials => {
        const [least, most] = LIMITS[dial] ?? [-100, 100];
        return {
            ...dials,
            [dial]: Math.max(least, Math.min(most, dials[dial] + by)),
        };
    };
    function fit(subject: number | null): Dials {
        const aim = subject === null ? 0 : wanted(subject);
        let found = best;
        let least = Infinity;
        // it only ever steps downhill, so start from a few places
        for (const by of [0, -50, 50]) {
            let dials = nudged(best, 'exposure', by);
            let far = miss(dials, subject, aim);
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
                                const now = miss(next, subject, aim);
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

    /** by the subject's tone, in fiftieths, as a drag asks for the same ones over and over */
    const known = new Map<number | null, Dials>();
    return (spot) => {
        const key = spot ? Math.round(toneIn(photo, look, spot) * 50) : null;
        const dials = known.get(key) ?? fit(key === null ? null : key / 50);
        known.set(key, dials);
        return dials;
    };
}
