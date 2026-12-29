// The camera's shape: five parts that slide apart along the lens, z pointing out of the front

export type Vec = [number, number, number];
export type PartName = 'filter' | 'lens' | 'shutter' | 'body' | 'film';
export type Tint =
    | 'metal'
    | 'trim'
    | 'leather'
    | 'dark'
    | 'lens'
    | 'knob'
    | 'film'
    | 'hole'
    /** unseen, but it can still be clicked */
    | 'gap'
    /** one band of the filter, darkest tone first */
    | number;

export interface Piece {
    tint: Tint;
    /** nine numbers a triangle */
    points: number[];
}

export interface Part {
    name: PartName;
    pieces: Piece[];
    /** where it sits along the lens when the camera is whole, and apart */
    shut: number;
    out: number;
    /** how long it waits before leaving; the ones in the way go first */
    wait: number;
    /** where its label points */
    pin: Vec;
}

/** how many bands of colour the filter shows */
export const BANDS = 9;

type Radius = number | ((angle: number) => number);
type Axis = 'z' | 'y';

/** spins an outline of [radius, along] points round an axis */
function turned(
    tint: Tint,
    outline: [Radius, number][],
    at: Vec = [0, 0, 0],
    axis: Axis = 'z',
    sides = 48,
): Piece {
    const points: number[] = [];
    const corner = ([radius, along]: [Radius, number], side: number): Vec => {
        const angle = (side / sides) * Math.PI * 2;
        const r = typeof radius === 'number' ? radius : radius(angle);
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        return axis === 'z'
            ? [x + at[0], y + at[1], along + at[2]]
            : [x + at[0], along + at[1], y + at[2]];
    };
    for (let i = 1; i < outline.length; i++)
        for (let side = 0; side < sides; side++) {
            const a = corner(outline[i - 1]!, side);
            const b = corner(outline[i - 1]!, side + 1);
            const c = corner(outline[i]!, side + 1);
            const d = corner(outline[i]!, side);
            points.push(...a, ...b, ...c, ...a, ...c, ...d);
        }
    return { tint, points };
}

const ring = (
    tint: Tint,
    radius: Radius,
    hole: Radius,
    half: number,
    z = 0,
    sides = 48,
): Piece =>
    turned(
        tint,
        [
            [hole, -half],
            [radius, -half],
            [radius, half],
            [hole, half],
            [hole, -half],
        ],
        [0, 0, z],
        'z',
        sides,
    );

const post = (
    tint: Tint,
    radius: Radius,
    half: number,
    at: Vec,
    sides = 28,
): Piece =>
    turned(
        tint,
        [
            [0, -half],
            [radius, -half],
            [radius, half],
            [0, half],
        ],
        at,
        'y',
        sides,
    );

/** a box with its four upright edges cut off, seen from the front */
function slab(tint: Tint, half: Vec, at: Vec, cut = 0): Piece {
    const [w, h, d] = half;
    const rim: [number, number][] = [
        [-w + cut, -h],
        [w - cut, -h],
        [w, -h + cut],
        [w, h - cut],
        [w - cut, h],
        [-w + cut, h],
        [-w, h - cut],
        [-w, -h + cut],
    ];
    const put = ([x, y]: [number, number], z: number): Vec => [
        x + at[0],
        y + at[1],
        z + at[2],
    ];
    const points: number[] = [];
    rim.forEach((a, i) => {
        const b = rim[(i + 1) % rim.length]!;
        points.push(...put(a, -d), ...put(b, -d), ...put(b, d));
        points.push(...put(a, -d), ...put(b, d), ...put(a, d));
        for (const z of [-d, d])
            points.push(...put([0, 0], z), ...put(a, z), ...put(b, z));
    });
    return { tint, points };
}

/** ridges to grip: the radius steps in and out as it goes round */
const ridged =
    (radius: number, deep: number, sides: number): Radius =>
    (angle) =>
        radius + (Math.round((angle / Math.PI / 2) * sides) % 2) * deep;

/** the shutter's six-sided hole */
const sixSided: Radius = (angle) =>
    0.42 /
    Math.max(
        ...[0, 1, 2].map((k) => Math.abs(Math.cos(angle - (k * Math.PI) / 3))),
    );

function glassBands(): Piece[] {
    const radius = 0.94;
    const rows = 3;
    return Array.from({ length: BANDS }, (_, band) => {
        const points: number[] = [];
        for (let i = 0; i < rows; i++) {
            const at = (n: number): [number, number] => {
                const y = ((band * rows + n) / (BANDS * rows)) * 2 - 1;
                return [Math.sqrt(Math.max(0, 1 - y * y)) * radius, y * radius];
            };
            const [wide, low] = at(i);
            const [next, high] = at(i + 1);
            points.push(-wide, low, 0, wide, low, 0, next, high, 0);
            points.push(-wide, low, 0, next, high, 0, -next, high, 0);
        }
        return { tint: band, points };
    });
}

const perforations = Array.from({ length: 13 }, (_, i) => i).flatMap((i) =>
    [-0.66, 0.66].map((y) =>
        slab('metal', [0.055, 0.055, 0.03], [-1.13 + i * 0.247, y, 0.25]),
    ),
);

export const PARTS: Part[] = [
    {
        name: 'filter',
        shut: 1.6,
        out: 6,
        wait: 0,
        pin: [0, 1.1, 0],
        pieces: [
            ring('metal', ridged(1.06, 0.05, 56), 0.93, 0.12, 0, 56),
            ...glassBands(),
        ],
    },
    {
        name: 'lens',
        shut: 0.65,
        out: 3.6,
        wait: 0.08,
        pin: [0, 1.15, -0.1],
        pieces: [
            ring('trim', 1.02, 0.84, 0.16, 0.65),
            turned('lens', [
                [0.84, 0.42],
                [0.72, 0.55],
                [0.5, 0.66],
                [0.25, 0.72],
                [0, 0.74],
            ]),
            ring('trim', 0.92, 0.8, 0.25, 0.25),
            ring('metal', ridged(1.1, 0.07, 56), 0.8, 0.3, -0.25, 56),
            ring('trim', 1, 0.8, 0.2, -0.75),
        ],
    },
    {
        name: 'shutter',
        shut: -1,
        out: 1.4,
        wait: 0.28,
        pin: [0, 1.05, 0],
        pieces: [
            ring('trim', 0.95, sixSided, 0.05),
            ring('metal', 1.05, 0.93, 0.1),
            turned('gap', [
                [0.5, 0],
                [0, 0],
            ]),
        ],
    },
    {
        name: 'body',
        shut: -1,
        out: -1,
        wait: 0,
        pin: [0.35, 1.5, 0],
        pieces: [
            slab('leather', [2.1, 1.25, 0.5], [0.2, 0, 0], 0.14),
            slab('metal', [2.13, 0.3, 0.53], [0.2, 1.02, 0], 0.1),
            slab('metal', [0.52, 0.14, 0.38], [0.35, 1.44, 0], 0.08),
            slab('dark', [0.3, 0.09, 0.02], [0.35, 1.44, 0.38]),
            ring('metal', 1, 0.8, 0.12, 0.56),
            turned('hole', [
                [0.8, 0.56],
                [0, 0.56],
            ]),
            post('knob', ridged(0.33, 0.04, 28), 0.14, [1.65, 1.44, 0]),
            post('trim', 0.24, 0.1, [-1.35, 1.4, 0], 20),
        ],
    },
    {
        // the camera's back, which goes with the body
        name: 'body',
        shut: -1.59,
        out: -5.9,
        wait: 0,
        pin: [0, 0, 0],
        pieces: [slab('leather', [2.1, 1.25, 0.08], [0.2, 0, 0], 0.14)],
    },
    {
        name: 'film',
        shut: -1,
        out: -3.8,
        wait: 0.12,
        pin: [-0.6, 0.95, 0],
        pieces: [
            post('knob', 0.4, 0.42, [-1.4, -0.38, 0]),
            post('metal', 0.4, 0.4, [-1.4, 0.42, 0]),
            post('trim', 0.46, 0.06, [-1.4, 0.86, 0]),
            post('trim', 0.46, 0.06, [-1.4, -0.86, 0]),
            post('metal', 0.17, 0.1, [-1.4, 1.02, 0], 16),
            slab('film', [1.6, 0.78, 0.02], [0.35, 0, 0.25]),
            ...[-0.62, 0.4, 1.42].map((x) =>
                slab('dark', [0.42, 0.46, 0.03], [x, 0, 0.25]),
            ),
            ...perforations,
        ],
    },
];
