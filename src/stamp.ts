// The date stamp: how each look writes the date, and where it goes. develop.glsl puts it on the picture

import { BARE, type Border, type BorderInk, type Mat } from './border.ts';
import type { Frame, Size } from './frame.ts';
import { BARS, DOTS, LINES, LIT } from './letters.ts';
import { isSame, type Day } from './taken.ts';

export type Face = 'quartz' | 'dots' | 'video' | 'margin' | 'ink' | 'edge';
export type Order = 'ymd' | 'mdy' | 'dmy';

export interface Stamp {
    on: boolean;
    face: Face;
    /** 0-100; the look's own size is in the middle */
    size: number;
    order: Order;
    /** picked by hand; null for the photo's own */
    day: Day | null;
    /** the corner it's in, each 0 or 1 */
    side: { x: number; y: number };
    /** where its middle was dragged to, in shares of the picture; null while it's in the corner */
    spot: { x: number; y: number } | null;
    /** the border came with it, and goes when it does */
    lent: boolean;
}

export const UNDATED: Stamp = {
    on: false,
    face: 'quartz',
    size: 50,
    order: 'ymd',
    day: null,
    side: { x: 1, y: 1 },
    spot: null,
    lent: false,
};

type Three = [number, number, number];

interface Way {
    name: string;
    letters: 'bars' | 'dots' | 'blocks' | 'pen';
    /** a number's height, as a share of the picture's long side, or less when it's narrow */
    size: number;
    /** how it gets there: light on the film, ink on the paper, or over the top as video has it */
    as: 'light' | 'ink' | 'video';
    colour: Three;
    /** how much its light spreads, close by and further off */
    halo?: [number, number];
    /** the border it sits on */
    card?: BorderInk;
    /** degrees */
    turn?: number;
}

export const FACES: Record<Face, Way> = {
    quartz: {
        name: 'Quartz',
        letters: 'bars',
        size: 0.036,
        as: 'light',
        colour: [3.8, 1.3, 0.12],
        halo: [0.05, 0.13],
    },
    dots: {
        name: 'Dots',
        letters: 'dots',
        size: 0.042,
        as: 'light',
        colour: [4.2, 0.5, 0.16],
        halo: [0.1, 0.16],
    },
    video: {
        name: 'Video',
        letters: 'blocks',
        size: 0.036,
        as: 'video',
        colour: [0.94, 0.94, 0.94],
    },
    margin: {
        name: 'Margin',
        letters: 'pen',
        size: 0.017,
        as: 'ink',
        colour: [0.24, 0.23, 0.24],
        card: 'white',
    },
    ink: {
        name: 'Ink',
        letters: 'pen',
        size: 0.026,
        as: 'ink',
        colour: [0.3, 0.2, 0.62],
        card: 'white',
        turn: -3,
    },
    edge: {
        name: 'Edge',
        letters: 'pen',
        size: 0.02,
        as: 'light',
        colour: [1.9, 0.85, 0.08],
        halo: [0.35, 0.1],
        card: 'black',
    },
};

export const MONTHS = [
    'JAN',
    'FEB',
    'MAR',
    'APR',
    'MAY',
    'JUN',
    'JUL',
    'AUG',
    'SEP',
    'OCT',
    'NOV',
    'DEC',
];

/** the date as a look writes it */
export function wordsOf(face: Face, order: Order, { y, m, d }: Day): string {
    const short = String(y % 100).padStart(2, '0');
    const month = MONTHS[m - 1]!;
    const inOrder = (year: string, name: string): string =>
        ({
            ymd: [year, name, d],
            mdy: [name, d, year],
            dmy: [d, name, year],
        })[order].join(' ');
    switch (face) {
        case 'margin':
            return `${month} - ${short}`;
        case 'edge':
            return `24 > 24A   ${inOrder(short, month)}`;
        case 'video':
        case 'ink':
            return inOrder(String(y), month);
        default:
            return inOrder(`'${short}`, String(m));
    }
}

/** the frame with its stamp changed. A look that sits on a border brings one, and takes it away again */
export function stamped(frame: Frame, part: Partial<Stamp>): Frame {
    const was = frame.stamp;
    const stamp = { ...was, ...part };
    // a border's date and a picture's don't belong in the same place
    if (!FACES[stamp.face].card !== !FACES[was.face].card) stamp.spot = null;
    const card = stamp.on ? FACES[stamp.face].card : undefined;
    const had = was.on ? FACES[was.face].card : undefined;
    let border: Border = frame.border;
    if (card && card !== had) {
        stamp.lent = was.lent || !border.on;
        border = { ...(border.on ? border : BARE), on: true, ink: card };
    } else if (!card && was.lent) {
        stamp.lent = false;
        border = { ...border, on: false };
    }
    return { ...frame, stamp, border };
}

/** how tall a number can be drawn, in pixels; the small ones are quick enough to drag */
const TALLS = [48, 80, 128, 256];
/** the tallest worth waiting for on screen */
const ON_SCREEN = 128;

/** the least that's enough for a number this tall on the page or in the file */
export const tallFor = (pixels: number, printing: boolean): number =>
    TALLS.find((tall) => tall >= pixels || (!printing && tall >= ON_SCREEN)) ??
    TALLS.at(-1)!;

/** the room round the letters for their glow, in numbers' heights */
const ROOM = 0.9;

/** a line from one place to another, and half its width, with numbers 1 high */
type Mark = [
    x: number,
    y: number,
    toX: number,
    toY: number,
    half: number,
    square?: boolean,
];

/** dots to a number's height */
const DOT = 6.4;

/** from the start of each letter to the next */
const STEPS: Record<Way['letters'], (letter: string) => number> = {
    pen: (letter) => (letter === ' ' ? 0.5 : 0.84),
    bars: (letter) => (letter === ' ' ? 0.52 : letter === "'" ? 0.36 : 0.9),
    dots: (letter) => (letter === ' ' ? 4 : 6) / DOT,
    blocks: (letter) => (letter === ' ' ? 4 : 6) / DOT,
};
/** the gap after a letter, which the last one goes without */
const SPARE = { pen: 0.24, bars: 0.23, dots: 2 / DOT, blocks: 2 / DOT };

const wideOf = (text: string, letters: Way['letters']): number =>
    [...text].reduce((sum, letter) => sum + STEPS[letters](letter), 0) -
    SPARE[letters];

function marksOf(letter: string, letters: Way['letters']): Mark[] {
    const marks: Mark[] = [];
    if (letters === 'pen') {
        for (const line of LINES[letter] ?? [])
            line.slice(1).forEach(([x, y], i) => {
                const [fromX, fromY] = line[i]!;
                marks.push([fromX, fromY, x, y, 0.068]);
            });
        return marks;
    }
    if (letters === 'bars') {
        const lean = (x: number, y: number): [number, number] => [
            x + (1 - y) * 0.13,
            y,
        ];
        /** leaves a gap between one bar and the next */
        const gap = 0.07;
        if (letter === "'")
            marks.push([...lean(0.1, 0), ...lean(0.08, 0.2), 0.05]);
        for (const bar of LIT[letter] ?? '') {
            const [x, y, toX, toY] = BARS[bar]!;
            const dx = Math.sign(toX - x) * gap;
            const dy = Math.sign(toY - y) * gap;
            marks.push([
                ...lean(x + dx, y + dy),
                ...lean(toX - dx, toY - dy),
                0.052,
            ]);
        }
        return marks;
    }
    const square = letters === 'blocks';
    (DOTS[letter] ?? []).forEach((row, j) =>
        [...row].forEach((dot, i) => {
            const [x, y] = [i / DOT, j / DOT];
            if (dot === '#')
                marks.push([x, y, x, y, (square ? 0.5 : 0.43) / DOT, square]);
        }),
    );
    return marks;
}

/** a soft copy, by averaging along each row and then each column, twice */
function blurred(
    from: Float32Array,
    width: number,
    height: number,
    reach: number,
): Float32Array {
    const r = Math.round(reach);
    if (r < 1) return from;
    let now = from;
    for (const [step, length, hop, lines] of [
        [1, width, width, height],
        [width, height, 1, width],
        [1, width, width, height],
        [width, height, 1, width],
    ] as const) {
        const next = new Float32Array(now.length);
        for (let line = 0; line < lines; line++) {
            const start = line * hop;
            let sum = 0;
            for (let i = -r; i < length; i++) {
                if (i + r < length) sum += now[start + (i + r) * step]!;
                if (i - r > 0) sum -= now[start + (i - r - 1) * step]!;
                if (i >= 0) next[start + i * step] = sum / (2 * r + 1);
            }
        }
        now = next;
    }
    return now;
}

/** one letter, with room round it: how much of it lands on each pixel, then its glow or its shadow */
interface Tile extends Size {
    lands: Float32Array;
    spreads: Float32Array | null;
}

function drawLetter(face: Face, letter: string, tall: number): Tile {
    const { letters, as, halo = [0, 0], turn = 0 } = FACES[face];
    const pad = Math.ceil(tall * ROOM);
    const [width, height] = [tall + pad * 2, tall + pad * 2];
    const [cos, sin] = turnOf(turn);
    const plain = new Float32Array(width * height);
    for (const [x, y, toX, toY, half, square] of marksOf(letter, letters)) {
        const ax = (x * cos - y * sin) * tall + pad;
        const ay = (x * sin + y * cos) * tall + pad;
        const vx = ((toX - x) * cos - (toY - y) * sin) * tall;
        const vy = ((toX - x) * sin + (toY - y) * cos) * tall;
        const r = half * tall;
        const long = vx * vx + vy * vy;
        const left = Math.max(0, Math.floor(ax + Math.min(0, vx) - r - 1));
        const right = Math.min(width - 1, ax + Math.max(0, vx) + r + 1);
        const top = Math.max(0, Math.floor(ay + Math.min(0, vy) - r - 1));
        const foot = Math.min(height - 1, ay + Math.max(0, vy) + r + 1);
        for (let j = top; j <= foot; j++)
            for (let i = left; i <= right; i++) {
                const px = i + 0.5 - ax;
                const py = j + 0.5 - ay;
                const along = long
                    ? Math.min(1, Math.max(0, (px * vx + py * vy) / long))
                    : 0;
                const dx = px - vx * along;
                const dy = py - vy * along;
                const off = square
                    ? Math.max(Math.abs(dx), Math.abs(dy))
                    : Math.sqrt(dx * dx + dy * dy);
                const on = Math.min(1, Math.max(0, 0.5 + r - off));
                const at = j * width + i;
                // blocks share an edge, so theirs add up
                plain[at] = square
                    ? Math.min(1, plain[at]! + on)
                    : Math.max(plain[at]!, on);
            }
    }
    const soft = (reach: number): Float32Array =>
        blurred(plain, width, height, tall * reach);
    const lands = soft(0.02);
    if (as === 'ink') return { width, height, lands, spreads: null };
    if (as === 'video') return { width, height, lands, spreads: soft(0.06) };
    const near = soft(0.13);
    return {
        width,
        height,
        lands: lands.map((v, i) => (v + near[i]! * halo[0]) / (1 + halo[0])),
        spreads: soft(0.42),
    };
}

const turnOf = (degrees: number): [cos: number, sin: number] => [
    Math.cos((degrees * Math.PI) / 180),
    Math.sin((degrees * Math.PI) / 180),
];

/** the letters drawn so far, as most of a date is the same as the last one */
let tiles = new Map<string, Tile>();
/** what they were drawn for */
let tilesFor = '';

/** the worn patches are drawn once, small, so they're the same at every size */
const WORN = { tall: 40, width: 480, height: 40 + 2 * Math.ceil(40 * ROOM) };
let worn: Float32Array | null = null;

/** how firmly each part of a rubber stamp presses, as none does evenly */
function drawWorn(): Float32Array {
    let seed = 7;
    const noise = new Float32Array(WORN.width * WORN.height).map(
        () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    );
    return blurred(noise, WORN.width, WORN.height, 2).map((v) =>
        Math.min(1, Math.max(0.25, (v - 0.5) * 4.1 + 0.85)),
    );
}

/** wears the letters away in patches */
function wear(
    lands: Float32Array,
    width: number,
    height: number,
    tall: number,
): void {
    worn ??= drawWorn();
    const step = WORN.tall / tall;
    for (let j = 0; j < height; j++) {
        const y = Math.min(j * step, WORN.height - 1.001);
        const row = Math.floor(y) * WORN.width;
        const down = y % 1;
        for (let i = 0; i < width; i++) {
            const at = j * width + i;
            if (!lands[at]) continue;
            const x = Math.min(i * step, WORN.width - 1.001);
            const near = row + Math.floor(x);
            const across = x % 1;
            const above = worn[near]! * (1 - across) + worn[near + 1]! * across;
            const below =
                worn[near + WORN.width]! * (1 - across) +
                worn[near + WORN.width + 1]! * across;
            lands[at]! *= above * (1 - down) + below * down;
        }
    }
}

/** the date drawn large, as each letter's tile has it */
export interface Drawn extends Size {
    /** a number's height in it, and the room round the letters */
    tall: number;
    pad: number;
    data: Uint8Array<ArrayBuffer>;
}

export function drawDate(face: Face, text: string, tall: number): Drawn {
    const { letters, as, turn = 0 } = FACES[face];
    if (tilesFor !== `${face} ${tall}`) {
        tiles = new Map();
        tilesFor = `${face} ${tall}`;
    }
    const wide = wideOf(text, letters);
    const pad = Math.ceil(tall * ROOM);
    const width = Math.ceil(wide * tall) + pad * 2;
    const height = tall + pad * 2;
    const [cos, sin] = turnOf(turn);
    const lands = new Float32Array(width * height);
    const spreads = new Float32Array(width * height);
    let along = 0;
    for (const letter of text) {
        // turned about the middle of the date
        const [dx, dy] = [along - wide / 2, -0.5];
        const left = Math.round((dx * cos - dy * sin + wide / 2) * tall);
        const top = Math.round((dx * sin + dy * cos + 0.5) * tall);
        along += STEPS[letters](letter);
        if (letter === ' ') continue;
        let tile = tiles.get(letter);
        if (!tile) {
            tile = drawLetter(face, letter, tall);
            tiles.set(letter, tile);
        }
        const from = Math.max(0, -left);
        const to = Math.min(tile.width, width - left);
        for (let j = Math.max(0, -top); j < tile.height; j++) {
            if (j + top >= height) break;
            const row = j * tile.width;
            const onto = (j + top) * width + left;
            for (let i = from; i < to; i++)
                lands[onto + i]! += tile.lands[row + i]!;
            if (tile.spreads)
                for (let i = from; i < to; i++)
                    spreads[onto + i]! += tile.spreads[row + i]!;
        }
    }
    if (face === 'ink') wear(lands, width, height, tall);
    const firm = face === 'margin' ? 0.92 : 1;
    const data = new Uint8Array(width * height * 2);
    for (let i = 0; i < lands.length; i++) {
        const spread = spreads[i]!;
        data[i * 2] = Math.min(1, lands[i]! * firm) * 255 + 0.5;
        data[i * 2 + 1] =
            (as === 'video'
                ? Math.min(1, spread * 2.4) * 0.75
                : Math.min(1, spread)) *
                255 +
            0.5;
    }
    return { width, height, tall, pad, data };
}

/** a rectangle in picture pixels */
export interface Place extends Size {
    left: number;
    top: number;
}

/** the smallest and largest a date goes, in times its look's own size */
const [LEAST, MOST] = [0.2, 2.5];
/** the longest side a date is sized from, in widths and in heights, or it would fill a narrow crop */
const [NARROW, SHALLOW] = [1.2, 1.5];

/** where a date's letters go */
export function placeOf(
    { face, side, spot, size }: Stamp,
    text: string,
    picture: Size,
    mat: Mat,
): Place {
    const { letters, size: own, card, turn = 0 } = FACES[face];
    const wide = wideOf(text, letters);
    const long = Math.min(
        Math.max(picture.width, picture.height),
        picture.width * NARROW,
        picture.height * SHALLOW,
    );
    // the border above or below the picture, when it has one
    const band = card ? -mat.top : 0;
    const inset = band ? 0.3 : 1.7;
    const usual = Math.min(
        own * long,
        band ? band * 0.55 : Infinity,
        picture.width / (wide + inset * 2),
    );
    // it stays as far from the edge at any size
    const across = usual * inset;
    // the slider's end is whatever still fits
    const most = Math.min(
        usual * MOST,
        // a tilted one takes up more of the border
        band
            ? (band * 0.85) / (1 + wide * Math.abs(turnOf(turn)[1]))
            : Infinity,
        (picture.width - across * 2) / wide,
    );
    const to = (size - 50) / 50;
    const tall =
        usual * (to < 0 ? LEAST ** -to : Math.max(1, most / usual) ** to);
    const down = band ? -(band + tall) / 2 : usual * 1.5;
    const width = wide * tall;
    if (spot) {
        // one made for the border can go anywhere on it too
        const [x, y] = card ? [-mat.left, -mat.top] : [0, 0];
        const within = (at: number, side: number, room: number): number =>
            Math.max(-room, Math.min(side + room, at));
        return {
            left: within(
                spot.x * picture.width - width / 2,
                picture.width - width,
                x,
            ),
            top: within(
                spot.y * picture.height - tall / 2,
                picture.height - tall,
                y,
            ),
            width,
            height: tall,
        };
    }
    return {
        left: side.x ? picture.width - across - width : across,
        top: side.y ? picture.height - down - tall : down,
        width,
        height: tall,
    };
}

/** the date with its middle dragged to a place in the picture. It clings to the lines it has in the corners, and to the middle */
export function movedTo(
    stamp: Stamp,
    text: string,
    picture: Size,
    mat: Mat,
    to: { x: number; y: number },
    cling: number,
): Pick<Stamp, 'side' | 'spot'> {
    const lines = [0, 1].map((side) => {
        const corner = { ...stamp, side: { x: side, y: side }, spot: null };
        const at = placeOf(corner, text, picture, mat);
        return { x: at.left + at.width / 2, y: at.top + at.height / 2 };
    });
    /** the line it's on, 0-1, or null between them */
    const caught = (way: 'x' | 'y', middle: number): number | null => {
        const [low, high] = [lines[0]![way], lines[1]![way]];
        const near = (line: number): boolean =>
            Math.abs(to[way] - line) <= cling;
        return near(low) ? 0 : near(high) ? 1 : near(middle) ? 0.5 : null;
    };
    const [x, y] = [
        caught('x', picture.width / 2),
        caught('y', picture.height / 2),
    ];
    if (x !== null && y !== null && x !== 0.5 && y !== 0.5)
        return { side: { x, y }, spot: null };
    const place = (way: 'x' | 'y', on: number | null, long: number): number =>
        (on === null ? to[way] : on === 0.5 ? long / 2 : lines[on]![way]) /
        long;
    // kept on the picture, so dragging back out of the edge starts at once
    const spot = {
        x: place('x', x, picture.width),
        y: place('y', y, picture.height),
    };
    const at = placeOf({ ...stamp, spot }, text, picture, mat);
    return {
        side: stamp.side,
        spot: {
            x: (at.left + at.width / 2) / picture.width,
            y: (at.top + at.height / 2) / picture.height,
        },
    };
}

/** the date a photo is stamped with; null when it isn't, or has none */
export const dayOn = (stamp: Stamp, own: Day | null): Day | null =>
    stamp.on ? (stamp.day ?? own) : null;

/** a day picked for a photo; its own needs no picking */
export const pickedFor = (day: Day, own: Day | null): Day | null =>
    isSame(day, own) ? null : day;
