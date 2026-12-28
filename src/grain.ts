// Grows two patches of film grain, fine and rough, by dropping crystals until the patch is full.
// Brighter tones develop more of the same crystals, so grain changes with tone as it does on film

/** the patch's size in texels; it tiles */
export const PATCH = 512;
/** how many tones the patch is developed at, from black to white */
export const TONE_STEPS = 17;
/** a typical crystal's radius in texels */
export const CRYSTAL = 3;

/** drawn at twice the size, then shrunk, so crystals have soft edges */
const FINE = PATCH * 2;
/** how finely a crystal's outline is worked out */
const SIDES = 24;
/** the furthest any crystal stretches, at that doubled size */
const REACH = 42;

/** which side of a crystal each point round its middle falls on */
const sideOf = Uint8Array.from({ length: (REACH * 2 + 1) ** 2 }, (_, i) => {
    const dx = (i % (REACH * 2 + 1)) - REACH;
    const dy = Math.floor(i / (REACH * 2 + 1)) - REACH;
    const turn = Math.atan2(dy, dx) / (Math.PI * 2) + 1;
    return Math.floor(turn * SIDES) % SIDES;
});

interface Emulsion {
    radius: number;
    /** how much crystal sizes vary */
    spread: number;
    /** how much they gather in clumps, 0-1 */
    clumps: number;
    /** blur of the scan, in texels */
    blur: number;
}

const EMULSIONS: Emulsion[] = [
    { radius: CRYSTAL, spread: 0.22, clumps: 0, blur: 1.1 },
    { radius: CRYSTAL * 1.1, spread: 0.36, clumps: 0.9, blur: 1 },
];

type Random = () => number;

const wrap = (v: number): number => v & (PATCH - 1);

/** the same numbers every time, so a photo keeps its grain between visits */
function seeded(seed: number): Random {
    let s = seed;
    return () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
}

/** soft tiling hills, 0-1, for crystals to gather on */
function hills(
    random: Random,
    across: number,
): (x: number, y: number) => number {
    const peaks = Float32Array.from({ length: across * across }, random);
    const smooth = (t: number): number => t * t * (3 - 2 * t);
    return (x, y) => {
        const u = (x / FINE) * across;
        const v = (y / FINE) * across;
        const i = Math.floor(u);
        const j = Math.floor(v);
        const fx = smooth(u - i);
        const fy = smooth(v - j);
        const at = (a: number, b: number): number =>
            peaks[(b % across) * across + (a % across)]!;
        return (
            (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) +
            (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
        );
    };
}

/** which crystal first covered each point, and how many points each one won */
function dropCrystals(
    { radius, spread, clumps }: Emulsion,
    random: Random,
): { first: Int32Array; won: number[] } {
    const first = new Int32Array(FINE * FINE).fill(-1);
    const won: number[] = [];
    const hill = hills(random, 40);
    let bare = first.length;
    while (bare > first.length * 0.002) {
        const cx = random() * FINE;
        const cy = random() * FINE;
        if (random() < clumps * (1 - hill(cx, cy) ** 1.5)) continue;
        const bell =
            Math.sqrt(-2 * Math.log(1 - random())) *
            Math.cos(random() * Math.PI * 2);
        const r = Math.min(radius * 4, radius * Math.exp(bell * spread)) * 2;
        // crystals are never round: each has its own lumps
        const three = random() * Math.PI * 2;
        const two = random() * Math.PI * 2;
        const edge = Float32Array.from({ length: SIDES }, (_, i) => {
            const angle = (i / SIDES) * Math.PI * 2;
            const lumps =
                1 +
                0.28 * Math.cos(angle * 2 + two) +
                0.22 * Math.cos(angle * 3 + three);
            return (r * lumps) ** 2;
        });
        const reach = Math.min(REACH, Math.ceil(r * 1.5));
        let mine = 0;
        for (let dy = -reach; dy <= reach; dy++)
            for (let dx = -reach; dx <= reach; dx++) {
                const at =
                    ((Math.floor(cy) + dy) & (FINE - 1)) * FINE +
                    ((Math.floor(cx) + dx) & (FINE - 1));
                if (first[at]! >= 0) continue;
                const side =
                    sideOf[(dy + REACH) * (REACH * 2 + 1) + dx + REACH]!;
                if (dx * dx + dy * dy > edge[side]!) continue;
                first[at] = won.length;
                mine++;
            }
        won.push(mine);
        bare -= mine;
    }
    for (let at = 0; at < first.length; at++)
        if (first[at]! < 0) first[at] = won.length;
    won.push(bare);
    return { first, won };
}

/** blurs a tiling patch in place */
function soften(patch: Float32Array, blur: number): void {
    const reach = Math.ceil(blur * 2.5);
    const weights = Array.from({ length: reach * 2 + 1 }, (_, i) =>
        Math.exp(-((i - reach) ** 2) / (2 * blur * blur)),
    );
    const total = weights.reduce((a, b) => a + b, 0);
    const kernel = Float32Array.from(weights, (w) => w / total);
    const line = new Float32Array(PATCH);
    for (const [step, stride] of [
        [1, PATCH],
        [PATCH, 1],
    ] as const)
        for (let l = 0; l < PATCH; l++) {
            const start = l * stride;
            for (let i = 0; i < PATCH; i++) {
                let sum = 0;
                for (let k = -reach; k <= reach; k++)
                    sum +=
                        patch[start + wrap(i + k) * step]! * kernel[k + reach]!;
                line[i] = sum;
            }
            for (let i = 0; i < PATCH; i++) patch[start + i * step] = line[i]!;
        }
}

/**
 * two bytes a texel, fine then rough: how bright the film comes out there.
 * One patch for each tone, darkest first, and each averages exactly its tone
 */
export function growGrain(): Uint8Array<ArrayBuffer> {
    const area = PATCH * PATCH;
    const grain = new Uint8Array(area * TONE_STEPS * 2);
    EMULSIONS.forEach((emulsion, e) => {
        const { first, won } = dropCrystals(emulsion, seeded(1839 + e));
        let crystals = 0;
        let covered = 0;
        const patch = new Float32Array(area);
        for (let step = 0; step < TONE_STEPS; step++) {
            const tone = step / (TONE_STEPS - 1);
            while (covered < tone * first.length && crystals < won.length)
                covered += won[crystals++]!;
            for (let y = 0, at = 0; y < PATCH; y++)
                for (let x = 0; x < PATCH; x++, at++) {
                    const f = y * 2 * FINE + x * 2;
                    patch[at] =
                        ((first[f]! < crystals ? 1 : 0) +
                            (first[f + 1]! < crystals ? 1 : 0) +
                            (first[f + FINE]! < crystals ? 1 : 0) +
                            (first[f + FINE + 1]! < crystals ? 1 : 0)) /
                        4;
                }
            if (step > 0 && step < TONE_STEPS - 1) soften(patch, emulsion.blur);
            // film is several crystals deep, so lay the patch over itself
            for (let y = 0, at = 0; y < PATCH; y++)
                for (let x = 0; x < PATCH; x++, at++) {
                    const under = wrap(y + 171) * PATCH + wrap(x + 293);
                    const deep = wrap(x + 89) * PATCH + wrap(y + 401);
                    grain[(step * area + at) * 2 + e] = Math.round(
                        (patch[at]! + patch[under]! + patch[deep]!) * 85,
                    );
                }
        }
    });
    return grain;
}
