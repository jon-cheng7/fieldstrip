// The cameras' shapes: five parts that slide apart along the lens, z pointing out of the front

export type Vec = [number, number, number];
export type PartName = 'filter' | 'lens' | 'shutter' | 'body' | 'film';
/** the camera's parts each have a menu, and so does the film stack beside it */
export type MenuName = PartName | 'layers';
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

/** the ring the lens goes on, and the dark inside it */
const mount = (z: number): Piece[] => [
    ring('metal', 1, 0.8, 0.12, z),
    turned('hole', [
        [0.8, z],
        [0, z],
    ]),
];

/** a button or lamp on the front */
const stud = (tint: Tint, radius: number, half: number, at: Vec): Piece =>
    turned(
        tint,
        [
            [radius, -half],
            [radius, half],
            [0, half],
        ],
        at,
        'z',
        20,
    );

/** a sheet or pack of film: a card with a picture on it */
const sheet = (half: number, tall: number, at: Vec): Piece[] => [
    slab('metal', [half, tall, 0.05], at),
    slab(
        'film',
        [half * 0.82, tall * 0.74, 0.03],
        [at[0], at[1] + tall * 0.12, at[2] + 0.04],
    ),
];

const glass = turned('lens', [
    [0.84, 0.42],
    [0.72, 0.55],
    [0.5, 0.66],
    [0.25, 0.72],
    [0, 0.74],
]);

/** the parts that move, in the order every camera lists them; the back goes with the body */
export const ORDER: PartName[] = [
    'filter',
    'lens',
    'shutter',
    'body',
    'body',
    'film',
];

const reflex: Part[] = [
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
            glass,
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
            ...mount(0.56),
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

const [FILTER, LENS, SHUTTER, BODY, BACK, FILM] = reflex as [
    Part,
    Part,
    Part,
    Part,
    Part,
    Part,
];

/** flat on top, with a row of little windows */
const rangefinder: Part[] = [
    { ...FILTER, pieces: [ring('trim', 1.04, 0.93, 0.08), ...glassBands()] },
    {
        ...LENS,
        pieces: [
            ring('metal', 1, 0.84, 0.1, 0.71),
            glass,
            ring('trim', 0.94, 0.8, 0.06, 0.5),
            ring('metal', ridged(0.98, 0.05, 40), 0.8, 0.22, 0.2, 40),
            ring('trim', 0.94, 0.8, 0.1, -0.15),
            ring('metal', 1.06, 0.8, 0.22, -0.5),
            // the tab you focus with
            slab('metal', [0.16, 0.14, 0.12], [0, -1.14, -0.5], 0.05),
            ring('trim', 1, 0.8, 0.12, -0.83),
        ],
    },
    SHUTTER,
    {
        ...BODY,
        pin: [0.35, 1.3, 0],
        pieces: [
            slab('leather', [2.35, 1.1, 0.48], [0.1, -0.1, 0], 0.3),
            slab('metal', [2.38, 0.24, 0.52], [0.1, 1.02, 0], 0.08),
            slab('metal', [2.12, 0.08, 0.52], [0.1, -1.2, 0], 0.04),
            slab('trim', [0.36, 0.16, 0.02], [1.98, 1.02, 0.52]),
            slab('lens', [0.28, 0.1, 0.02], [1.98, 1.02, 0.55]),
            slab('trim', [0.3, 0.12, 0.02], [1.12, 1.02, 0.52]),
            slab('dark', [0.12, 0.1, 0.02], [0.45, 1.02, 0.52]),
            stud('knob', 0.13, 0.03, [-0.35, 1.02, 0.53]),
            post('trim', ridged(0.34, 0.03, 28), 0.09, [1.15, 1.35, 0]),
            post('trim', 0.16, 0.06, [1.75, 1.32, 0], 20),
            post('knob', 0.09, 0.05, [1.75, 1.42, 0], 16),
            slab('trim', [0.24, 0.04, 0.24], [0.1, 1.3, 0]),
            post('trim', ridged(0.28, 0.03, 24), 0.12, [-1.6, 1.38, 0], 24),
            ...mount(0.56),
        ],
    },
    {
        ...BACK,
        pieces: [slab('leather', [2.35, 1.1, 0.08], [0.1, -0.1, 0], 0.3)],
    },
    FILM,
];

/** pleats, wide at the body and narrower towards the lens */
const pleats = Array.from({ length: 9 }, (_, i) => {
    const wide = 1.36 - i * 0.035 - (i % 2) * 0.12;
    return slab('film', [wide, wide, 0.05], [0, 0.05, 0.55 + i * 0.1], 0.08);
});

const corners = [-1, 1].flatMap((x) =>
    [-1, 1].map((y) =>
        slab('metal', [0.2, 0.2, 0.54], [x * 1.46, 0.05 + y * 1.46, 0], 0.05),
    ),
);

/** a wooden box on a rail, with bellows out to the lens */
const bellows: Part[] = [
    { ...FILTER, pieces: [ring('metal', 1.06, 0.93, 0.1), ...glassBands()] },
    {
        ...LENS,
        pieces: [
            ring('metal', 1.08, 0.84, 0.08, 0.73),
            glass,
            ring('metal', 0.92, 0.8, 0.42, 0.24),
            ring('trim', 0.98, 0.8, 0.05, 0.2),
            ring('trim', ridged(1.02, 0.06, 48), 0.8, 0.14, -0.3, 48),
            ring('metal', 0.96, 0.8, 0.16, -0.6),
            ring('metal', 1.12, 0.8, 0.08, -0.85),
        ],
    },
    SHUTTER,
    {
        ...BODY,
        shut: -1.96,
        out: -1.96,
        pin: [0.2, 1.8, 0],
        pieces: [
            slab('leather', [1.6, 1.6, 0.5], [0, 0.05, 0], 0.06),
            ...corners,
            ...pleats,
            slab('leather', [1.24, 1.24, 0.07], [0, 0.05, 1.45], 0.06),
            slab('leather', [0.8, 0.09, 1.05], [0, -1.64, 0.55]),
            slab('metal', [0.08, 0.04, 1.05], [0.6, -1.52, 0.55]),
            slab('metal', [0.08, 0.04, 1.05], [-0.6, -1.52, 0.55]),
            post('knob', ridged(0.2, 0.03, 20), 0.07, [1.1, 1.72, 0], 20),
            slab('metal', [0.08, 0.14, 0.12], [-0.6, 1.76, 0]),
            slab('metal', [0.08, 0.14, 0.12], [0.6, 1.76, 0]),
            slab('dark', [0.72, 0.06, 0.14], [0, 1.94, 0], 0.04),
            ...mount(1.52),
        ],
    },
    {
        ...BACK,
        shut: -2.55,
        out: -6.4,
        pieces: [slab('leather', [1.6, 1.6, 0.08], [0, 0.05, 0], 0.06)],
    },
    {
        ...FILM,
        shut: -1.96,
        out: -4.4,
        pin: [0, 1.35, 0],
        // a glass plate in its frame
        pieces: [
            slab('leather', [1.3, 1.3, 0.08], [0, 0.05, 0.1], 0.06),
            slab('metal', [1.1, 1.1, 0.02], [0, 0.05, 0.18]),
            slab('dark', [1, 1, 0.02], [0, 0.05, 0.2]),
            slab('metal', [0.2, 0.08, 0.05], [0, 1.42, 0.1]),
        ],
    },
];

/** stripes in the colours of the style in hand */
const stripes = [0, 2, 4, 6, 8].map((band, i) =>
    slab(band, [0.06, 1.28, 0.02], [1.24 + i * 0.12, -0.18, 0.57]),
);

/** a tall plastic box that prints its own pictures */
const instant: Part[] = [
    { ...FILTER, pieces: [ring('trim', 1.05, 0.93, 0.12), ...glassBands()] },
    {
        ...LENS,
        pieces: [
            ring('trim', 1.04, 0.84, 0.14, 0.67),
            glass,
            ring('metal', 0.98, 0.8, 0.12, 0.38),
            ring('trim', ridged(1.06, 0.05, 32), 0.8, 0.28, -0.05, 32),
            ring('trim', 1.12, 0.8, 0.3, -0.65),
        ],
    },
    SHUTTER,
    {
        ...BODY,
        pin: [0.2, 1.85, 0],
        pieces: [
            slab('leather', [1.95, 1.3, 0.55], [0, -0.18, 0], 0.16),
            slab('trim', [1.8, 0.05, 0.5], [0, 1.15, 0], 0.02),
            slab('leather', [1.95, 0.36, 0.55], [0, 1.52, 0], 0.16),
            slab('trim', [0.86, 0.24, 0.02], [-0.85, 1.52, 0.55], 0.05),
            slab('lens', [0.74, 0.16, 0.02], [-0.85, 1.52, 0.58]),
            slab('trim', [0.36, 0.24, 0.02], [1.35, 1.52, 0.55], 0.05),
            slab('dark', [0.24, 0.14, 0.02], [1.35, 1.52, 0.58]),
            ...stripes,
            stud('knob', 0.2, 0.07, [-1.5, 0.55, 0.6]),
            slab('trim', [1.05, 0.05, 0.02], [-0.45, -1.28, 0.56]),
            ...mount(0.56),
        ],
    },
    {
        ...BACK,
        pieces: [slab('leather', [1.95, 1.3, 0.08], [0, -0.18, 0], 0.16)],
    },
    { ...FILM, pin: [0, 1.05, 0], pieces: sheet(1.15, 1.2, [0, -0.18, 0.2]) },
];

/** all chunky plastic, with a flash stuck on top */
const toy: Part[] = [
    {
        ...FILTER,
        pieces: [
            ring('trim', ridged(1.08, 0.08, 20), 0.93, 0.14, 0, 40),
            ...glassBands(),
        ],
    },
    {
        ...LENS,
        pieces: [
            ring('knob', 1.08, 0.84, 0.18, 0.63),
            glass,
            ring('metal', 1.02, 0.8, 0.24, 0.2),
            ring('trim', ridged(1.12, 0.1, 18), 0.8, 0.3, -0.34, 36),
            ring('metal', 1.06, 0.8, 0.16, -0.8),
        ],
    },
    SHUTTER,
    {
        ...BODY,
        pin: [0.1, 1.45, 0],
        pieces: [
            slab('leather', [2.2, 1.28, 0.52], [0.1, 0, 0], 0.3),
            slab('trim', [0.2, 0.8, 0.07], [-1.75, -0.1, 0.55], 0.1),
            slab('metal', [0.74, 0.3, 0.42], [1.2, 1.56, 0], 0.12),
            slab('lens', [0.56, 0.18, 0.02], [1.2, 1.56, 0.43]),
            slab('trim', [0.36, 0.22, 0.4], [0, 1.44, 0], 0.08),
            slab('dark', [0.22, 0.12, 0.02], [0, 1.44, 0.41]),
            post('knob', 0.25, 0.12, [-0.9, 1.38, 0], 24),
            post('metal', ridged(0.32, 0.07, 14), 0.12, [-1.6, 1.36, 0], 28),
            stud('metal', 0.12, 0.05, [1.75, 0.85, 0.55]),
            ...mount(0.56),
        ],
    },
    { ...BACK, pieces: [slab('leather', [2.2, 1.28, 0.08], [0.1, 0, 0], 0.3)] },
    FILM,
];

export type BuildName =
    'reflex' | 'rangefinder' | 'bellows' | 'instant' | 'toy';

export const BUILDS: Record<BuildName, Part[]> = {
    reflex,
    rangefinder,
    bellows,
    instant,
    toy,
};

/** the film stack: three framed sheets, lowest first. Each is a part, so `lifts` can fan them out */
export const STACK: Part[] = (
    [
        ['leather', 'lens', 0.12, -0.1],
        ['trim', 'film', -0.14, 0.08],
        ['metal', 'knob', 0.05, 0],
    ] as const
).map(([frame, film, x, z], i) => ({
    name: 'body',
    shut: 0,
    out: 0,
    wait: 0,
    pin: [0, 0, 0],
    pieces: [
        slab(frame, [1.75, 0.24, 1.35], [x, i * 0.62, z]),
        slab(film, [1.2, 0.05, 0.82], [x, i * 0.62 + 0.24, z]),
    ],
}));
